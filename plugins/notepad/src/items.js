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
    status: '',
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
export function inside(raw) {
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

/** What the place and every named folder in it begin with. */
export const OWN = ['index.md', 'README.md', 'AGENTS.md']
export const extraFiles = (files, main) => files.filter(f => f !== main && f !== 'index.md').sort()

export const STATUSES = { open: ['open', 'active', 'waiting'], closed: ['done', 'dropped'] }

/** Whether a text leads to a file, by its own name or by that of a folder it lies in. */
export const leadsTo = (text, file) => namedFiles(text).some(raw => { const path = inside(raw); return path && (file === path || file.startsWith(`${path}/`)) })

/** What of one item nobody is led to, or what is missing in it. `s.list` is the text of its own index.md. */
export function itemFaults(s) {
  return [
    ...['title', 'description', 'status'].filter(k => !s[k]).map(k => `no ${k}`),
    ...(s.body ? [] : ['no text']),
    ...(s.files.includes('index.md') ? s.files.filter(f => f !== 'index.md' && !leadsTo(s.list, f)).sort().map(f => `${f} has no line in its index.md`) : ['no index.md']),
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
  const all = [s.id, s.title, s.description, s.status, s.tags.join(' '), s.body, ...texts].join('\n').toLowerCase()
  return words.every(w => all.includes(w.toLowerCase()))
}

/** The items meant by a folder name or a part of it. */
export function pick(items, ref) {
  const want = String(ref ?? '').trim().replace(/\\/g, '/').replace(/\/(?:[A-Z]+\.md)?$/, '').split('/').pop().toLowerCase()
  if (!want) return []
  const exact = items.filter(s => s.id.toLowerCase() === want)
  return exact.length ? exact : items.filter(s => s.id.toLowerCase().includes(want))
}

/** Where the status of an item does not fit the folder it lies in, or the heading its line stands under. */
export function statusFaults({ status }, archived, heading) {
  const all = [...STATUSES.open, ...STATUSES.closed]
  if (!status) return []
  if (!all.includes(status)) return [`status is "${status}", not one of ${all.join(', ')}`]
  if (STATUSES.open.includes(status) === archived) return [archived ? `is ${status}, but lies in the archive` : `is ${status}, but does not lie in the archive`]
  return heading !== undefined && !archived && heading.toLowerCase() !== status ? [`is ${status}, but its line stands under "${heading || 'no heading'}"`] : []
}

/** `2026-12-28-1912-late-parcels`: the time here, and the first words of the title. */
export function folderName(now, title, fallback) {
  const two = n => String(n).padStart(2, '0')
  const words = title.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replaceAll('ß', 'ss').split(/[^a-z0-9]+/).filter(Boolean)
  let short = ''
  for (const w of words.slice(0, 6)) { if (short && short.length + w.length >= 40) break; short += (short ? '-' : '') + w.slice(0, 40) }
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}-${short || fallback}`
}

/** `[<new path>=]<file>[: <description>]`, or `<folder>/=: <description>` without a file. A colon with a space after it cannot stand in a Windows path. */
export function fileSpec(text) {
  const raw = String(text).trim().replace(/\\/g, '/')
  const colon = raw.search(/:\s/)
  const path = colon < 0 ? raw : raw.slice(0, colon)
  const at = path.indexOf('=')
  return { to: path.slice(0, Math.max(0, at)).trim(), from: path.slice(at + 1).trim(), description: colon < 0 ? '' : oneLine(String(text).trim().slice(colon + 1)) }
}

/** The line of a file or folder in the index of its item. */
export const fileLine = (path, isFolder, description) => {
  const link = path.replace(/[%#\s()<>]/g, c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
  return `* [${path.split('/').slice(1).join('/')}](${link}${isFolder ? '/' : ''})${description ? ` - ${description}` : ''}`
}

/** A value as YAML reads it back unchanged. */
const yaml = v => (/^[\p{L}\p{N}(][^\n]*$/u.test(v) && !/: |:$| #|^(?:true|false|null|yes|no|on|off|~)$|^[\d.+-]+$/i.test(v) ? v : JSON.stringify(v))

/** The front matter of a new item, up to where its text begins. */
export const header = s => `---\ntitle: ${yaml(s.title)}\ndescription: ${yaml(s.description)}\nstatus: ${s.status}\n${s.tags.length ? `tags: [${s.tags.map(yaml).join(', ')}]\n` : ''}---\n`

/** The text of an item with another status in its front matter, and nothing else changed. */
export function withStatus(raw, status) {
  const m = String(raw).match(/^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/)
  if (!m) return `---\nstatus: ${status}\n---\n${raw}`
  const head = /^status:.*$/m.test(m[2]) ? m[2].replace(/^status:[^\r\n]*/m, `status: ${status}`) : `${m[2]}\nstatus: ${status}`
  return m[1] + head + m[3] + raw.slice(m[0].length)
}

const isLine = l => /^\s*[*-]\s+\[/.test(l)

/** An index with one more line: under a heading, which is made when it is not there, or in its first list. */
export function addLine(index, line, heading, onTop) {
  const lines = index.replace(/\r\n/g, '\n').trimEnd().split('\n')
  let start = 0
  let end = lines.length
  if (heading) {
    const at = lines.findIndex(l => new RegExp(`^#{2,}\\s+${heading}\\s*$`, 'i').test(l))
    if (at < 0) return `${lines.join('\n')}\n\n## ${heading}\n${line}\n`
    start = at + 1
    const next = lines.findIndex((l, i) => i > at && /^#/.test(l))
    if (next >= 0) end = next
  }
  const listed = lines.map((l, i) => (i >= start && i < end && isLine(l) ? i : -1)).filter(i => i >= 0)
  if (listed.length) lines.splice(onTop ? listed[0] : listed.at(-1) + 1, 0, line)
  else if (heading) lines.splice(start, 0, line)
  else lines.push('', line)
  return `${lines.join('\n')}\n`
}

/** An index without the line of one item. */
export const removeLine = (index, id, main) => index.split('\n').filter(l => !(isLine(l) && l.includes(`](${id}/${main})`))).join('\n')
