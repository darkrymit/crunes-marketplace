import { db } from '@lib/db'
import { env, vars, rune, section, sqlite, fs } from '@utils'
import { listDatabases, resolveDatabase, assertConfigured, assertAccess } from './config.js'
import {
  splitStatements,
  isReadStatement,
  isReadOnly,
  hasTransactionControl,
  hasMySqlImplicitCommit,
  formatTable,
} from './sql.js'
import { defaultSchema, listTables, describeTable, countTables, explainStatement } from './dialects.js'
import { cachedFetch } from './cache.js'

const SQL_KEYWORDS = [
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON',
  'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'DISTINCT', 'AS', 'AND',
  'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'ILIKE', 'COUNT', 'SUM', 'AVG',
  'MIN', 'MAX', 'EXPLAIN', 'SHOW', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'CREATE', 'ALTER', 'DROP', 'BEGIN', 'COMMIT', 'ROLLBACK',
]

function getDbConfig() {
  const databases = vars.read('databases', {})
  const defaultName = vars.read('default', '')
  const cacheEnabled = vars.read('cache', true) !== false
  const cacheTtl = Number(vars.read('cacheTtl', 600)) || 600
  return { databases, defaultName, cacheEnabled, cacheTtl }
}

async function resolveTarget(args) {
  const { databases, defaultName } = getDbConfig()
  const envName = args.db ? null : await env.read('CRUNES_DB', null)
  const entry = resolveDatabase(databases, { requested: args.db, envName, defaultName })
  assertConfigured(entry)
  const schema = args.schema || entry.schema || defaultSchema(entry.engine, entry.database)
  return { entry, schema }
}

function renderRows(rows, limit, pretty) {
  if (!Array.isArray(rows) || rows.length === 0) return ['_No rows returned._']
  const shown = rows.slice(0, limit)
  const columns = Object.keys(shown[0])
  const lines = [formatTable(columns, shown.map(r => columns.map(c => r[c])), pretty)]
  if (rows.length > shown.length) {
    lines.push('', `_${rows.length - shown.length} more row(s) — raise --limit to see them._`)
  }
  return lines
}

function cacheFooter(status, timestamp) {
  if (!timestamp) return ''
  return `\n> Schema cache: ${timestamp} (${status})`
}

function renderDescribe(info, dbName, pretty, footer = '') {
  const est = info.estRows === null ? '?' : String(info.estRows)
  const lines = [
    `## Describe: ${info.table} (${dbName} · ${info.schema})`,
    '',
    `- Size: ${info.size} · ~${est} rows (estimate)`,
    '',
    '### Columns',
    formatTable(
      ['Column', 'Type', 'Null', 'Default', 'PK'],
      info.columns.map(c => [c.name, c.type, c.nullable ? 'yes' : 'no', c.defaultValue, c.primaryKey ? 'yes' : '']),
      pretty
    ),
    '',
    '### Indexes',
    info.indexes.length === 0
      ? '_None._'
      : formatTable(['Name', 'Type', 'Unique', 'Definition'],
        info.indexes.map(i => [i.name, i.type, i.unique ? 'yes' : 'no', i.definition]), pretty),
    '',
    '### Foreign keys',
    info.foreignKeys.length === 0
      ? '_None._'
      : formatTable(['Direction', 'From', 'Definition'],
        info.foreignKeys.map(f => [f.direction, f.fromTable, f.definition]), pretty),
  ]
  if (footer) lines.push(footer)
  return lines.join('\n')
}

async function runEach(client, sql) {
  const results = []
  for (const statement of splitStatements(sql)) {
    results.push(isReadStatement(statement)
      ? { rows: await client.query(statement) }
      : { changes: (await client.exec(statement))?.changes ?? null })
  }
  return results
}

async function withClient(entry, readOnly, fn) {
  const client = readOnly
    ? await db.connect(entry.url, { readOnly: true })
    : await db.connect(entry.url)
  try {
    return await fn(client)
  } finally {
    await client.close()
  }
}

// ---------------------------------------------------------------------------
// CLI Commands
// ---------------------------------------------------------------------------

