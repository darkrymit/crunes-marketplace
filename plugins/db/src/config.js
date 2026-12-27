// Named database configuration, URL masking, and per-database access gates.
// Zero @utils / @lib imports so node --test can import directly.

export const ACCESS_LEVELS = ['shape', 'read', 'write']
const ACCESS_RANK = { shape: 0, read: 1, write: 2 }

const ENGINES = {
  postgres: { engine: 'postgres', defaultPort: 5432 },
  postgresql: { engine: 'postgres', defaultPort: 5432 },
  mysql: { engine: 'mysql', defaultPort: 3306 },
  mysql2: { engine: 'mysql', defaultPort: 3306 },
}

/** Inject optional split user/password into a DB URL without hand-parsing auth. */
function applyCredentials(rawUrl, user, password) {
  if (!rawUrl || (!user && !password)) return rawUrl
  const parsed = new URL(rawUrl)
  if (user) parsed.username = String(user)
  if (password) parsed.password = String(password)
  return parsed.toString()
}

/** Parse one entry from vars.databases (string URL or { url, user, password, access, schema }). */
export function parseDatabaseEntry(name, raw) {
  if (raw === null || raw === undefined) {
    throw new TypeError(`Database "${name}" must be a URL string or an object with { url }`)
  }
  const isObj = typeof raw === 'object' && !Array.isArray(raw)
  if (typeof raw !== 'string' && !isObj) {
    throw new TypeError(`Database "${name}" must be a URL string or an object with { url }`)
  }

  const access = isObj && raw.access !== undefined ? String(raw.access) : 'read'
  if (!Object.hasOwn(ACCESS_RANK, access)) {
    throw new TypeError(`Database "${name}": invalid access "${access}" (expected: ${ACCESS_LEVELS.join(', ')})`)
  }

  const rawUrl = String(isObj ? (raw.url ?? '') : raw).trim()
  const schema = isObj && raw.schema ? String(raw.schema).trim() : null

  if (!rawUrl) {
    return {
      name,
      url: '',
      engine: null,
      protocol: null,
      database: null,
      schema,
      access,
      display: '(not configured)',
      permissionPlace: null,
      configured: false,
    }
  }

  const url = isObj ? applyCredentials(rawUrl, raw.user, raw.password) : rawUrl
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new TypeError(`Database "${name}": invalid URL`)
  }

  const protocol = parsed.protocol.slice(0, -1)
  if (!Object.hasOwn(ENGINES, protocol)) {
    throw new TypeError(`Database "${name}": unsupported protocol "${protocol}" (expected postgres, postgresql, mysql, or mysql2)`)
  }

  const { engine, defaultPort } = ENGINES[protocol]
  const port = parsed.port || String(defaultPort)
  const database = parsed.pathname.slice(1) || 'default'
  const host = parsed.hostname || 'localhost'

  return {
    name,
    url,
    engine,
    protocol,
    database,
    schema,
    access,
    display: `${engine}://${host}:${port}/${database}`,
    permissionPlace: `${protocol}:${host}:${port}/${database}`,
    configured: true,
  }
}

/** Parse all configured databases from vars.databases. */
export function listDatabases(rawMap) {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return []
  return Object.entries(rawMap).map(([name, raw]) => parseDatabaseEntry(name, raw))
}

/** Resolve which named database to target: --db > CRUNES_DB > vars.default > sole configured DB. */
export function resolveDatabase(rawMap, { requested, envName, defaultName } = {}) {
  const entries = listDatabases(rawMap)
  if (entries.length === 0) {
    throw new Error(
      'No databases configured. Add entries under runes["crunes@db:db"].vars.databases in .crunes/config.json ' +
      '(e.g. { "local": "postgres://user:pass@localhost:5432/mydb" }).'
    )
  }

  const byName = new Map(entries.map(e => [e.name, e]))
  const chosen = (requested || envName || defaultName || (entries.length === 1 ? entries[0].name : '')).trim()

  if (!chosen) {
    throw new Error(
      `Multiple databases configured (${entries.map(e => e.name).join(', ')}). ` +
      'Pass --db <name>, set CRUNES_DB, or set vars.default in .crunes/config.json.'
    )
  }

  const entry = byName.get(chosen)
  if (!entry) {
    throw new Error(`Unknown database "${chosen}". Configured: ${entries.map(e => e.name).join(', ')}`)
  }
  return entry
}

/** Fail clearly when a configured DB has an empty URL (e.g. unset ${env:PROD_DB_URL:-}). */
export function assertConfigured(entry) {
  if (!entry.configured) {
    throw new Error(
      `Database "${entry.name}" has an empty URL. Check its environment variable or vars.databases.${entry.name} in .crunes/config.json.`
    )
  }
}

/** Enforce per-DB access tier: shape < read < write. */
export function assertAccess(entry, required, what) {
  if (ACCESS_RANK[entry.access] >= ACCESS_RANK[required]) return
  throw new Error(
    `Database "${entry.name}" has access "${entry.access}" — ${what} requires "${required}". ` +
    `To allow it, set vars.databases.${entry.name}.access to "${required}" in .crunes/config.json ` +
    `(or .crunes/project.local.json for this machine only).`
  )
}
