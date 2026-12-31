import type { Database } from '@vscode/sqlite3';
import { MysqlEngine } from "./database-engines/mysql-engine"
import { PaginationData } from "./services/pagination"
import knexlib from "knex";
import { MssqlEngine } from "./database-engines/mssql-engine";
import { SqliteEngine } from "./database-engines/sqlite-engine";
import { SQLiteTransaction } from './database-engines/sqlite-engine';

export type ConnectionType = 'laravel-sail' | 'laravel-local-sqlite'

export interface Column {
	name: string,
	type: string,
	isPrimaryKey: boolean,
	isNumeric?: boolean,
	isPlainTextType: boolean,
	isNullable: boolean,
	isEditable: boolean,
	foreignKey?: ForeignKey
}

export interface ForeignKey {
	table: string,
	column: string,
}

export type EngineProviderOption = {
	provider: string,
	option: { id: string, description: string }
}

export type EngineProviderCache = {
	id: string,
	details?: string,
	description: string,
	type: ConfigFileConnectionTypes,
	engine: MysqlEngine | MssqlEngine | SqliteEngine | DatabaseEngine,
}

/**
 * Important to use mysql2 instead of mysql
 *
 * @see https://github.com/knex/knex/issues/3233#issuecomment-988579036
 */
export type KnexClient = 'mysql2' | 'postgres' | 'mssql' | 'sqlite' | 'mongodb' | 'redis' | 'duckdb' | 'clickhouse' | 'd1' | 'libsql' | 'dynamodb'

export type DatabaseEngineProvider = {
	/**
	 * True when getDatabaseEngine() shows its own message before it returns no engine,
	 * so the caller does not add a second, generic error.
	 */
	reportsOwnErrors?: boolean
	name: string
	type: 'sqlite' | 'mysql' | 'postgres' | 'mssql' | 'duckdb' | 'dynamodb' | 'mongodb' | 'redis' | 'clickhouse'
	id: string
	ddev?: boolean
	description: string
	engine?: DatabaseEngine
	cache?: EngineProviderCache[]
	isDefault?: boolean

	boot?: () => Promise<void>

	reconnect: () => Promise<boolean>

	/**
	 * Returns true if this provider can be used in the current VS Code workspace
	 */
	canBeUsedInCurrentWorkspace(): Promise<boolean>

	resolveConfiguration?: (config: SqliteConfig | MysqlConfig | PostgresConfig | MssqlConfig | DuckDbConfig) => Promise<boolean>

	/**
	 * The handler provided by this provider
	 */
	getDatabaseEngine(option?: EngineProviderOption): Promise<DatabaseEngine | undefined>
}

export interface FilteredDatabaseEngineProvider extends Pick<DatabaseEngineProvider, 'name' | 'type' | 'id' | 'description'> {
	isDefault: boolean
	/**
	 * A detected Pro datastore without a DevDb Pro license: shown as a locked row, never contacted.
	 */
	proLocked?: boolean
	options: Array<{
		id: string
		type: KnexClient
		description: string
		details?: string
	}> | null
}

export interface CustomSqliteEngine extends Database {
	transaction(): knexlib.Knex.Transaction
}

export interface DatabaseEngine {
	getType(): KnexClient

	getConnection(): knexlib.Knex | CustomSqliteEngine | null

	/**
	 * Returns true if the connection is okay
	 */
	isOkay(): Promise<boolean>

	/**
 * Gets the tables in the database
 */
	getTables(): Promise<string[]>

	getTableCreationSql(table: string): Promise<string>

	getColumns(table: string): Promise<Column[]>

	/**
	 * Returns a list of column type names that are numeric
	 */
	getNumericColumnTypeNamesLowercase(): string[]

	getTotalRows(table: string, columns: Column[], whereClause?: Record<string, any>, signal?: AbortSignal): Promise<number>

	getRows(table: string, columns: Column[], limit: number, offset: number, whereClause?: Record<string, any>, signal?: AbortSignal): Promise<QueryResponse | undefined>