async function cmdList(args) {
  const { databases, defaultName } = getDbConfig()
  const entries = listDatabases(databases)
  if (entries.length === 0) {
    return section.create('db-list', {
      type: 'markdown',
      content: '_No databases configured._ Add entries under `runes["crunes@db:db"].vars.databases` in `.crunes/config.json`.',
    })
  }
  const soleDefault = !defaultName && entries.length === 1 ? entries[0].name : defaultName
  const rows = entries.map(e => [
    e.name === soleDefault ? `${e.name} (default)` : e.name,
    e.engine ?? '—',
    e.display,
    e.access,
    e.configured ? 'ready' : 'not configured',
  ])
  const content = [
    '## Configured Databases',
    '',
    formatTable(['Name', 'Engine', 'Target', 'Access', 'Status'], rows, Boolean(args.pretty)),
  ].join('\n')
  return section.create('db-list', { type: 'markdown', content })
}

async function cmdTables(args) {
  const { entry, schema } = await resolveTarget(args)
  assertAccess(entry, 'shape', '"table list"')
  const { cacheEnabled, cacheTtl } = getDbConfig()

  const { data: tables, status, timestamp } = await cachedFetch({
    enabled: cacheEnabled,
    ttlSeconds: cacheTtl,
    forceRefresh: Boolean(args.refresh),
    dbKey: `${entry.name}::${schema}`,
    kind: 'tables',
    openStore: () => sqlite.open('@local-sqlite', 'db-schema-cache'),
    fetchLive: () => withClient(entry, true, client => listTables(client, entry.engine, schema)),
  })

  const lines = [
    `## Tables: ${entry.name} (${schema})`,
    '',
    tables.length === 0
      ? '_No base tables found._'
      : formatTable(
          ['Table', 'Est. Rows'],
          tables.map(t => [t.name, t.estRows === null ? '?' : t.estRows]),
          Boolean(args.pretty)
        ),
  ]
  const footer = cacheFooter(status, timestamp)
  if (footer) lines.push(footer)
  return section.create('db-tables', { type: 'markdown', content: lines.join('\n') })
}

async function cmdDescribe(args) {
  const { entry, schema } = await resolveTarget(args)
  assertAccess(entry, 'shape', '"table describe"')
  const tableName = String(args.tableName ?? '').trim()
  if (!tableName) throw new Error('Pass a table name: crunes run db table describe <table>')

  const { cacheEnabled, cacheTtl } = getDbConfig()
  const { data: info, status, timestamp } = await cachedFetch({
    enabled: cacheEnabled,
    ttlSeconds: cacheTtl,
    forceRefresh: Boolean(args.refresh),
    dbKey: `${entry.name}::${schema}`,
    kind: 'describe',
    name: tableName,
    openStore: () => sqlite.open('@local-sqlite', 'db-schema-cache'),
    fetchLive: () => withClient(entry, true, client => describeTable(client, entry.engine, tableName, schema)),
  })

  return section.create('db-describe', {
    type: 'markdown',
    content: renderDescribe(info, entry.name, Boolean(args.pretty), cacheFooter(status, timestamp)),
  })
}

async function cmdCounts(args) {
  const { entry, schema } = await resolveTarget(args)
  assertAccess(entry, 'shape', '"table count"')
  const limit = parseInt(args.limit ?? '50', 10)
  const filterTables = Array.isArray(args.tables)
    ? args.tables.flatMap(t => String(t).split(',')).map(t => t.trim()).filter(Boolean)
    : []

  const rows = await withClient(entry, true, client => countTables(client, entry.engine, schema, filterTables))
  const filtered = (args.all || filterTables.length > 0) ? rows : rows.filter(r => r.rows > 0)
  const shown = filtered.slice(0, limit)

  const lines = [
    `## Row counts: ${entry.name} (${schema})${args.all || filterTables.length > 0 ? '' : ' — non-empty'}`,
    '',
    shown.length === 0
      ? '_No matching tables (use --all to include empty tables)._'
      : formatTable(['Table', 'Rows'], shown.map(r => [r.name, r.rows]), Boolean(args.pretty)),
  ]
  if (filtered.length > shown.length) {
    lines.push('', `_${filtered.length - shown.length} more — raise --limit._`)
  }
  return section.create('db-counts', { type: 'markdown', content: lines.join('\n') })
}

