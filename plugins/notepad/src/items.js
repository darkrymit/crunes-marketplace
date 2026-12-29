const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim()

function unquoted(value) {
  const v = value.trim()
  if (/^".*"$/.test(v)) { try { return JSON.parse(v) } catch { return v.slice(1, -1) } }
  return /^'.*'$/.test(v) ? v.slice(1, -1).replace(/''/g, "'") : v
}

/**
 * Front matter as people write it by hand: plain values, folded text, one-line and dashed lists. No YAML parser,
 * because that one refuses the whole block over a title like `Time: 9:30`.
 */
export function frontMatter(text) {
  const whole = String(text ?? '').replace(/^\uFEFF/, '')
  const m = whole.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/)
  if (!m) return { data: {}, body: whole }
  const data = {}
  let key = null
  let folded = false
  for (const line of m[1].split(/\r?\n/)) {
    if (folded && /^\s+\S/.test(line)) { data[key] = `${data[key]} ${line.trim()}`.trim(); continue }
    const item = line.match(/^\s*-\s+(.*)$/)
    if (item && key) { data[key] = [...(Array.isArray(data[key]) ? data[key] : []), unquoted(item[1])]; continue }
    const pair = line.match(/^([\w-]+):\s*(.*)$/)
    if (!pair) continue
    key = pair[1]
    folded = /^[>|][+-]?$/.test(pair[2].trim())
    const list = pair[2].match(/^\[(.*)\]\s*$/)
    data[key] = folded ? '' : list ? list[1].split(',').map(unquoted).filter(Boolean) : unquoted(pair[2])
  }
  return { data, body: m[2] }
}

export const cleanTag = tag => String(tag ?? '').trim().replace(/^#/, '').toLowerCase()

/** One item: its front matter as text fields, its tags and its body. */
export function parseItem(text) {
  const { data, body } = frontMatter(text)
  const tags = Array.isArray(data.tags) ? data.tags : String(data.tags ?? '').split(',')
  const fields = Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'tags').map(([k, v]) => [k, oneLine(v)]))
  return {
    title: '',
    description: '',
    author: '',
    ...fields,
    tags: tags.map(cleanTag).filter(Boolean),
    body: body.trim(),
  }
}

/** The name a folder's index.md gives it with `<key>: <name>`, or null when it is no such folder. */
export const nameIn = (text, key) => oneLine(frontMatter(text).data[key]) || null
export const itemLine = (s, main) => `* [${s.title || s.id}](${s.id}/${main})${s.description ? ` - ${s.description}` : ''}`
export const newestFirst = (a, b) => b.id.localeCompare(a.id)

const withoutBlocks = text => String(text).replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '')

