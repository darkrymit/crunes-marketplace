import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import {
  parseDatabaseEntry,
  listDatabases,
  resolveDatabase,
  assertConfigured,
  assertAccess,
} from '../src/config.js'
import {
  splitStatements,
  isReadStatement,
  isReadOnly,
  hasTransactionControl,
  hasMySqlImplicitCommit,
  formatTable,
} from '../src/sql.js'
import {
  quoteIdent,
  defaultSchema,
  listTables,
  describeTable,
  countTables,
  explainStatement,
} from '../src/dialects.js'
import { cachedFetch } from '../src/cache.js'
import manifest from '../.crunes-package/manifest.json' with { type: 'json' }

// ---------------------------------------------------------------------------
// 1. config.js
// ---------------------------------------------------------------------------

describe('config', () => {
  it('parses string URLs and masks credentials in display', () => {
    const entry = parseDatabaseEntry('local', 'postgres://alice:s3cr3t@localhost:5432/shop')
    assert.equal(entry.engine, 'postgres')
    assert.equal(entry.access, 'read')
    assert.equal(entry.display, 'postgres://localhost:5432/shop')
    assert.equal(entry.permissionPlace, 'postgres:localhost:5432/shop')
    assert.ok(!entry.display.includes('s3cr3t'))
    assert.ok(!entry.display.includes('alice'))
  })

  it('injects split user/password and honors access tier', () => {
    const entry = parseDatabaseEntry('prod', {
      url: 'mysql://db.internal/billing',
      user: 'reader',
      password: 'p@ss:word',
      access: 'shape',
    })
    assert.equal(entry.engine, 'mysql')
    assert.equal(entry.access, 'shape')
    assert.equal(entry.display, 'mysql://db.internal:3306/billing')
    assert.ok(entry.url.includes('reader:p%40ss%3Aword@db.internal'))
  })

  it('tolerates empty URLs (from unset ${env:NAME:-}) without crashing', () => {
    const entry = parseDatabaseEntry('staging', '')
    assert.equal(entry.configured, false)
    assert.equal(entry.display, '(not configured)')
    assert.throws(() => assertConfigured(entry), /empty URL/)
  })

  it('rejects unsupported protocols and invalid access tiers', () => {
    assert.throws(() => parseDatabaseEntry('x', 'mongodb://localhost/a'), /unsupported protocol/)
    assert.throws(() => parseDatabaseEntry('x', { url: 'postgres://localhost/a', access: 'admin' }), /invalid access/)
  })

  it('resolves DB by requested > env > default > sole DB', () => {
    const map = {
      local: 'postgres://localhost/a',
      prod: { url: 'postgres://prod/a', access: 'shape' },
    }
    assert.equal(resolveDatabase(map, { requested: 'prod', defaultName: 'local' }).name, 'prod')
    assert.equal(resolveDatabase(map, { envName: 'prod', defaultName: 'local' }).name, 'prod')
    assert.equal(resolveDatabase(map, { defaultName: 'local' }).name, 'local')
    assert.throws(() => resolveDatabase(map, {}), /Multiple databases configured/)
    assert.throws(() => resolveDatabase(map, { requested: 'nope' }), /Unknown database "nope"/)
    assert.equal(resolveDatabase({ only: 'mysql://localhost/db' }, {}).name, 'only')
    assert.throws(() => resolveDatabase({}, {}), /No databases configured/)
  })

  it('enforces access tier hierarchy shape < read < write', () => {
    const shapeDb = parseDatabaseEntry('prod', { url: 'postgres://localhost/a', access: 'shape' })
    const readDb = parseDatabaseEntry('dev', { url: 'postgres://localhost/a', access: 'read' })
    const writeDb = parseDatabaseEntry('local', { url: 'postgres://localhost/a', access: 'write' })

    assert.doesNotThrow(() => assertAccess(shapeDb, 'shape', 'tables'))
    assert.throws(() => assertAccess(shapeDb, 'read', 'query'), /requires "read"/)
    assert.throws(() => assertAccess(readDb, 'write', '--write'), /requires "write"/)
    assert.doesNotThrow(() => assertAccess(writeDb, 'write', '--write'))
  })
})

// ---------------------------------------------------------------------------
// 2. sql.js
// ---------------------------------------------------------------------------

