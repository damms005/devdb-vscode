import * as assert from 'assert';
import knexlib from "knex";
import { MySqlContainer, StartedMySqlContainer } from '@testcontainers/mysql';
import { MysqlEngine } from '../../../database-engines/mysql-engine';
import { SerializedMutation } from '../../../types';

/**
 * We use a predefined image like this because docker image download can be ery very slow, hence
 * on new computer/initial setup when the image is not already existing, it takes a very long time
 * to run this test. Using a predefined image name like this makes it possible to us to manually
 * download the image (e.g. using `docker run ...`) to ensure it exists in the system before running the test.
 */
const dockerImage = 'mysql:8.0.31'

describe('MySQL Tests', () => {
	let container: StartedMySqlContainer;

	before(async function () {
		container = await new MySqlContainer(dockerImage)
			.withName('devdb-test-container-mysql')
			.withReuse()
			.start();
	})

	it('should return foreign key definitions', async () => {
		let connection = knexlib({
			client: 'mysql2',
			connection: {
				host: container.getHost(),
				port: container.getPort(),
				user: container.getUsername(),
				password: container.getUserPassword(),
				database: container.getDatabase(),
			},
		});

		await connection?.raw(`DROP TABLE IF EXISTS ChildTable`);
		await connection?.raw(`DROP TABLE IF EXISTS ParentTable`);

		await connection.raw(`
        CREATE TABLE ParentTable (
            id INT PRIMARY KEY AUTO_INCREMENT
        )
    `);

		await connection.raw(`
        CREATE TABLE ChildTable (
            id INT PRIMARY KEY AUTO_INCREMENT,
            parentId INT,
            FOREIGN KEY (parentId) REFERENCES ParentTable(id)
        )
    `);

		const mysql = new MysqlEngine(connection);
		const columns = await mysql.getColumns('ChildTable');

		const foreignKeyColumn = columns.find(column => column.name === 'parentId');

		assert.strictEqual(foreignKeyColumn?.foreignKey?.table, 'ParentTable');

		await mysql.connection?.raw(`DROP TABLE ChildTable`);
		await mysql.connection?.raw(`DROP TABLE ParentTable`);

		await connection.destroy();
	})

	describe('MysqlEngine Tests', () => {
		let engine: MysqlEngine;

		beforeEach(async function () {
			let connection = knexlib({
				client: 'mysql2',
				connection: {
					host: container.getHost(),
					port: container.getPort(),
					user: container.getUsername(),
					password: container.getUserPassword(),
					database: container.getDatabase(),
				},
			});

			engine = new MysqlEngine(connection);
			const ok = await engine.isOkay();
			assert.strictEqual(ok, true);

			await engine.connection?.raw(`DROP TABLE IF EXISTS users`);
			await engine.connection?.raw(`DROP TABLE IF EXISTS products`);

			await engine.connection?.raw(`
            CREATE TABLE users (
                id INT PRIMARY KEY AUTO_INCREMENT,
                name varchar(255),
                age INT
            )
        `);

			await engine.connection?.raw(`DELETE FROM users`);
		});

		afterEach(async function () {
			await engine.connection?.raw(`DROP TABLE IF EXISTS users`);
			await engine.connection?.raw(`DROP TABLE IF EXISTS products`);
			await engine.connection?.destroy();
		})

		after(async function () {
			await engine.connection?.destroy()
		});

		it('should return table names', async () => {
			await engine.connection?.raw(`
            CREATE TABLE products (
                id INT PRIMARY KEY,
                name varchar(255),
                price INT
            )
        `);

			const tables = await engine.getTables();
			assert.deepStrictEqual(tables, ['products', 'users']);
		});

		it('should return column definitions', async () => {
			const columns = await engine.getColumns('users');

			assert.deepStrictEqual(columns, [
				{ name: 'id', type: 'int', isPrimaryKey: true, isNumeric: true, isNullable: false, foreignKey: undefined, isEditable: true, isPlainTextType: false },
				{ name: 'name', type: 'varchar(255)', isPrimaryKey: false, isNumeric: false, isNullable: true, foreignKey: undefined, isEditable: true, isPlainTextType: false },
				{ name: 'age', type: 'int', isPrimaryKey: false, isNumeric: true, isNullable: true, foreignKey: undefined, isEditable: true, isPlainTextType: false }
			]);
		});

		it('should return total rows', async () => {
			await engine.connection?.raw(`
            INSERT INTO users (name, age) VALUES
            ('John', 30),
            ('Jane', 25),
            ('Bob', 40)
        `);

			const totalRows = await engine.getTotalRows('users', []);
			assert.strictEqual(totalRows, 3);
		});

		it('should return rows', async () => {
			await engine.connection?.raw(`
            INSERT INTO users (name, age) VALUES
            ('John', 30),
            ('Jane', 25),
            ('Bob', 40)
        `);

			const rows = await engine.getRows('users', await engine.getColumns('users'), 2, 0);
			assert.deepStrictEqual(rows?.rows, [
				{ id: 1, name: 'John', age: 30 },
				{ id: 2, name: 'Jane', age: 25 }
			]);
		});

		it('should save changes', async () => {
			await engine.connection?.raw(`
				INSERT INTO users (name, age) VALUES
				('John', 30)
			`);

			const mutation: SerializedMutation = {
				type: 'cell-update',
				id: '1',
				tabId: 'abc',
				column: {
					name: 'age', type: 'int', isPlainTextType: true,
					isNumeric: true,
					isNullable: true,
					isEditable: false,
					isPrimaryKey: false
				},
				newValue: 31,
				primaryKey: 1,
				primaryKeyColumn: 'id',
				table: 'users'
			};

			await engine.commitChange(mutation, await engine.connection?.transaction()!);

			const rows = await engine.getRows('users', await engine.getColumns('users'), 1, 0);
			assert.strictEqual(rows?.rows[0].age, 31);
		});

		it('should return rows with where clause', async () => {
			await engine.connection?.raw(`
				INSERT INTO users (name, age) VALUES
				('John', 30),
				('Jane', 25),
				('Bob', 40),
				('Alice', 35)
			`);

			// Test string where clause
			const nameWhereClause = { name: 'Jane' };
			const nameFilteredRows = await engine.getRows('users', await engine.getColumns('users'), 10, 0, nameWhereClause);
			assert.strictEqual(nameFilteredRows?.rows.length, 1);
			assert.strictEqual(nameFilteredRows?.rows[0].name, 'Jane');
			assert.strictEqual(nameFilteredRows?.rows[0].age, 25);
		});

		it('should filter varchar(n), char(n), enum and date columns', async () => {
			await engine.connection?.raw(`
				CREATE TABLE products (
					id INT PRIMARY KEY AUTO_INCREMENT,
					title varchar(255),
					sku char(36),
					status enum('active', 'banned'),
					released date
				)
			`);
			await engine.connection?.raw(`
				INSERT INTO products (title, sku, status, released) VALUES
				('Blue shirt', '11111111-aaaa', 'active', '2024-01-15'),
				('Red hat', '22222222-bbbb', 'banned', '2023-06-01')
			`);

			const columns = await engine.getColumns('products');
			assert.strictEqual(columns.find(column => column.name === 'title')?.type, 'varchar(255)');

			for (const [filter, expectedTitle] of [
				[{ title: 'shirt' }, 'Blue shirt'],
				[{ sku: '2222' }, 'Red hat'],
				[{ status: 'bann' }, 'Red hat'],
				[{ released: '2024-01' }, 'Blue shirt'],
			] as const) {
				const rows = await engine.getRows('products', columns, 10, 0, filter);
				assert.deepStrictEqual(rows?.rows.map(row => row.title), [expectedTitle], JSON.stringify(filter));
				assert.strictEqual(await engine.getTotalRows('products', columns, filter), 1, JSON.stringify(filter));
			}
		});

		it('should enforce read-only raw queries', async () => {
			await engine.connection?.raw(`INSERT INTO users (name, age) VALUES ('John', 30)`);

			const rows = await engine.rawQuery('SELECT name FROM users;', { readOnly: true });
			assert.deepStrictEqual(rows.map((row: any) => row.name), ['John']);

			for (const bypass of [
				'/**/DROP TABLE users',
				'-- c\nTRUNCATE users',
				'SELECT 1; DELETE FROM users',
				'WITH d AS (SELECT 1) DELETE FROM users',
				"SELECT * FROM users INTO OUTFILE '/tmp/devdb-out.txt'",
				"SELECT LOAD_FILE('/etc/passwd')",
				'/*!DELETE FROM users*/',
			]) {
				await assert.rejects(engine.rawQuery(bypass, { readOnly: true }), JSON.stringify(bypass));
			}

			const [[{ total }]] = await engine.connection!.raw('SELECT COUNT(*) AS total FROM users');
			assert.strictEqual(Number(total), 1);
		});

		it('should refuse LOAD_FILE with a quoted name and accept quoted column names', async () => {
			for (const query of ["SELECT `LOAD_FILE`('/etc/passwd')", "SELECT `load_file` /* c */ ('/etc/passwd')", "SELECT `GET_LOCK`('x', 0)"]) {
				await assert.rejects(engine.rawQuery(query, { readOnly: true }), /Read-only mode/, query);
			}

			const rows = await engine.rawQuery('SELECT COUNT(`id`) AS `LOAD_FILE` FROM `users` WHERE `id` IN (1, 2) AND `name` <> "LOAD_FILE(1)"', { readOnly: true });
			assert.strictEqual(Number(rows[0].LOAD_FILE), 0);
		});

		it('should block a write that passes the keyword gate via the READ ONLY transaction', async () => {
			await engine.connection?.raw(`INSERT INTO users (name, age) VALUES ('John', 30)`);

			// starts with WITH, so only the database-level READ ONLY transaction can stop it
			await assert.rejects(engine.rawQuery('WITH d AS (SELECT 1) DELETE FROM users', { readOnly: true }), /READ ONLY/i);

			const [[{ total }]] = await engine.connection!.raw('SELECT COUNT(*) AS total FROM users');
			assert.strictEqual(Number(total), 1);
		});

		it('should run arbitrary query and get output', async () => {
			await engine.connection?.raw(`
				INSERT INTO users (name, age) VALUES
				('John', 30),
				('Jane', 25),
				('Bob', 40)
			`);

			const query = "EXPLAIN FORMAT=TREE SELECT * FROM users WHERE age > 25";
			const result = await engine.rawQuery(query);

			assert.ok(result[0]['EXPLAIN'].includes('Table scan on users'));
		});

		it('should return version information', async () => {
			const version = await engine.getVersion();

			assert.strictEqual(version, '8.0.31');
		});

		it('should return table creation SQL', async () => {
			const creationSql = (await engine.getTableCreationSql('users'))
				.replace(/`/g, '')
				.replace(/\n|\t/g, '')
				.replace(/\s+/g, ' ')
				.trim();

			assert.strictEqual(creationSql, 'CREATE TABLE users ( id int NOT NULL AUTO_INCREMENT, name varchar(255) DEFAULT NULL, age int DEFAULT NULL, PRIMARY KEY (id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci');
		});
	})
});