/** Where a path leads, seen from a folder: a path inside it, or null when it leads out. */
function inside(raw) {
  const p = raw.replace(/\\/g, '/')
  if (/^(?:\/|~|[a-z]:|file:)/i.test(p)) return null
  const parts = []
  for (const part of p.split('/')) {
    if (part === '..') { if (!parts.length) return null; parts.pop() } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}

const linkTargets = text => [...text.replace(/`[^`\n]*`/g, '').matchAll(/\]\(\s*(?:<([^>\n]*)>|([^)\s]+))[^)\n]*\)/g)]
  .map(m => m[1] ?? m[2])
  .filter(p => !/^(?!file:)[a-z][a-z0-9+.-]+:/i.test(p)) // web addresses; a single letter before the colon is a drive
  .map(p => { const path = p.split('#')[0]; try { return decodeURIComponent(path) } catch { return path } })
  .filter(Boolean)

/**
 * The files a text names: every link that is no web address, every `references/…` or `assets/…`, and code spans that
 * plainly lead out (`../`, `~/`, `C:/`). Any other path in the text is taken as talk about something, not as a pointer.
 */
export function namedFiles(text) {
  const t = withoutBlocks(text)
  const spans = [...t.matchAll(/`([^`\n]+)`/g)].map(m => m[1].trim()).filter(s => /^(?:\.\/)?(?:references|assets)\/|^(?:\.\.|~)\/|^[a-z]:[\\/]/i.test(s))
  const plain = [...t.replace(/`[^`\n]*`/g, ' ').replace(/\]\([^)\n]*\)/g, ' ').matchAll(/(?<![\w./-])(?:references|assets)\/[^\s)\]"'<>]+/g)].map(m => m[0].replace(/[.,;:!?]+$/, ''))
  return [...new Set([...linkTargets(t), ...spans, ...plain])].filter(p => !p.includes('*'))
}

const there = (path, files) => files.some(f => f === path || f.startsWith(`${path}/`))

/** What one text of an item names and its folder does not hold. */
export function brokenNames(text, files) {
  return namedFiles(text).flatMap(raw => {
    const path = inside(raw)
    if (path === null) return [`${raw}, which lies outside its folder`]
    return !path || raw.endsWith('/') || there(path, files) ? [] : [`${raw}, which is not there`]
  })
}

/** Lines of an index whose folder or file is gone. An index may link to places outside; that is not looked at. */
export function brokenLines(index, files) {
  return [...new Set(linkTargets(withoutBlocks(index)))].filter(raw => { const path = inside(raw); return path && !there(path, files) })
}

export const OWN = ['index.md', 'README.md', 'AGENTS.md']
export const extraFiles = (files, main) => files.filter(f => f !== main && !OWN.includes(f)).sort()

/** Whether a text leads to a file, by its own name or by that of a folder it lies in. */
const leadsTo = (text, file) => namedFiles(text).some(raw => { const path = inside(raw); return path && (file === path || file.startsWith(`${path}/`)) })

/** What of one item nobody is led to, or what is missing in it. `s.list` is the text of its own index.md. */
export function itemFaults(s, main) {
  const extra = extraFiles(s.files, main)
  const lists = /\bindex\.md\b/.test(s.body)
  return [
    ...['title', 'description'].filter(k => !s[k]).map(k => `no ${k}`),
    ...(s.body ? [] : ['no text']),
    ...['README.md', 'AGENTS.md'].filter(f => !s.files.includes(f)).map(f => `no ${f}`),
    ...(extra.length && !s.list ? ['has files and no index.md'] : extra.filter(f => !leadsTo(s.list, f)).map(f => `${f} has no line in its index.md`)),
    ...extra.filter(f => !lists && !leadsTo(s.body, f)).map(f => `${main} names neither ${f} nor index.md`),
  ]
}

/** The lines of an index that lead to an item, by the item's folder: the line, its place and the heading above it. */
export function listedItems(index, main) {
  const listed = new Map()
  let heading = ''
  for (const line of withoutBlocks(index).split(/\r?\n/)) {
    const h = line.match(/^#{2,}\s+(.*?)\s*$/)
    if (h) { heading = h[1]; continue }
    const m = line.match(/^\s*[*-]\s+(\[.*\]\(([^)/]+)\/([^)/]+)\).*)$/)
    if (m && m[3] === main) listed.set(m[2], { line: `* ${m[1].trim()}`, place: listed.size, heading })
  }
  return listed
}

/** Where an index differs from the items beside it: each with the line to paste. */
export function listFaults(index, items, main) {
  const listed = listedItems(index, main)
  return items.flatMap(s => {
    const line = itemLine(s, main)
    if (!listed.has(s.id)) return [`${s.id}: no line in the index.md beside it. Add:\n  ${line}`]
    return listed.get(s.id).line === line ? [] : [`${s.id}: its line in the index.md beside it no longer says the same. Now:\n  ${line}`]
  })
}

export function matches(s, words, texts = []) {
  const all = [s.id, s.title, s.description, s.author, s.tags.join(' '), s.question, s.waiting_for, s.result, s.body, ...texts].join('\n').toLowerCase()
  return words.every(w => all.includes(w.toLowerCase()))
}

/** The items meant by a folder name or a part of it. */
export function pick(items, ref) {
  const want = String(ref ?? '').trim().replace(/\\/g, '/').replace(/\/(?:[A-Z]+\.md)?$/, '').split('/').pop().toLowerCase()
  if (!want) return []
  const exact = items.filter(s => s.id.toLowerCase() === want)
  return exact.length ? exact : items.filter(s => s.id.toLowerCase().includes(want))
}
