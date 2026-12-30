---
type: module
title: db (plugin)
description: First-party PostgreSQL and MySQL inspector, query runner, and REPL built on @lib/db — read-only by default with per-database access tiers and optional SQLite schema cache.
tags: [plugin, project, database]
resource: plugins/db/
---

# db (plugin)

Project plugin built on the [`@lib/db` library](/modules/db.md) so repositories do not maintain bespoke database runes. Named databases live in `vars.databases` (using native `${env:NAME:-}` placeholders), with optional `access` tiers (`shape`, `read`, `write`).

## Commands & safety

- `list`, `table list`, `table describe`, `table count`, `explain`, `query` (`--write`, `--dry-run`, `@file`), and interactive `repl` (`/tables`, `/describe`, `/use`).
- Manifest grants zero `db.read` or `db.connect` permissions by default: each project opts in per database via `crunes permissions allow crunes@db:db 'db.read:...'` (or `db.connect:...` for writes).
- `query` uses `db.connect(url, { readOnly: true })` unless `--write` is passed on a database with `access: "write"` and `db.connect` permission.
- Schema metadata can be cached in `@local-sqlite::db-schema-cache` (`vars.cache`, `vars.cacheTtl`).