describe('sql', () => {
  it('splits statements while respecting quotes, dollar-quotes, backticks, and comments', () => {
    const sql = `
      -- leading ; comment
      SELECT 'a;b', "c;d", \`e;f\`;
      /* block ; comment */
      SELECT $$semi;colon$$;
      # mysql comment ;
      SELECT 1;
    `
    const parts = splitStatements(sql)
    assert.equal(parts.length, 3)
    assert.ok(parts[0].includes("'a;b'"))
    assert.ok(parts[1].includes('$$semi;colon$$'))
    assert.ok(parts[2].includes('# mysql comment ;'))
    assert.ok(parts[2].includes('SELECT 1'))
  })

  it('distinguishes read-only statements from writes, write-CTEs, and EXPLAIN ANALYZE', () => {
    assert.equal(isReadStatement('SELECT 1'), true)
    assert.equal(isReadStatement('-- note\nWITH x AS (SELECT 1) SELECT * FROM x'), true)
    assert.equal(isReadStatement('EXPLAIN SELECT 1'), true)
    assert.equal(isReadStatement('EXPLAIN ANALYZE DELETE FROM users'), false)
    assert.equal(isReadStatement('WITH x AS (SELECT 1) DELETE FROM users'), false)
    assert.equal(isReadStatement('UPDATE users SET a = 1'), false)
    assert.equal(isReadOnly('SELECT 1; DELETE FROM users'), false)
    assert.equal(isReadOnly('SELECT 1; SELECT 2'), true)
  })

  it('detects transaction control and MySQL implicit-commit DDL', () => {
    assert.equal(hasTransactionControl('SELECT 1; COMMIT'), true)
    assert.equal(hasTransactionControl('BEGIN; UPDATE t SET x = 1'), true)
    assert.equal(hasTransactionControl('UPDATE t SET x = 1'), false)
    assert.equal(hasMySqlImplicitCommit('ALTER TABLE users ADD COLUMN x INT'), true)
    assert.equal(hasMySqlImplicitCommit('TRUNCATE TABLE logs'), true)
    assert.equal(hasMySqlImplicitCommit('DELETE FROM logs WHERE id = 1'), false)
  })

  it('formats Markdown and pretty ASCII tables safely', () => {
    const md = formatTable(['A', 'B'], [['x|y', null], [new Date(0), new Uint8Array([1, 2])]], false)
    assert.ok(md.includes('| x\\|y | — |'))
    assert.ok(md.includes('1970-01-01T00:00:00.000Z'))
    assert.ok(md.includes('<2 bytes>'))

    const pretty = formatTable(['Name', 'Rows'], [['orders', 42]], true)
    assert.ok(pretty.includes('------+-----'))
    assert.ok(pretty.includes('orders | 42'))
  })
})

// ---------------------------------------------------------------------------
// 3. dialects.js (PostgreSQL + MySQL)
// ---------------------------------------------------------------------------