	commitChange(serializedMutation: SerializedMutation, transaction: knexlib.Knex.Transaction | SQLiteTransaction): Promise<void>

	getVersion(): Promise<string | undefined>

	disconnect(): Promise<void>

	/**
	 * Runs arbitrary engine-native code. With `readOnly: true` the engine enforces
	 * read-only execution at the database level (read-only transaction, query_only,
	 * readonly setting or a read-verb allowlist) and rejects anything it cannot
	 * guarantee is a read.
	 */
	rawQuery(code: string, options?: RawQueryOptions): Promise<any>
}

export type RawQueryOptions = {
	readOnly?: boolean
	/** Cancels the query on engines that support it (e.g. ClickHouse). */
	signal?: AbortSignal
	/**
	 * Engines that support it return {@link RawQueryResultWithMeta} instead of bare rows, so
	 * callers get column names for empty results and the affected-row count of writes.
	 */
	withMeta?: boolean
	/** The caller shows errors itself, so the engine does not show an error notification. */
	quiet?: boolean
	/**
	 * A person typed the code in DevDb. With `readOnly`, Postgres then accepts functions that read
	 * server files or run SQL text, which it refuses for code from an AI agent.
	 */
	typedByUser?: boolean
}

export type RawQueryResultWithMeta = {
	rows: Record<string, unknown>[]
	columns: string[]
	/** Type name of each column, in `columns` order, when the server reports it. */
	columnTypes?: (string | undefined)[]
	/** Rows that a write changed, when the server reports it. */
	affectedRows?: number
	/** First keyword the server reports for the statement, e.g. `SELECT` or `UPDATE`. */
	command?: string
}

/**
 * Optional server-side execution statistics for a query. Populated by engines
 * that expose them (e.g. ClickHouse). All fields are optional because not every
 * engine reports every metric.
 */
export type QueryStats = {
	/** Number of rows the server actually read/scanned to produce the result. */
	rowsRead?: number
	/** Number of bytes the server read/scanned to produce the result. */
	bytesRead?: number
	/** Server-side elapsed execution time, in seconds. */
	elapsedSeconds?: number
	/** Lower bound on the number of matching rows before any `LIMIT` was applied. */
	rowsBeforeLimitAtLeast?: number
	/** True when the total row count is an estimate (e.g. DynamoDB DescribeTable ItemCount, updated about every 6 hours). */
	totalRowsApproximate?: boolean
}

export type QueryResponse = {
	rows: any[]
	sql?: string
	stats?: QueryStats
}

export interface PaginatedTableQueryResponse {
	id: string
	table: string
	rows: Record<string, any>[]
	totalRows: number
	lastQuery?: string,
	pagination: PaginationData
	columns?: Column[]
	/** Server-side execution statistics, when the engine reports them (e.g. ClickHouse). */
	stats?: QueryStats
}

export interface TableQueryResponse extends PaginatedTableQueryResponse {
	tableCreationSql: string,
}

export interface TableFilterPayload {
	table: string,
	itemsPerPage: number,
	filters: Record<string, any>,
}

export type FileExportType = 'sql' | 'json';

export interface TableFilterExportPayload extends TableFilterPayload {
	exportTo: 'file' | 'clipboard'
	exportType?: FileExportType
}

export interface TableFilterResponse extends Omit<TableFilterPayload, 'itemsPerPage'>, TableQueryResponse { }

export type SqliteConfig = {
	type: 'sqlite'
	path: string
}

export type DuckDbConfig = {
	type: 'duckdb'
	path: string
	/**
	 * Open the file read-only. Defaults to true; set false to allow writes.
	 */
	readOnly?: boolean
}

export type ConfigFileConnectionTypes = 'mysql' | 'mariadb' | 'postgres' | 'sqlite' | 'mssql' | 'duckdb' | 'redis' | 'clickhouse'