async function cmdExplain(args) {
  const { entry } = await resolveTarget(args)
  assertAccess(entry, 'shape', '"explain"')
  const statement = String(args.statement ?? '').trim()
  if (!statement) throw new Error('Nothing to explain. Pass a SQL statement.')

  const { engine, rows } = await withClient(entry, true, client => explainStatement(client, entry.engine, statement))
  let body
  if (engine === 'postgres') {
    body = ['```', rows.map(r => Object.values(r)[0]).join('\n'), '```'].join('\n')
  } else {
    body = renderRows(rows, 100, Boolean(args.pretty)).join('\n')
  }
  return section.create('db-explain', {
    type: 'markdown',
    content: [`## Explain: ${entry.name}`, '', body].join('\n'),
  })
}

async function runDryRun(entry, statement, header) {
  if (hasTransactionControl(statement)) {
    throw new Error(
      'A dry run cannot contain BEGIN, COMMIT, ROLLBACK, or SAVEPOINT: ' +
      'the script\'s own COMMIT would write for real.'
    )
  }
  if (entry.engine === 'mysql' && hasMySqlImplicitCommit(statement)) {
    throw new Error(
      'MySQL implicitly commits DDL statements (CREATE/ALTER/DROP/TRUNCATE/RENAME) even inside a transaction, ' +
      'so --dry-run cannot roll them back. Remove DDL statements or run without --dry-run.'
    )
  }

  const rollbackSentinel = Symbol('dry-run')
  let results = []
  await withClient(entry, false, async client => {
    try {
      await client.transaction(async tx => {
        results = await runEach(tx, statement)
        throw { [rollbackSentinel]: true }
      })
    } catch (err) {
      if (!err || typeof err !== 'object' || !err[rollbackSentinel]) throw err
    }
  })

  const describe = r => 'rows' in r
    ? `${Array.isArray(r.rows) ? r.rows.length : 0} row(s) read`
    : r.changes !== null ? `would affect ${r.changes} row(s)` : 'driver reported no row count'

  const lines = [header, '']
  if (results.length === 1) {
    const d = describe(results[0])
    lines.push(`_${d.charAt(0).toUpperCase() + d.slice(1)}. Rolled back — nothing was changed._`)
  } else {
    results.forEach((r, i) => lines.push(`- Statement ${i + 1}: ${describe(r)}`))
    lines.push('', '_Rolled back — nothing was changed._')
  }
  return section.create('db-query', { type: 'markdown', content: lines.join('\n') })
}

async function cmdQuery(args) {
  const { entry } = await resolveTarget(args)
  const pretty = Boolean(args.pretty)
  const limit = parseInt(args.limit ?? '50', 10)
  const wantsWrite = Boolean(args.write)
  const dryRun = Boolean(args.dryRun)
  const raw = String(args.statement ?? '')

  const statement = raw.startsWith('@')
    ? await fs.read(raw.slice(1), { throw: true })
    : raw

  if (!statement.trim()) {
    throw new Error('Nothing to run. Pass SQL text, or @path/to/file.sql.')
  }

  if (wantsWrite || dryRun) {
    assertAccess(entry, 'write', dryRun ? '--dry-run' : '--write')
  } else {
    assertAccess(entry, 'read', '"query"')
    if (!isReadOnly(statement)) {
      throw new Error('This statement is not a read. Re-run with --write to modify data, or --dry-run to preview affected rows.')
    }
  }

  const source = raw.startsWith('@') ? raw.slice(1) : 'inline SQL'
  const header = `## Query: ${entry.name} — ${source}${dryRun ? ' (dry run)' : ''}`

  if (dryRun) return await runDryRun(entry, statement, header)

  const results = await withClient(entry, !wantsWrite, async client => {
    if (!wantsWrite) {
      const statements = splitStatements(statement)
      const out = []
      for (const stmt of statements) out.push({ rows: await client.query(stmt) })
      return out
    }
    return isReadOnly(statement) || hasTransactionControl(statement)
      ? await runEach(client, statement)
      : await client.transaction(tx => runEach(tx, statement))
  })

  const lines = [header]
  results.forEach((r, i) => {
    if (results.length > 1) lines.push('', `### Statement ${i + 1}`)
    if ('rows' in r) {
      lines.push('', ...renderRows(r.rows, limit, pretty))
    } else {
      lines.push('', r.changes !== null
        ? `_Statement ran. ${r.changes} row(s) affected._`
        : '_Statement ran, but the driver reported no row count._')
    }
  })
  return section.create('db-query', { type: 'markdown', content: lines.join('\n') })
}