describe('dialects', () => {
  it('quotes identifiers and picks default schema per engine', () => {
    assert.equal(quoteIdent('postgres', 'a"b'), '"a""b"')
    assert.equal(quoteIdent('mysql', 'a`b'), '`a``b`')
    assert.equal(defaultSchema('postgres', 'shop'), 'public')
    assert.equal(defaultSchema('mysql', 'shop'), 'shop')
  })

  it('lists and describes tables on PostgreSQL', async () => {
    const client = {
      async query(sql) {
        if (sql.includes('information_schema.tables')) return [{ table_name: 'orders', est_rows: '120' }, { table_name: 'empty', est_rows: '-1' }]
        if (sql.includes('information_schema.columns')) return [{ column_name: 'id', data_type: 'bigint', is_nullable: 'NO', column_default: null, is_primary_key: true }]
        if (sql.includes('pg_get_indexdef')) return [{ name: 'orders_pkey', is_unique: true, index_type: 'btree', definition: 'CREATE UNIQUE INDEX orders_pkey ON public.orders (id)' }]
        if (sql.includes('pg_constraint')) return [{ name: 'fk_user', direction: 'out', from_table: 'orders', definition: 'FOREIGN KEY (user_id) REFERENCES users(id)' }]
        return []
      },
      async get(sql, params) {
        if (sql.includes('SELECT 1 AS ok')) return params[1] === 'orders' ? { ok: 1 } : null
        if (sql.includes('pg_size_pretty')) return { total: '64 kB', est_rows: '120' }
        if (sql.includes('COUNT(*)')) return { cnt: 120 }
        return null
      },
    }

    const tables = await listTables(client, 'postgres', 'public')
    assert.deepEqual(tables, [{ name: 'orders', estRows: 120 }, { name: 'empty', estRows: null }])

    const info = await describeTable(client, 'postgres', 'orders', 'public')
    assert.equal(info.size, '64 kB')
    assert.equal(info.columns[0].primaryKey, true)
    assert.equal(info.indexes[0].name, 'orders_pkey')
    assert.equal(info.foreignKeys[0].direction, 'out')

    await assert.rejects(() => describeTable(client, 'postgres', 'ghost', 'public'), /No such table "ghost"/)

    const counts = await countTables(client, 'postgres', 'public', ['orders'])
    assert.deepEqual(counts, [{ name: 'orders', rows: 120 }])
    await assert.rejects(() => countTables(client, 'postgres', 'public', ['nope']), /Unknown table/)
  })

  it('lists and describes tables on MySQL', async () => {
    const client = {
      async query(sql) {
        if (sql.includes('information_schema.TABLES')) return [{ table_name: 'items', est_rows: 50 }]
        if (sql.includes('information_schema.COLUMNS')) return [{ column_name: 'id', data_type: 'int', is_nullable: 'NO', column_default: null, column_key: 'PRI' }]
        if (sql.includes('information_schema.STATISTICS')) return [{ name: 'PRIMARY', non_unique: 0, index_type: 'BTREE', column_name: 'id', seq: 1 }]
        if (sql.includes('KEY_COLUMN_USAGE')) return [{ name: 'fk_order', from_table: 'items', from_col: 'order_id', to_table: 'orders', to_col: 'id' }]
        return []
      },
      async get(sql, params) {
        if (sql.includes('DATA_LENGTH')) return params[1] === 'items' ? { est_rows: 50, total_bytes: 16384 } : null
        return null
      },
    }

    const tables = await listTables(client, 'mysql', 'shop')
    assert.deepEqual(tables, [{ name: 'items', estRows: 50 }])

    const info = await describeTable(client, 'mysql', 'items', 'shop')
    assert.equal(info.size, '16 KB')
    assert.equal(info.columns[0].primaryKey, true)
    assert.equal(info.indexes[0].definition, 'UNIQUE BTREE (id)')
    assert.equal(info.foreignKeys[0].direction, 'out')
  })

  it('runs plain EXPLAIN and rejects ANALYZE or multi-statement input', async () => {
    const seen = []
    const client = { async query(sql) { seen.push(sql); return [{ 'QUERY PLAN': 'Seq Scan on orders' }] } }
    const res = await explainStatement(client, 'postgres', 'SELECT * FROM orders;')
    assert.deepEqual(seen, ['EXPLAIN SELECT * FROM orders'])
    assert.equal(res.rows.length, 1)

    await assert.rejects(() => explainStatement(client, 'postgres', 'ANALYZE DELETE FROM orders'), /without leading EXPLAIN or ANALYZE/)
    await assert.rejects(() => explainStatement(client, 'postgres', 'SELECT 1; SELECT 2'), /one statement at a time/)
  })
})

// ---------------------------------------------------------------------------
// 4. cache.js
// ---------------------------------------------------------------------------