export type SqlConfig = {
	name: string
	type: ConfigFileConnectionTypes
	host: string
	port: number
	username: string
	password: string
	database: string
}

export interface MysqlConfig extends SqlConfig {
	type: 'mysql' | 'mariadb'
}

export interface PostgresConfig extends SqlConfig {
	type: 'postgres'
}

export interface MssqlConfig extends SqlConfig {
	type: 'mssql'
	options?: Record<string, unknown>
}

export interface MongodbConfigFile {
	name: string
	type: 'mongodb'
	host?: string
	port?: number
	username?: string
	database: string
	authSource?: string
	schemaSampleSize?: number
}

export interface MysqlSshConfigFile {
	name: string
	type: 'mysql-ssh'
	host?: string
	port?: number
	username?: string
	database: string
	sshHost: string
	sshPort?: number
	sshUsername: string
	sshPrivateKeyPath?: string
}

export interface PostgresSshConfigFile {
	name: string
	type: 'postgres-ssh'
	host?: string
	port?: number
	username?: string
	database: string
	sshHost: string
	sshPort?: number
	sshUsername: string
	sshPrivateKeyPath?: string
}

export interface MongodbConfig extends MongodbConfigFile {
	password?: string
	connectionString?: string
}

export interface MysqlSshConfig extends MysqlSshConfigFile {
	password?: string
	sshPassword?: string
	sshPassphrase?: string
}

export interface PostgresSshConfig extends PostgresSshConfigFile {
	password?: string
	sshPassword?: string
	sshPassphrase?: string
}

export interface ClickhouseConfigFile {
	name: string
	type: 'clickhouse'
	host: string
	port: number
	protocol?: 'http' | 'https'
	username: string
	database: string
}

export interface ClickhouseConfig extends ClickhouseConfigFile {
	password?: string
}

export interface RedisConfigFile {
	name: string
	type: 'redis'
	host?: string
	port?: number
	username?: string
	database?: number
	keyPrefix?: string
	tls?: boolean
	scanCount?: number
}

export interface RedisConfig extends RedisConfigFile {
	password?: string
	connectionString?: string
}

export type DynamodbAuthMethod = 'profile' | 'keys'

export interface DynamodbConfig {
	name: string
	type: 'dynamodb'
	region?: string
	/** Custom endpoint, e.g. http://localhost:8000 for DynamoDB Local or http://localhost:4566 for LocalStack. */
	endpoint?: string
	authMethod?: DynamodbAuthMethod
	/** AWS profile from ~/.aws/config or ~/.aws/credentials (auth method `profile`). */
	profile?: string
	accessKeyId?: string
	secretAccessKey?: string
	sessionToken?: string
}

export type LaravelConnection = 'pgsql' | 'mysql'

export type BaseSerializedMutation = {
	type: 'cell-update' | 'row-delete'
	id: string
	table: string
	tabId: string
}

export interface SerializedCellUpdateMutation extends BaseSerializedMutation {
	type: 'cell-update'
	column: Column
	newValue: any
	primaryKeyColumn: string
	primaryKey: string | number
}

export interface CellUpdateMutation extends SerializedCellUpdateMutation {
	row: Record<string, any>
	rowIndex: number
	originalValue: any
}

export interface SerializedRowDeletionMutation extends BaseSerializedMutation {
	type: 'row-delete'
	primaryKey: string | number
	primaryKeyColumn: string
}

export interface RowDeletionMutation extends SerializedRowDeletionMutation {
	rowIndex: number
}

export type SerializedMutation = SerializedCellUpdateMutation | SerializedRowDeletionMutation

export type Mutation = CellUpdateMutation | RowDeletionMutation

export type ModelMap = {
	[model: string]: {
		/** Full path to the model file */
		filePath: string,
		table: string
	}
}

export type KnexClientType = 'mysql2' | 'postgres' | 'mssql'

export type WhereEntry = {
	column: string
	operator: string
	value: any
	useRawCast?: boolean
}