// ---------------------------------------------------------------------------
// CLI Args & Entrypoint
// ---------------------------------------------------------------------------

export function args(b) {
  const dbNames = Object.keys(vars.read('databases', {}))
  const dbDesc = dbNames.length > 0
    ? `Target database: ${dbNames.join('|')} (or CRUNES_DB / vars.default)`
    : 'Target database name (or CRUNES_DB / vars.default)'

  b.option('-h, --help', 'Show help')
    .option('-d, --db <name>', dbDesc)
    .option('--schema <name>', 'Schema name (default: "public" for Postgres, database name for MySQL)')
    .option('--refresh', 'Bypass schema cache and fetch live metadata', false)
    .option('--pretty', 'Terminal-formatted aligned columns (default: markdown)', false)

  b.command('list', 'List configured databases (credentials masked)')
  b.command('table', 'The tables of a database', c => {
    c.command('list', 'List base tables with estimated row counts')
    c.command('describe', 'Columns, indexes, foreign keys, and size for a table', sub => {
      sub.positional('<tableName>', 'Table name')
    })
    c.command('count', 'Exact row counts per table', sub => {
      sub
        .positional('[tables...]', 'Optional table name(s) to count (default: all)')
        .option('--all', 'Include empty tables', false)
        .option('--limit <n>', 'Max tables to print (default: 50)')
    })
  })
  b.command('explain', 'Query plan for a statement (plain EXPLAIN only, never ANALYZE)', sub => {
    sub.positional('<statement>', 'SQL statement to explain')
  })
  b.command('query', 'Run SQL against a database (read-only by default)', sub => {
    sub
      .positional('<statement>', 'SQL text, or @path/to/file.sql')
      .option('--limit <n>', 'Max rows to print (default: 50)')
      .option('--write', 'Allow statements that modify data (requires access "write" and db.connect permission)', false)
      .option('--dry-run', 'Run inside a transaction, report affected rows, then roll back', false)
  })

  return b
}

const HANDLERS = {
  list: cmdList,
  'table list': cmdTables,
  'table describe': cmdDescribe,
  'table count': cmdCounts,
  explain: cmdExplain,
  query: cmdQuery,
}

export async function run(parsed) {
  if (parsed.help || !parsed.$command || parsed.$command === 'table') return rune.helpSection(parsed.$command || '')
  const handler = HANDLERS[parsed.$command]
  if (!handler) throw new Error(`Unknown command: ${parsed.$command}`)
  return await handler(parsed)
}

// ---------------------------------------------------------------------------
// Interactive REPL Lifecycle
// ---------------------------------------------------------------------------

let replState = null

function replPrompt() {
  if (!replState) return 'db> '
  return `${replState.entry.name}[${replState.write ? 'rw' : 'ro'}]> `
}

async function openReplConnection(args) {
  const { entry, schema } = await resolveTarget(args)
  const write = Boolean(args.write)
  assertAccess(entry, write ? 'write' : 'read', write ? 'repl --write' : 'repl')
  const client = write
    ? await db.connect(entry.url)
    : await db.connect(entry.url, { readOnly: true })

  let tableNames = []
  try {
    tableNames = (await listTables(client, entry.engine, schema)).map(t => t.name)
  } catch {
    // Non-fatal: completion falls back to SQL keywords only.
  }

  return {
    entry,
    schema,
    client,
    write,
    limit: parseInt(args.limit ?? '50', 10) || 50,
    pretty: Boolean(args.pretty),
    tableNames,
  }
}

export function argsRepl(b) {
  const dbNames = Object.keys(vars.read('databases', {}))
  const dbDesc = dbNames.length > 0
    ? `Target database: ${dbNames.join('|')}`
    : 'Target database name'

  return b
    .option('-d, --db <name>', dbDesc)
    .option('--schema <name>', 'Schema name')
    .option('--write', 'Open read-write session (requires access "write" and db.connect permission)', false)
    .option('--limit <n>', 'Max rows to print per query (default: 50)')
    .option('--pretty', 'Terminal-formatted aligned columns', false)
}

export async function repl(args) {
  replState = await openReplConnection(args)
  return replPrompt()
}

export function bannerRepl() {
  if (!replState) return ''
  const mode = replState.write ? 'read-write' : 'read-only'
  return `Connected to ${replState.entry.name} (${replState.entry.display}, ${mode}) — /help for commands`
}