describe('cache', () => {
  function makeMemoryStore() {
    const map = new Map()
    let opens = 0
    return {
      get opens() { return opens },
      async openStore() {
        opens++
        return {
          async run() {},
          async get(_sql, [dbKey, kind, name]) { return map.get(`${dbKey}|${kind}|${name}`) ?? null },
          async exec(_sql, [dbKey, kind, name, payload, refreshedAt]) {
            map.set(`${dbKey}|${kind}|${name}`, { payload, refreshed_at: refreshedAt })
          },
          async close() {},
        }
      },
    }
  }

  it('skips SQLite completely when enabled is false', async () => {
    const store = makeMemoryStore()
    const res = await cachedFetch({
      enabled: false,
      dbKey: 'local::public',
      kind: 'tables',
      openStore: store.openStore,
      fetchLive: async () => [{ name: 'users' }],
    })
    assert.equal(store.opens, 0)
    assert.equal(res.status, 'live')
    assert.equal(res.timestamp, null)
  })

  it('caches within TTL, refreshes on forceRefresh, and serves offline fallback', async () => {
    const store = makeMemoryStore()
    let nowMs = 1_000_000
    let liveCalls = 0
    const common = { enabled: true, ttlSeconds: 60, dbKey: 'local::public', kind: 'tables', openStore: store.openStore, now: () => nowMs }

    const first = await cachedFetch({ ...common, fetchLive: async () => { liveCalls++; return [{ name: 'v1' }] } })
    assert.equal(first.status, 'live')
    assert.equal(liveCalls, 1)

    nowMs += 10_000
    const second = await cachedFetch({ ...common, fetchLive: async () => { liveCalls++; return [{ name: 'v2' }] } })
    assert.equal(second.status, 'cached')
    assert.deepEqual(second.data, [{ name: 'v1' }])
    assert.equal(liveCalls, 1)

    const forced = await cachedFetch({ ...common, forceRefresh: true, fetchLive: async () => { liveCalls++; return [{ name: 'v2' }] } })
    assert.equal(forced.status, 'live')
    assert.deepEqual(forced.data, [{ name: 'v2' }])
    assert.equal(liveCalls, 2)

    nowMs += 120_000
    const offline = await cachedFetch({ ...common, fetchLive: async () => { throw new Error('ECONNREFUSED') } })
    assert.equal(offline.status, 'cached — DB offline')
    assert.deepEqual(offline.data, [{ name: 'v2' }])
  })
})

// ---------------------------------------------------------------------------
// 5. Integration: index.rune.js (CLI + REPL via mocked @lib/db and @utils)
// ---------------------------------------------------------------------------

registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier === '@lib/db') return { url: 'test:lib-db', shortCircuit: true }
    if (specifier === '@utils') return { url: 'test:utils', shortCircuit: true }
    return next(specifier, context)
  },
  load: (url, context, next) => {
    if (url === 'test:lib-db') return { format: 'module', shortCircuit: true, source: 'export const db = globalThis.__testDb' }
    if (url === 'test:utils') return { format: 'module', shortCircuit: true, source: 'export const { env, vars, rune, section, sqlite, fs } = globalThis.__testUtils' }
    return next(url, context)
  },
})

const testState = {
  vars: {},
  env: {},
  connects: [],
  emitted: [],
  queries: [],
}

globalThis.__testDb = {
  async connect(address, opts = {}) {
    testState.connects.push({ address, readOnly: Boolean(opts.readOnly) })
    const client = {
      async query(sql, params) {
        testState.queries.push({ sql, params, readOnly: Boolean(opts.readOnly) })
        if (sql.includes('information_schema.tables')) return [{ table_name: 'users', est_rows: 10 }]
        if (sql.includes('SELECT id')) return [{ id: 1, email: 'a@b.c' }]
        return []
      },
      async get(sql) {
        testState.queries.push({ sql, readOnly: Boolean(opts.readOnly) })
        return { cnt: 10 }
      },
      async exec(sql) {
        testState.queries.push({ sql, exec: true, readOnly: Boolean(opts.readOnly) })
        return { changes: 2 }
      },
      async transaction(fn) {
        testState.queries.push({ sql: 'BEGIN' })
        try {
          const r = await fn(client)
          testState.queries.push({ sql: 'COMMIT' })
          return r
        } catch (err) {
          testState.queries.push({ sql: 'ROLLBACK' })
          throw err
        }
      },
      async close() {},
    }
    return client
  },
}

globalThis.__testUtils = {
  vars: { read: (k, d) => (k in testState.vars ? testState.vars[k] : d) },
  env: { read: async (k, d) => (k in testState.env ? testState.env[k] : d) },
  rune: { helpSection: cmd => ({ name: 'help', content: `help:${cmd}` }) },
  section: {
    create: (name, data) => ({ name, ...data }),
    emit: sec => testState.emitted.push(sec),
  },
  sqlite: { open: async () => { throw new Error('sqlite should not be opened when cache=false') } },
  fs: { read: async () => 'SELECT id FROM users' },
}

const runeMod = await import('../src/index.rune.js')

