// PostgreSQL and MySQL metadata queries (tables, describe, counts, explain).
// Zero @utils / @lib imports so node --test can import directly.

import { splitStatements, stripLeadingComments } from './sql.js'

export function quoteIdent(engine, name) {
  const s = String(name)
  return engine === 'mysql'
    ? `\`${s.replace(/`/g, '``')}\``
    : `"${s.replace(/"/g, '""')}"`
}

export function defaultSchema(engine, database) {
  return engine === 'mysql' ? (database || 'default') : 'public'
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return 'unknown'
  const n = Number(bytes)
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let idx = 0
  while (v >= 1024 && idx < units.length - 1) {
    v /= 1024
    idx++
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[idx]}`
}

/** List base tables with estimated row counts. */
export async function listTables(client, engine, schema) {
  if (engine === 'postgres') {
    const rows = await client.query(
      `SELECT t.table_name,
              COALESCE(c.reltuples::bigint, -1) AS est_rows
       FROM information_schema.tables t
       LEFT JOIN pg_namespace n ON n.nspname = t.table_schema
       LEFT JOIN pg_class c ON c.relname = t.table_name AND c.relnamespace = n.oid AND c.relkind = 'r'
       WHERE t.table_schema = $1 AND t.table_type = 'BASE TABLE'
       ORDER BY t.table_name`,
      [schema]
    )
    return rows.map(r => ({
      name: r.table_name,
      estRows: Number(r.est_rows) < 0 ? null : Number(r.est_rows),
    }))
  }

  const rows = await client.query(
    `SELECT TABLE_NAME AS table_name, TABLE_ROWS AS est_rows
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
     ORDER BY TABLE_NAME`,
    [schema]
  )
  return rows.map(r => ({
    name: r.table_name,
    estRows: r.est_rows === null || r.est_rows === undefined ? null : Number(r.est_rows),
  }))
}

/** Describe one table: columns, indexes, inbound/outbound foreign keys, size, and estimated rows. */
export async function describeTable(client, engine, table, schema) {
  if (engine === 'postgres') {
    const exists = await client.get(
      `SELECT 1 AS ok
       FROM pg_class pc
       JOIN pg_namespace pn ON pn.oid = pc.relnamespace
       WHERE pn.nspname = $1 AND pc.relname = $2 AND pc.relkind = 'r'`,
      [schema, table]
    )
    if (!exists) throw new Error(`No such table "${table}" in schema "${schema}"`)

    const sizeRow = await client.get(
      `SELECT pg_size_pretty(pg_total_relation_size(pc.oid)) AS total,
              pc.reltuples::bigint AS est_rows
       FROM pg_class pc
       JOIN pg_namespace pn ON pn.oid = pc.relnamespace
       WHERE pn.nspname = $1 AND pc.relname = $2 AND pc.relkind = 'r'`,
      [schema, table]
    )

    const columns = await client.query(
      `SELECT c.column_name, c.data_type, c.is_nullable, c.column_default,
              (EXISTS (
                SELECT 1
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
                WHERE tc.table_schema = c.table_schema AND tc.table_name = c.table_name
                  AND tc.constraint_type = 'PRIMARY KEY' AND kcu.column_name = c.column_name
              )) AS is_primary_key
       FROM information_schema.columns c
       WHERE c.table_schema = $1 AND c.table_name = $2
       ORDER BY c.ordinal_position`,
      [schema, table]
    )

    const indexes = await client.query(
      `SELECT i.relname AS name,
              ix.indisunique AS is_unique,
              am.amname AS index_type,
              pg_get_indexdef(ix.indexrelid) AS definition
       FROM pg_index ix
       JOIN pg_class t ON t.oid = ix.indrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_class i ON i.oid = ix.indexrelid
       JOIN pg_am am ON am.oid = i.relam
       WHERE n.nspname = $1 AND t.relname = $2
       ORDER BY i.relname`,
      [schema, table]
    )

    const foreignKeys = await client.query(
      `SELECT con.conname AS name,
              CASE WHEN src.relname = $2 AND src_ns.nspname = $1 THEN 'out' ELSE 'in' END AS direction,
              src.relname AS from_table,
              pg_get_constraintdef(con.oid) AS definition
       FROM pg_constraint con
       JOIN pg_class src ON src.oid = con.conrelid
       JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
       JOIN pg_class tgt ON tgt.oid = con.confrelid
       JOIN pg_namespace tgt_ns ON tgt_ns.oid = tgt.relnamespace
       WHERE con.contype = 'f'
         AND ((src_ns.nspname = $1 AND src.relname = $2) OR (tgt_ns.nspname = $1 AND tgt.relname = $2))
       ORDER BY direction, con.conname`,
      [schema, table]
    )

    return {
      table,
      schema,
      size: sizeRow?.total ?? 'unknown',
      estRows: sizeRow && Number(sizeRow.est_rows) >= 0 ? Number(sizeRow.est_rows) : null,
      columns: columns.map(c => ({
        name: c.column_name,
        type: c.data_type,
        nullable: c.is_nullable === 'YES',
        defaultValue: c.column_default ?? null,
        primaryKey: Boolean(c.is_primary_key),
      })),
      indexes: indexes.map(i => ({
        name: i.name,
        unique: Boolean(i.is_unique),
        type: i.index_type,
        definition: i.definition,
      })),
      foreignKeys: foreignKeys.map(f => ({
        direction: f.direction,
        name: f.name,
        fromTable: f.from_table,
        definition: f.definition,
      })),
    }
  }

  // MySQL
  const tableRow = await client.get(
    `SELECT TABLE_ROWS AS est_rows, (COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0)) AS total_bytes
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND TABLE_TYPE = 'BASE TABLE'`,
    [schema, table]
  )
  if (!tableRow) throw new Error(`No such table "${table}" in schema "${schema}"`)

  const columns = await client.query(
    `SELECT COLUMN_NAME AS column_name, COLUMN_TYPE AS data_type, IS_NULLABLE AS is_nullable,
            COLUMN_DEFAULT AS column_default, COLUMN_KEY AS column_key
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [schema, table]
  )

  const statRows = await client.query(
    `SELECT INDEX_NAME AS name, NON_UNIQUE AS non_unique, INDEX_TYPE AS index_type,
            COLUMN_NAME AS column_name, SEQ_IN_INDEX AS seq
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
     ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
    [schema, table]
  )
  const indexMap = new Map()
  for (const row of statRows) {
    if (!indexMap.has(row.name)) {
      indexMap.set(row.name, { name: row.name, unique: Number(row.non_unique) === 0, type: row.index_type, cols: [] })
    }
    indexMap.get(row.name).cols.push(row.column_name)
  }
  const indexes = [...indexMap.values()].map(i => ({
    name: i.name,
    unique: i.unique,
    type: i.type,
    definition: `${i.unique ? 'UNIQUE ' : ''}${i.type} (${i.cols.join(', ')})`,
  }))

  const fkRows = await client.query(
    `SELECT CONSTRAINT_NAME AS name, TABLE_NAME AS from_table, COLUMN_NAME AS from_col,
            REFERENCED_TABLE_NAME AS to_table, REFERENCED_COLUMN_NAME AS to_col
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE REFERENCED_TABLE_NAME IS NOT NULL
       AND ((TABLE_SCHEMA = ? AND TABLE_NAME = ?) OR (REFERENCED_TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME = ?))
     ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION`,
    [schema, table, schema, table]
  )
  const foreignKeys = fkRows.map(f => ({
    direction: f.from_table === table ? 'out' : 'in',
    name: f.name,
    fromTable: f.from_table,
    definition: `FOREIGN KEY (${f.from_col}) REFERENCES ${f.to_table}(${f.to_col})`,
  }))

  return {
    table,
    schema,
    size: formatBytes(tableRow.total_bytes),
    estRows: tableRow.est_rows === null || tableRow.est_rows === undefined ? null : Number(tableRow.est_rows),
    columns: columns.map(c => ({
      name: c.column_name,
      type: c.data_type,
      nullable: c.is_nullable === 'YES',
      defaultValue: c.column_default ?? null,
      primaryKey: c.column_key === 'PRI',
    })),
    indexes,
    foreignKeys,
  }
}

/** Exact row counts for all tables in schema or an explicit subset. */
export async function countTables(client, engine, schema, filterTables = []) {
  const all = await listTables(client, engine, schema)
  const existing = new Set(all.map(t => t.name))

  let targets = all.map(t => t.name)
  if (filterTables.length > 0) {
    const missing = filterTables.filter(t => !existing.has(t))
    if (missing.length > 0) {
      throw new Error(`Unknown table(s) in schema "${schema}": ${missing.join(', ')}`)
    }
    targets = filterTables
  }

  const results = []
  const qSchema = quoteIdent(engine, schema)
  for (const name of targets) {
    const row = await client.get(`SELECT COUNT(*) AS cnt FROM ${qSchema}.${quoteIdent(engine, name)}`)
    results.push({ name, rows: Number(row?.cnt ?? 0) })
  }
  results.sort((a, b) => b.rows - a.rows || a.name.localeCompare(b.name))
  return results
}

/** Plain EXPLAIN only — rejects ANALYZE or multi-statement input so nothing executes. */
export async function explainStatement(client, engine, statement) {
  const statements = splitStatements(statement)
  if (statements.length === 0) throw new Error('Nothing to explain. Pass a SQL statement.')
  if (statements.length > 1) throw new Error('Explain accepts one statement at a time.')
  const body = stripLeadingComments(statements[0])
  if (/^(explain|analyze)\b/i.test(body)) {
    throw new Error('Pass the SQL statement without leading EXPLAIN or ANALYZE (plain EXPLAIN is added automatically).')
  }
  const rows = await client.query(`EXPLAIN ${body}`)
  return { engine, rows }
}
