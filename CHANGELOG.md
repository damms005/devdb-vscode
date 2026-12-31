## 4.0.4

### Changed

- The read-only checks for AI agents are stricter.

## 4.0.3

### Added

- DevWorkspace Pro New Year deal full page: 40% off Monthly, Yearly and Lifetime with code `NEWYEAR2027`. It shows once in all workspaces, until Jan 31, 23:00 UTC, and never on the same start as another full page. Users who saw the Black Friday page see it too.

## 4.0.2

### Added

- **DevDb Pro: Manage License** > **Deactivate this device** frees the device on the license server, so you can move the license to another computer. **Remove License** only removes the key from the editor.
- When the license reaches its device limit, the error shows how many devices you use (for example "2 of 2 devices used") and a **Contact Support** button.
- `Devdb.showProNotices` setting: turn it off to stop all DevDb Pro and DevWorkspace Pro notices (full pages and messages). The message after an update still shows, but without the Pro offers.
- DevWorkspace Pro Black Friday full page: 40% off Monthly, Yearly and Lifetime with code `BLACKFRIDAY40OFF`. It shows once in all workspaces, until Dec 9, 23:00 UTC, and never on the same start as another full page.

### Changed

- The full-page Pro notices (DevDb v4 and the DevWorkspace Pro showcases) ignore "Don't show again" and the fewer-notifications settings. Turn off `Devdb.showProNotices` to stop them. Toasts are not changed.
- README: the "Sponsors" section is now "Support DevDb" (DevDb Pro and DevWorkspace Pro).

### Security

- MCP read-only queries on MySQL and MariaDB now block `LOAD_FILE()`, so an AI agent cannot read files on the database server. Thanks to Zongrui Peng for the report.

## 4.0.1

### Added

- Cloudflare D1 (local), free: DevDb finds `d1_databases` in `wrangler.json`/`wrangler.jsonc`/`wrangler.toml` and opens the local SQLite file of each binding (`.wrangler/state`, or `--persist-to` from `package.json` scripts).
- Cloudflare D1 (remote), Pro: connect with account ID, database ID and API token over the Cloudflare REST API.
- Turso / libSQL, Pro: detected from `TURSO_DATABASE_URL` in `.env` or a `drizzle.config` with `dialect: 'turso'`, or added as a remote connection.
- Pro: DynamoDB (AWS profiles incl. SSO, access keys, DynamoDB Local and LocalStack). Zero-config detection from `docker-compose.yml` and `.env`. Query/Scan filters, edits and deletes by full key, PartiQL for MCP (read-only by default).
- Pro: SQL Editor for every engine except Redis (Redis keeps its RESP console). Syntax highlighting per dialect, table and column autocomplete, Cmd/Ctrl+Enter runs the selection or the statement under the cursor, Shift+Cmd/Ctrl+Enter runs all. Reads run at once; you confirm each write (amber warning for UPDATE/DELETE without WHERE). Results grid with filter, sort and CSV/JSON copy (first 1,000 rows), and the last 50 queries per connection.
- Zero-config detection from `DATABASE_URL` (and similar variables), Prisma, Drizzle, docker-compose services, and Laravel SQL Server/Redis/MongoDB. Detected Redis and ClickHouse show as locked Pro rows without a license.

### Fixed

- SQLite works when the native driver cannot load (the universal Open VSX package on macOS, Windows or ARM, or Linux with glibc older than 2.29). DevDb then uses a WebAssembly SQLite; WAL-mode databases open read-only in that mode. Also, DevDb no longer fails to start when another window uses the MCP port.

### Changed

- New DevDb v4 launch notice (once, 4.x only; Pro users get a toast) and a refreshed DevWorkspace Pro showcase with the app's real UI mocks (once per showcase version, DDEV workspaces only). Both follow the VS Code theme and use a strict CSP.

## 3.2.0

### Added

- Pro datastores: Redis/Valkey (namespaces, command console), ClickHouse (http/https), DuckDB (database files and Parquet/CSV/TSV/JSON/NDJSON, read-only by default), Neon (`.env` detection, verified TLS), and pgvector similarity search with OpenAI-compatible and Ollama embedding endpoints.
- `Devdb.mcp.allowWrites` setting: MCP queries are read-only unless you enable it. Each write asks for confirmation.
- Per-platform VSIX packages include the correct DuckDB native binding. CI checks each VSIX.

### Fixed

- Edit, delete, and set-null work on DuckDB, Redis, and ClickHouse.
- Column filters work again on MySQL, SQLite and MSSQL `varchar(n)`, `char(n)`, enum and date columns.
- Redis/Valkey and ClickHouse connections save, test and connect from the remote-connection dialog. Direct Postgres works on any port.
- Redis fails fast with the real error on a wrong password or a closed port. ClickHouse rejects a wrong password on connect.
- ClickHouse keeps Decimal precision. Cancel stops the query on the server, and queries have time and memory limits.
- DuckDB shows DECIMAL, UUID, DATE, TIMESTAMPTZ, MAP and BLOB values as readable text. SUMMARIZE works when one column fails. Raw queries stop at 10,000 rows. Cancel works.
- `npm test` runs the Mocha suite.
- SQLite loads on linux-arm64, linux-armhf and Alpine. New win32-arm64 and alpine-arm64 packages.

### Security

- The extension is disabled in untrusted workspaces. `Devdb.phpExecutablePath` has machine scope.
- MCP server accepts localhost only, requires a token, and runs queries read-only at the database level.
- MCP clients must reconnect after the update: restart VS Code so the MCP server writes its new token.
- SSH tunnels check the host key against `~/.ssh/known_hosts` and ask you to trust an unknown host.
- Connection strings with passwords are stored in VS Code SecretStorage, keyed by connection id.
- DuckDB cannot read or write files outside the opened file and cannot load extensions.
- Embedding API keys are sent only to the origin they were saved for. Remote endpoints need https.
- Webviews use a strict Content Security Policy with random nonces.
- Updated dependencies: 0 high or critical `npm audit`/`bun audit` findings. Release tooling (`@vscode/vsce`, `ovsx`) is pinned and publish tokens are passed through the environment.

---

We try not to use 'WIP' commit messages. Hence, a commit log with descriptive messages is the best CHANGELOG we can offer for now.

[Click here for full commit log](https://github.com/damms005/devdb-vscode/commits/main)