describe('index.rune.js integration', () => {
  function reset(extraVars = {}) {
    testState.connects.length = 0
    testState.emitted.length = 0
    testState.queries.length = 0
    testState.env = {}
    testState.vars = {
      databases: {
        local: { url: 'postgres://dev:secret@localhost:5432/shop', access: 'write' },
        prod: { url: 'postgres://ro:secret@prod.internal:5432/shop', access: 'shape' },
        mysql: { url: 'mysql://dev:secret@localhost:3306/shop', access: 'write' },
        unset: '',
      },
      default: 'local',
      cache: false,
      ...extraVars,
    }
  }

  it('lists configured DBs with masked URLs', async () => {
    reset()
    const sec = await runeMod.run({ $command: 'list' })
    assert.ok(sec.content.includes('local (default)'))
    assert.ok(sec.content.includes('postgres://localhost:5432/shop'))
    assert.ok(sec.content.includes('(not configured)'))
    assert.ok(!sec.content.includes('secret'))
  })

  it('has its table commands in a group', async () => {
    reset()
    const tables = await runeMod.run({ $command: 'table list', db: 'local' })
    assert.equal(tables.name, 'db-tables')
    assert.ok(tables.content.includes('users'))
    assert.equal((await runeMod.run({ $command: 'table' })).content, 'help:table')
    await assert.rejects(() => runeMod.run({ $command: 'table describe', db: 'local' }), /crunes run db table describe <table>/)
    await assert.rejects(() => runeMod.run({ $command: 'tables' }), /Unknown command/)
  })

  it('blocks query on access=shape DB, allows read-only query via { readOnly: true }', async () => {
    reset()
    await assert.rejects(
      () => runeMod.run({ $command: 'query', db: 'prod', statement: 'SELECT id FROM users' }),
      /has access "shape" — "query" requires "read"/
    )

    const sec = await runeMod.run({ $command: 'query', db: 'local', statement: 'SELECT id FROM users' })
    assert.equal(testState.connects[0].readOnly, true)
    assert.ok(sec.content.includes('a@b.c'))
  })

  it('refuses write SQL without --write, rolls back --dry-run, and blocks MySQL DDL dry-run', async () => {
    reset()
    await assert.rejects(
      () => runeMod.run({ $command: 'query', db: 'local', statement: 'UPDATE users SET x = 1' }),
      /Re-run with --write/
    )

    const dry = await runeMod.run({ $command: 'query', db: 'local', statement: 'UPDATE users SET x = 1', dryRun: true })
    assert.equal(testState.connects[0].readOnly, false)
    assert.ok(dry.content.includes('Would affect 2 row(s). Rolled back'))
    assert.ok(testState.queries.some(q => q.sql === 'ROLLBACK'))

    await assert.rejects(
      () => runeMod.run({ $command: 'query', db: 'mysql', statement: 'ALTER TABLE users ADD x INT', dryRun: true }),
      /MySQL implicitly commits DDL/
    )
  })

  it('runs REPL read-only by default, handles /tables, /use, completion, and teardown', async () => {
    reset()
    const prompt = await runeMod.repl({ db: 'local' })
    assert.equal(prompt, 'local[ro]> ')
    assert.equal(testState.connects[0].readOnly, true)
    assert.ok(runeMod.bannerRepl().includes('read-only'))

    const comps = await runeMod.completeInputRepl(['us'])
    assert.ok(comps.includes('users'))

    await runeMod.inputRepl({ type: 'line', text: 'DELETE FROM users' })
    assert.ok(testState.emitted.at(-1).content.includes('Session is read-only'))

    await runeMod.inputRepl({ type: 'line', text: 'SELECT id FROM users' })
    assert.ok(testState.emitted.at(-1).content.includes('a@b.c'))

    await runeMod.inputRepl({ type: 'command', args: { $command: 'tables' } })
    assert.ok(testState.emitted.at(-1).content.includes('users'))

    const done = await runeMod.inputRepl({ type: 'eof' })
    assert.equal(done.type, 'done')
  })

  it('manifest declares db library and grants zero db.read/db.connect by default', () => {
    assert.deepEqual(manifest.libraries, ['db'])
    const allow = [
      ...manifest.runes.db.run.permissions.allow,
      ...manifest.runes.db.repl.permissions.allow,
    ]
    assert.equal(allow.some(p => p.startsWith('db.')), false)
  })
})
