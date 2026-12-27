// Optional SQLite schema cache for tables/describe with TTL and offline fallback.
// Zero @utils / @lib imports so node --test can import directly (accepts openStore callback).

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS schema_cache (
    db_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    payload TEXT NOT NULL,
    refreshed_at TEXT NOT NULL,
    PRIMARY KEY (db_key, kind, name)
  );
`

/**
 * Fetch metadata through an optional SQLite cache.
 * When `enabled` is false, `openStore` is never called and `fetchLive` runs directly.
 */
export async function cachedFetch({
  enabled = true,
  ttlSeconds = 600,
  forceRefresh = false,
  dbKey,
  kind,
  name = '',
  openStore,
  fetchLive,
  now = () => Date.now(),
}) {
  if (!enabled) {
    const data = await fetchLive()
    return { data, status: 'live', timestamp: null }
  }

  const store = await openStore()
  try {
    await store.run(SCHEMA_SQL)
    const row = await store.get(
      'SELECT payload, refreshed_at FROM schema_cache WHERE db_key = ? AND kind = ? AND name = ?',
      [dbKey, kind, name]
    )

    if (row && !forceRefresh) {
      const ageSec = (now() - new Date(row.refreshed_at).getTime()) / 1000
      if (ageSec <= ttlSeconds) {
        return { data: JSON.parse(row.payload), status: 'cached', timestamp: row.refreshed_at }
      }
    }

    try {
      const data = await fetchLive()
      const ts = new Date(now()).toISOString()
      await store.exec(
        'INSERT OR REPLACE INTO schema_cache (db_key, kind, name, payload, refreshed_at) VALUES (?, ?, ?, ?, ?)',
        [dbKey, kind, name, JSON.stringify(data), ts]
      )
      return { data, status: 'live', timestamp: ts }
    } catch (err) {
      if (row) {
        return { data: JSON.parse(row.payload), status: 'cached — DB offline', timestamp: row.refreshed_at }
      }
      throw err
    }
  } finally {
    await store.close()
  }
}
