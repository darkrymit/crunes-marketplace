// Pure worker logic for crunes@worker v2 (zero @utils imports).
// A worker is a folder under any configured root: <root>/<name>/worker.mjs (+ optional worker.json).

export const DEFAULT_ROOTS = ['.workers', '~/.worker/workers']

const NAME = /^[a-zA-Z0-9_-]+$/

export function validateName(name) {
  const clean = String(name ?? '').trim()
  if (!clean) throw new Error('worker name is required')
  if (!NAME.test(clean)) {
    throw new Error(`invalid worker name "${clean}": use letters, digits, _ or -`)
  }
  return clean
}

export function parseTimeout(value) {
  if (value === undefined || value === null || value === '') return undefined
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`invalid timeout "${value}": use a positive number of seconds`)
  }
  return Math.round(n)
}

const norm = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '')

/**
 * Discovers workers across ordered roots (`earlier root wins` on name collision).
 * `byRoot` is an array of `{ root, files }` where `files` are paths returned by `fs.glob(\`${root}/**\`)`.
 */
export function discoverWorkers(byRoot) {
  const seen = new Map()
  for (const { root, files } of byRoot) {
    const base = norm(root)
    const prefix = base ? `${base}/` : ''
    const entries = new Map()
    for (const raw of files ?? []) {
      const f = norm(raw)
      const rel = prefix && f.startsWith(prefix) ? f.slice(prefix.length) : f
      const parts = rel.split('/')
      if (parts.length !== 2) continue
      const [name, fileName] = parts
      if (!NAME.test(name)) continue
      if (fileName !== 'worker.mjs' && fileName !== 'worker.json') continue
      const entry = entries.get(name) ?? { name, root: base }
      if (fileName === 'worker.mjs') entry.file = prefix ? `${prefix}${name}/worker.mjs` : `${name}/worker.mjs`
      if (fileName === 'worker.json') entry.metaFile = prefix ? `${prefix}${name}/worker.json` : `${name}/worker.json`
      entries.set(name, entry)
    }
    for (const [name, entry] of entries) {
      if (!entry.file || seen.has(name)) continue
      seen.set(name, entry)
    }
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function findWorker(workers, name) {
  const clean = validateName(name)
  const found = workers.find(w => w.name === clean)
  if (!found) {
    throw new Error(`unknown worker "${clean}" (run \`crunes -p run worker list\` to see workers)`)
  }
  return found
}

export function parseMeta(raw) {
  if (!raw) return {}
  try {
    const obj = JSON.parse(raw)
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
    return {
      ...(typeof obj.harness === 'string' && obj.harness ? { harness: obj.harness } : {}),
      ...(typeof obj.config === 'string' && obj.config ? { config: obj.config } : {}),
      ...(typeof obj.model === 'string' && obj.model ? { model: obj.model } : {}),
      ...(typeof obj.description === 'string' && obj.description ? { description: obj.description } : {}),
    }
  } catch {
    return {}
  }
}

/** Parses a worker's stdout: prefers the last valid JSON object line with `status`, falls back to plain text. */
export function parseWorkerOutput(stdout, stderr, exitCode) {
  const lines = String(stdout ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].startsWith('{')) continue
    try {
      const parsed = JSON.parse(lines[i])
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && typeof parsed.status === 'string') {
        return parsed
      }
    } catch {
      // keep scanning
    }
  }
  const text = String(stdout ?? '').trim()
  const err = String(stderr ?? '').trim()
  if (exitCode !== 0) {
    return { status: 'error', error: err || text || `exited with code ${exitCode}` }
  }
  return { status: 'idle', ...(text ? { text } : {}) }
}

export function formatWorkerResponse(name, res) {
  const parts = [`[${name}] status: ${res.status}${res.session ? ` · session: ${res.session}` : ''}`]
  if (res.text) parts.push(res.text)
  if (res.asks) {
    const opts = Array.isArray(res.asks.options) && res.asks.options.length
      ? '\n' + res.asks.options.map((o, i) => `  ${i + 1}. ${o}`).join('\n')
      : ''
    parts.push(`asking: ${res.asks.text ?? ''}${opts}`)
  }
  if (res.error) parts.push(`error: ${res.error}`)
  return parts.join('\n\n')
}

export function runnerCommand(scriptPath) {
  return `node "${scriptPath}"`
}
