import * as assert from 'assert';
import { assertReadOnlySql, SqlLexDialect, stripSqlCommentsAndLiterals } from '../../../services/sql';

const SELECT_ONLY = ['SELECT', 'WITH'];

describe('Read-only SQL guard', () => {
	describe('stripSqlCommentsAndLiterals', () => {
		it('removes line and block comments', () => {
			assert.strictEqual(stripSqlCommentsAndLiterals('/**/DROP -- x\nTABLE', 'postgres').replace(/\s+/g, ' ').trim(), 'DROP TABLE');
		});

		it('blanks string literals so a quoted ";" is not a separator', () => {
			assert.strictEqual(stripSqlCommentsAndLiterals("SELECT ';DROP'", 'postgres'), "SELECT ''");
		});

		it('handles Postgres dollar quoting and nested comments', () => {
			assert.strictEqual(stripSqlCommentsAndLiterals('SELECT $tag$ ; $tag$ /* a /* b */ c */ 1', 'postgres').replace(/\s+/g, ' '), "SELECT '' 1");
		});

		it('treats a backslash as literal in standard Postgres strings', () => {
			// 'a\' closes the string in Postgres, so the ; after it is a real separator
			assert.ok(stripSqlCommentsAndLiterals("SELECT 'a\\'; DELETE FROM t; --'", 'postgres').includes(';'));
		});

		it('treats a backslash as an escape in MySQL strings', () => {
			assert.strictEqual(stripSqlCommentsAndLiterals("SELECT 'a\\'b'", 'mysql'), "SELECT ''");
		});

		it('rejects MySQL executable comments', () => {
			assert.throws(() => stripSqlCommentsAndLiterals('SELECT 1 /*!50000 , SLEEP(1) */', 'mysql'), /executable comments/);
		});

		it('rejects unterminated literals and comments', () => {
			assert.throws(() => stripSqlCommentsAndLiterals("SELECT 'x", 'sqlite'), /Unterminated/);
			assert.throws(() => stripSqlCommentsAndLiterals('SELECT 1 /* x', 'mssql'), /Unterminated/);
		});
	});

	describe('assertReadOnlySql', () => {
		const dialects: SqlLexDialect[] = ['postgres', 'mysql', 'sqlite', 'mssql'];

		for (const dialect of dialects) {
			it(`accepts a single SELECT with a trailing semicolon (${dialect})`, () => {
				assert.doesNotThrow(() => assertReadOnlySql('SELECT 1;', dialect, SELECT_ONLY));
				assert.doesNotThrow(() => assertReadOnlySql('-- lead\n(SELECT 1)', dialect, SELECT_ONLY));
			});

			for (const bypass of ['/**/DROP TABLE users', '-- c\nTRUNCATE users', 'SELECT 1; DROP TABLE users', 'SELECT 1;DELETE FROM users;', "COPY (SELECT 1) TO PROGRAM 'id'"]) {
				it(`rejects ${JSON.stringify(bypass)} (${dialect})`, () => {
					assert.throws(() => assertReadOnlySql(bypass, dialect, SELECT_ONLY), /Read-only mode/);
				});
			}
		}

		it('applies denied patterns to the stripped statement only', () => {
			const denied = [/\bINTO\s+OUTFILE\b/i];
			assert.throws(() => assertReadOnlySql("SELECT 1 INTO OUTFILE '/tmp/x'", 'mysql', SELECT_ONLY, denied), /INTO OUTFILE/);
			assert.doesNotThrow(() => assertReadOnlySql("SELECT 'INTO OUTFILE'", 'mysql', SELECT_ONLY, denied));
		});

		it('applies denied patterns to the name of a quoted function call', () => {
			const denied = [/\b(pg_read_file|LOAD_FILE)\s*\(/i, /\bDELETE\b/i];
			for (const [query, dialect] of [
				[`SELECT "pg_read_file"('x')`, 'postgres'],
				[`SELECT pg_catalog."pg_read_file" /* c */ ('x')`, 'postgres'],
				["SELECT `LOAD_FILE`\n('x')", 'mysql'],
				[`SELECT "LOAD_FILE"('x')`, 'mysql'],
			] as [string, SqlLexDialect][]) {
				assert.throws(() => assertReadOnlySql(query, dialect, SELECT_ONLY, denied), /Read-only mode/, query);
			}
			for (const [query, dialect] of [
				[`SELECT "pg_read_file", "delete", lower("name") FROM "notes" WHERE "id" IN (1)`, 'postgres'],
				[`SELECT 'pg_read_file(', '"pg_read_file"(' FROM notes`, 'postgres'],
				['SELECT `LOAD_FILE`, `delete` FROM `notes`', 'mysql'],
				['SELECT [delete] FROM [notes]', 'mssql'],
				['WITH "delete" ("id") AS (SELECT 1) SELECT "id" FROM "delete"', 'sqlite'],
			] as [string, SqlLexDialect][]) {
				assert.doesNotThrow(() => assertReadOnlySql(query, dialect, SELECT_ONLY, denied), query);
			}
		});

		it('rejects MariaDB executable comments and Postgres names with Unicode escapes', () => {
			assert.throws(() => assertReadOnlySql("SELECT 1 /*M!100000 , LOAD_FILE('x') */", 'mysql', SELECT_ONLY), /executable comments/);
			assert.throws(() => assertReadOnlySql(`SELECT u&"\\0070g_read_file"('x')`, 'postgres', SELECT_ONLY), /Unicode escapes/);
			assert.doesNotThrow(() => assertReadOnlySql(`SELECT U&'\\0061', a & "b" FROM t`, 'postgres', SELECT_ONLY));
		});

		it('reads Postgres names and dollar-quote tags with non-ASCII letters', () => {
			const denied = [/\bpg_read_file\s*\(/i];
			for (const query of ["SELECT $é$'$é$, pg_read_file('x'), $é$'$é$", "SELECT 1 AS é$$, pg_read_file('x') AS b$$"]) {
				assert.throws(() => assertReadOnlySql(query, 'postgres', SELECT_ONLY, denied), /Read-only mode/, query);
			}
		});

		it('rejects an empty query', () => {
			assert.throws(() => assertReadOnlySql(' ; -- nothing', 'postgres', SELECT_ONLY), /empty/);
		});
	});
});
