# Crunes Plugin: db

Inspect and query named PostgreSQL and MySQL databases from the CLI or an interactive REPL — read-only by default, built on [`@lib/db`](../../libraries/db/README.md).

## Install

Needs crunes 0.15 or newer. Installing the plugin installs the `db` library alongside it:

```bash
crunes marketplace add darkrymit/crunes-marketplace
crunes plugin install crunes@db
```

## Configuration

Configure named databases under `runes["crunes@db:db"].vars` in `.crunes/config.json` (or `.crunes/project.local.json`). Use `allow+` so you keep the plugin's default `CRUNES_DB` and schema-cache permissions, and use crunes's native `${env:NAME:-}` placeholders so unset credentials on another machine never break local DB commands:

```json
{
  "runes": {
    "crunes@db:db": {
      "vars": {
        "databases": {
          "local": {
            "url": "${env:LOCAL_DB_URL:-postgres://dev:dev@localhost:5432/shop}",
            "access": "write"
          },
          "staging": "${env:STAGING_DB_URL:-}",
          "prod": {
            "url": "postgres://prod.internal:5432/shop",
            "user": "${env:PROD_DB_USER:-}",
            "password": "${env:PROD_DB_PASS:-}",
            "access": "shape"
          }
        },
        "default": "local",
        "cache": true,
        "cacheTtl": 600
      },
      "run": {
        "permissions": {
          "allow+": [
            "db.read:postgres:localhost:5432/shop",
            "db.connect:postgres:localhost:5432/shop",
            "db.read:postgres:prod.internal:5432/shop"
          ]
        }
      },
      "repl": {
        "permissions": {
          "allow+": [
            "db.read:postgres:localhost:5432/shop"
          ]
        }
      }
    }
  }
}
```

### Per-database `access` tiers

| Tier | Default | Allowed commands |
|---|---|---|
| `shape` | — | `table list`, `table describe`, `table count`, `explain` (blocks `query` and `repl` row reads — intended for prod PII safety) |
| `read` | yes | `shape` + read-only `query` and read-only `repl` (connected via `@lib/db` `{ readOnly: true }`, needs `db.read:...`) |
| `write` | — | `read` + `query --write`, `query --dry-run`, `repl --write` (also requires `db.connect:...` permission) |

### Schema cache

`table list` and `table describe` cache metadata in `@local-sqlite` (`db-schema-cache`) for `cacheTtl` seconds (default `600`) and fall back to the cached snapshot if the database is offline. Pass `--refresh` to bypass the cache for one run, or set `"cache": false` in `vars` to disable SQLite caching completely.

## Commands

```bash
crunes run db list                            # Configured databases (credentials masked)
crunes run db table list [--db <name>] [--refresh]
crunes run db table describe <table>          # Columns, indexes, inbound/outbound FKs, size
crunes run db table count [tables...] [--all] # Exact row counts
crunes run db explain "SELECT ..."            # Plain EXPLAIN (never ANALYZE)
crunes run db query "SELECT ..." [--limit 50] # Read-only by default
crunes run db query @script.sql --dry-run     # Transaction rolled back; reports affected rows
crunes run db query "UPDATE ..." --write      # Explicit write (needs access "write" + db.connect)
crunes repl db [--db <name>] [--write]        # Interactive SQL + /dbs /tables /describe /use /limit
```

Pass `--pretty` for aligned terminal columns instead of Markdown tables, or `--schema <name>` to override the default schema (`public` on PostgreSQL, the database name on MySQL). To load SQL from a file with `@script.sql`, grant `fs.read` via `allow+` (e.g. `crunes permissions allow crunes@db:db fs.read:**`).