export function commandsRepl(b) {
  return b
    .command('dbs', 'List configured databases')
    .command('tables', 'List tables in the current schema')
    .command('describe', 'Describe a table', sub => sub.positional('<tableName>', 'Table name'))
    .command('use', 'Switch to another configured database', sub => sub.positional('<name>', 'Database name'))
    .command('limit', 'Set max rows printed per query', sub => sub.positional('<n>', 'Row limit'))
}

export async function inputRepl(input) {
  if (input.type === 'eof' || input.type === 'interrupt') {
    await disposeRepl()
    return { type: 'done', message: 'Disconnected.' }
  }

  if (input.type === 'command') {
    const cmd = input.args.$command
    try {
      if (cmd === 'dbs') {
        section.emit(await cmdList({ pretty: replState.pretty }))
        return undefined
      }
      if (cmd === 'tables') {
        const tables = await listTables(replState.client, replState.entry.engine, replState.schema)
        replState.tableNames = tables.map(t => t.name)
        section.emit(section.create('db-tables', {
          type: 'markdown',
          content: tables.length === 0
            ? '_No base tables found._'
            : formatTable(['Table', 'Est. Rows'], tables.map(t => [t.name, t.estRows === null ? '?' : t.estRows]), replState.pretty),
        }))
        return undefined
      }
      if (cmd === 'describe') {
        const info = await describeTable(replState.client, replState.entry.engine, input.args.tableName, replState.schema)
        section.emit(section.create('db-describe', {
          type: 'markdown',
          content: renderDescribe(info, replState.entry.name, replState.pretty),
        }))
        return undefined
      }
      if (cmd === 'use') {
        const next = await openReplConnection({
          db: input.args.name,
          write: replState.write,
          limit: replState.limit,
          pretty: replState.pretty,
        })
        await disposeRepl()
        replState = next
        section.emit(section.create('db-use', {
          type: 'markdown',
          content: `Switched to **${replState.entry.name}** (${replState.entry.display}, ${replState.write ? 'read-write' : 'read-only'}).`,
        }))
        return replPrompt()
      }
      if (cmd === 'limit') {
        const n = parseInt(input.args.n, 10)
        if (!Number.isFinite(n) || n <= 0) throw new Error('Limit must be a positive integer.')
        replState.limit = n
        section.emit(section.create('db-limit', { type: 'markdown', content: `Row limit set to ${n}.` }))
        return undefined
      }
    } catch (err) {
      section.emit(section.create('db-error', { type: 'markdown', content: `**Error:** ${err.message}` }))
      return undefined
    }
    return undefined
  }

  const trimmed = String(input.text ?? '').trim()
  if (!trimmed) return undefined

  try {
    if (!replState.write && !isReadOnly(trimmed)) {
      throw new Error('Session is read-only. Restart with `crunes repl db --write` to modify data.')
    }
    const statements = splitStatements(trimmed)
    const lines = []
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i]
      if (statements.length > 1) lines.push(`### Statement ${i + 1}`, '')
      if (!replState.write || isReadStatement(stmt)) {
        const rows = await replState.client.query(stmt)
        lines.push(...renderRows(rows, replState.limit, replState.pretty))
      } else {
        const { changes } = await replState.client.exec(stmt)
        lines.push(changes !== null ? `_Statement ran. ${changes} row(s) affected._` : '_Statement ran._')
      }
      if (i < statements.length - 1) lines.push('')
    }
    section.emit(section.create('db-result', { type: 'markdown', content: lines.join('\n') }))
  } catch (err) {
    section.emit(section.create('db-error', { type: 'markdown', content: `**Error:** ${err.message}` }))
  }
  return replPrompt()
}

export async function completeInputRepl(tokens) {
  const partial = String(tokens[tokens.length - 1] ?? '')
  const lower = partial.toLowerCase()
  const tables = replState?.tableNames ?? []
  const matchingTables = tables.filter(t => t.toLowerCase().startsWith(lower))
  const matchingKeywords = SQL_KEYWORDS.filter(k => k.toLowerCase().startsWith(lower))
  return [...matchingTables, ...matchingKeywords]
}

export async function disposeRepl() {
  if (replState?.client) {
    const c = replState.client
    replState = null
    await c.close()
  } else {
    replState = null
  }
}
