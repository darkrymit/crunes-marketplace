// SQL statement splitting, read-only / transaction-control checks, and table formatting.
// Zero @utils / @lib imports so node --test can import directly.

const READ_ONLY_START = /^(select|with|explain|show|describe|desc|table|values)\b/i
const TRANSACTION_CONTROL = /^(begin|commit|rollback|end|abort|start\s+transaction|savepoint|release)\b/i
const MYSQL_IMPLICIT_COMMIT = /^(create|alter|drop|truncate|rename|lock|unlock)\b/i

export function stripLeadingComments(statement) {
  return String(statement ?? '')
    .replace(/^\s*(--[^\n]*(\n|$)|#[^\n]*(\n|$)|\/\*[\s\S]*?\*\/|\s)+/, '')
    .trim()
}

/**
 * Split a SQL script on statement-ending semicolons while ignoring semicolons inside
 * quotes ('...', "...", `...`), Postgres dollar-quoted bodies ($tag$...$tag$), and comments.
 */
export function splitStatements(sql) {
  const text = String(sql ?? '')
  const statements = []
  let start = 0
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const next = text[i + 1]
    if ((ch === '-' && next === '-') || ch === '#') {
      const end = text.indexOf('\n', i)
      i = end < 0 ? text.length : end + 1
    } else if (ch === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
    } else if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1
      while (j < text.length) {
        if (text[j] === '\\' && ch === "'" && j + 1 < text.length) {
          j += 2
          continue
        }
        if (text[j] === ch) {
          if (text[j + 1] === ch) {
            j += 2
            continue
          }
          break
        }
        j++
      }
      i = j + 1
    } else if (ch === '$' && /^\$[A-Za-z_]*\$/.test(text.slice(i))) {
      const tag = text.slice(i).match(/^\$[A-Za-z_]*\$/)[0]
      const end = text.indexOf(tag, i + tag.length)
      i = end < 0 ? text.length : end + tag.length
    } else if (ch === ';') {
      statements.push(text.slice(start, i))
      start = ++i
    } else {
      i++
    }
  }
  statements.push(text.slice(start))
  return statements.map(s => s.trim()).filter(s => stripLeadingComments(s) !== '')
}

/**
 * True when a single SQL statement is read-only.
 * Rejects write CTEs (`WITH x AS (...) DELETE ...`) and `EXPLAIN ANALYZE` (which executes!).
 */
export function isReadStatement(statement) {
  const body = stripLeadingComments(statement)
  if (!READ_ONLY_START.test(body)) return false
  if (/^with\b/i.test(body) && /\b(insert|update|delete|merge)\b/i.test(body)) return false
  if (/^explain\b/i.test(body) && /\banalyze\b/i.test(body)) return false
  return true
}

/** True when a script has at least one statement and every statement is read-only. */
export function isReadOnly(sql) {
  const statements = splitStatements(sql)
  return statements.length > 0 && statements.every(isReadStatement)
}

export function hasTransactionControl(sql) {
  return splitStatements(sql).some(s => TRANSACTION_CONTROL.test(stripLeadingComments(s)))
}

/** MySQL implicitly commits the active transaction before DDL statements. */
export function hasMySqlImplicitCommit(sql) {
  return splitStatements(sql).some(s => MYSQL_IMPLICIT_COMMIT.test(stripLeadingComments(s)))
}

export function formatCell(value, { markdown = true } = {}) {
  if (value === null || value === undefined) return '—'
  if (value instanceof Date) return value.toISOString()
  if (value instanceof Uint8Array) return `<${value.byteLength} bytes>`
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  const flat = text.replace(/\r?\n/g, '\\n')
  return markdown ? flat.replace(/\|/g, '\\|') : flat
}

export function formatTable(headers, rows, pretty = false) {
  if (!pretty) {
    const header = `| ${headers.map(h => formatCell(h, { markdown: true })).join(' | ')} |`
    const sep = `| ${headers.map(() => '---').join(' | ')} |`
    const body = rows.map(r => `| ${r.map(v => formatCell(v, { markdown: true })).join(' | ')} |`)
    return [header, sep, ...body].join('\n')
  }

  const formattedRows = rows.map(r => r.map(v => formatCell(v, { markdown: false })))
  const formattedHeaders = headers.map(h => formatCell(h, { markdown: false }))
  const allRows = [formattedHeaders, ...formattedRows]
  const widths = formattedHeaders.map((_, ci) => Math.max(...allRows.map(r => (r[ci] ?? '').length)))
  const pad = (s, w) => (s ?? '—').padEnd(w)
  const line = widths.map(w => '-'.repeat(w)).join('-+-')
  const fmt = row => widths.map((w, i) => pad(row[i], w)).join(' | ')
  return [fmt(formattedHeaders), line, ...formattedRows.map(fmt)].join('\n')
}
