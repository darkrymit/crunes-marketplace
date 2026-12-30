import { vars, fs, yaml, md, section, rune } from '@utils'
import { fill } from './template.js'
import { writing } from './write.js'

/* ---------- frontmatter ---------- */

const FM = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/* Returns { data, body, malformed }.
 *   data null + malformed false -> no frontmatter (a directory index)
 *   data null + malformed true  -> a block that would not parse
 * OKF forbids rejecting a document for either, so both stay listable. */
function splitFrontmatter(text) {
  const m = text.match(FM)
  if (!m) return { data: null, body: text, malformed: false }
  const body = text.slice(m[0].length)
  try {
    const data = yaml.parse(m[1])
    if (!data || typeof data !== 'object') {
      return { data: null, body, malformed: true }
    }
    return { data, body, malformed: false }
  } catch {
    return { data: null, body, malformed: true }
  }
}

/* `* [Title](target) - description`, as an index lists what lies beside it. */
const BULLET = /^\s*[*-]\s+\[(.*)\]\(([^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\)(?:\s+[-–—]\s+(.*?))?\s*$/

/* The bundle's own H1 and the prose before its first ## heading or list. Taken from the
 * bundle rather than from configuration so it cannot drift from what the bundle
 * actually says. */
function headline(body) {
  let title = null
  const intro = []
  for (const line of body.split(/\r?\n/)) {
    if (title === null) {
      if (line.startsWith('# ')) title = line.slice(2).trim()
      continue
    }
    if (line.startsWith('## ') || BULLET.test(line)) break
    intro.push(line)
  }
  return { title, intro: intro.join('\n').trim() }
}

/* ---------- discovery ---------- */

/* A bundle-root index declares itself in a few lines, so discovery reads only the
 * head. Documents are read whole: OKF 0.2 provenance and trust fields (sources,
 * verified) can push a document's frontmatter past any fixed line count. */
const HEAD_LINES = 20

/* OKF 0.2 §5.3: the trust tier is derived from `verified`, never stored. A single
 * check may be written as one mapping rather than a list. */
function trustTier(verified) {
  if (verified === undefined || verified === null) return 'unverified'
  const checks = Array.isArray(verified) ? verified : [verified]
  return checks.some(c => c && typeof c.by === 'string' && c.by.startsWith('human:'))
    ? 'human-reviewed'
    : 'machine-confirmed'
}

function dirOf(path) {
  const i = path.lastIndexOf('/')
  return i === -1 ? '' : path.slice(0, i)
}

/* Documents and indexes are selected from the root's single glob result rather
 * than globbed again per bundle. crunes matches a grant against the literal
 * pattern string, so a pattern built from a discovered directory name would need
 * a grant nobody can write in advance. One pattern per root, one grant per root. */
async function collectDocs(paths, dir, id) {
  const docs = []
  for (const p of paths) {
    if (!p.startsWith(dir + '/')) continue
    if (p.endsWith('/index.md')) continue
    /* OKF reserves log.md at every level for change history; it is never a document. */
    if (p.endsWith('/log.md')) continue
    const text = await fs.read(p, { throw: false })
    if (text === null) continue
    const { data, malformed } = splitFrontmatter(text)
    const abs = p.slice(dir.length)
    docs.push({
      ref: `${id}${abs}`,
      abs,
      path: p,
      type: data && data.type ? String(data.type) : null,
      title: data && data.title ? String(data.title) : null,
      description: data && data.description ? String(data.description) : null,
      tags: data && Array.isArray(data.tags) ? data.tags : [],
      resource: data && data.resource ? String(data.resource) : null,
      status: data && data.status ? String(data.status) : null,
      trust: trustTier(data ? data.verified : undefined),
      malformed,
    })
  }
  return docs
}

/* Every index.md in the bundle, keyed by the directory it indexes. dirAbs is ''
 * for the bundle root. These are the addresses read accepts as directories. */
function collectIndexes(paths, dir, id) {
  const indexes = []
  for (const p of paths) {
    if (!p.startsWith(dir + '/')) continue
    if (!p.endsWith('/index.md')) continue
    const abs = p.slice(dir.length)
    const dirAbs = dirOf(abs)
    indexes.push({ abs, path: p, dirAbs, ref: dirAbs === '' ? id : `${id}${dirAbs}` })
  }
  return indexes
}

/* A bundle root is an index.md whose frontmatter names it with `knowledge_base: <id>`.
 * Nothing in configuration names a bundle. */
async function discover() {
  const roots = vars.read('roots', ['.'])
  const seen = new Set()
  const bundles = []
  const problems = []
  for (const root of roots) {
    const pattern = root === '.' ? '**/*.md' : `${root}/**/*.md`
    let paths = []
    try {
      /* A dependency may ship its own bundles and hundreds of Markdown files; neither is this
       * project's knowledge, unless a root names that folder itself. */
      const vendored = root.split(/[/\\]/).includes('node_modules')
      paths = await fs.glob(pattern, vendored ? {} : { ignore: ['**/node_modules/**'] })
    } catch (e) {
      /* Almost always a missing grant. Reported rather than swallowed: a root
       * that silently finds nothing is indistinguishable from a root with no
       * bundles in it, and the fix for the first is one config line. */
      problems.push(`${pattern} — ${e && e.message ? e.message : String(e)}`)
      continue
    }
    paths = paths.sort()
    for (const p of paths) {
      if (!p.endsWith('/index.md')) continue
      const dir = dirOf(p)
      if (seen.has(dir)) continue
      const text = await fs.read(p, { to: HEAD_LINES, throw: false })
      if (text === null) continue
      const { data } = splitFrontmatter(text)
      if (!data || !data.knowledge_base) continue
      seen.add(dir)
      const id = String(data.knowledge_base)
      const full = await fs.read(p, { throw: false })
      const { body } = splitFrontmatter(full === null ? '' : full)
      const { title, intro } = headline(body)
      bundles.push({
        id,
        dir,
        title,
        intro,
        docs: await collectDocs(paths, dir, id),
        indexes: collectIndexes(paths, dir, id),
      })
    }
  }
  return { bundles, problems }
}

function problemBlock(problems) {
  if (!problems.length) return ''
  return '\n\n! could not search:\n' + problems.map(p => `  ${p}`).join('\n')
}

/* ---------- list ---------- */

/* The tree lists every directory carrying an index.md, as the ref read accepts.
 * Indentation shows nesting; the count is the documents directly inside. These
 * are exactly the addresses that expand into a listing. */
function renderTree(bundle) {
  const rows = []
  const sorted = bundle.indexes.slice()
    .sort((a, b) => a.dirAbs.localeCompare(b.dirAbs))
  for (const ix of sorted) {
    const depth = ix.dirAbs === '' ? 0 : ix.dirAbs.split('/').length - 1
    const count = bundle.docs.filter(d => dirOf(d.abs) === ix.dirAbs).length
    const indent = '  ' + '  '.repeat(depth)
    rows.push(`${indent}${ix.ref}${count ? `   ${count}` : ''}`)
  }
  return rows.join('\n')
}

/* No type inventory. The tree already carries the counts, and OKF does not say
 * types map to directories — that is a local convention. Counting by type beside
 * a directory tree would imply the two are the same thing. A document's type is
 * reported where it is load-bearing: the meta line of a full read. */
function renderBundle(bundle, opts) {
  const rows = [`${bundle.id}  ·  ${bundle.dir}`]
  if (!opts.brief) {
    if (bundle.title) rows.push(bundle.title)
    if (bundle.intro) rows.push(bundle.intro.split('\n').map(l => `  ${l}`).join('\n'))
  }
  rows.push('')
  rows.push(renderTree(bundle))
  return rows.join('\n')
}

/* ---------- links and rendering ---------- */

/* What a link into another bundle begins with. */
const SCHEME = 'knowledge-base:'

/* Markdown links that address a document: bundle-absolute (/specs/x or /specs/x.md),
 * cross-bundle (knowledge-base:id/specs/x or knowledge-base:id/specs/x.md), or relative (../specs/x.md,
 * which OKF §6.1 allows). A relative link is returned bundle-absolute, resolved
 * against fromAbs, the linking file's bundle-absolute path. Anything else — a URL,
 * an anchor-only link — is not a document reference and is ignored. */
function linksIn(body, fromAbs) {
  const cleanBody = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`\n]*`/g, '')
  const out = []
  const re = /\]\(([^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\)/g
  let m
  while ((m = re.exec(cleanBody)) !== null) {
    const raw = m[1].split('#')[0]
    if (!raw) continue
    let target
    if (raw.startsWith(SCHEME) || raw.startsWith('/')) target = raw
    else if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue
    else {
      const parts = dirOf(fromAbs || '/').split('/').filter(Boolean)
      for (const seg of raw.split('/')) {
        if (seg === '..') parts.pop()
        else if (seg && seg !== '.') parts.push(seg)
      }
      target = '/' + parts.join('/')
    }
    target = target.replace(/\/+$/, '')
    if (!target) continue
    if (!out.includes(target)) out.push(target)
  }
  return out
}

/* Frontmatter is emitted as one compact line rather than echoed as YAML. Type,
 * tags and resource are the signal — resource especially, since it names the
 * source file the document is about, which is often why the agent is reading. */
function metaLine(doc) {
  const bits = [doc.type || '(untyped)']
  if (doc.status && doc.status !== 'stable') bits.push(doc.status)
  bits.push(doc.trust)
  if (doc.tags.length) bits.push(doc.tags.join(', '))
  if (doc.resource) bits.push(doc.resource)
  return bits.join(' · ')
}

async function renderFull(doc, bundle) {
  const { text, body, warning } = await readBody(doc, bundle)
  if (text === null) return `${doc.ref}\n  ! file could not be read`
  return `${metaLine(doc)}${warning ? `\n! ${warning}\n` : ''}\n\n${body.trim()}`
}

/* The values a bundle's templates are filled in with stand in one file at its root. */
const VALUES = 'values.json'

/* A document as a reader gets it. One marked knowledge_base_template: mustache is filled in from the bundle's
 * values. When that fails it is shown as it is written, with the reason above it: a gap would look
 * like a fact. */
async function readBody(doc, bundle) {
  const text = await fs.read(doc.path, { throw: false })
  if (text === null) return { text, body: '' }
  const { data, body, malformed } = splitFrontmatter(text)
  if (malformed) return { text, body, warning: 'frontmatter did not parse' }
  if (!data || data.knowledge_base_template === undefined) return { text, body }
  if (data.knowledge_base_template !== 'mustache') return { text, body, warning: `unknown knowledge_base_template "${data.knowledge_base_template}", shown as written. Known: mustache` }
  const path = `${bundle.dir}/${VALUES}`
  try {
    const values = await fs.read(path, { throw: false })
    if (values === null) throw new Error(`there is no ${path} with its values`)
    return { text, body: fill(body, JSON.parse(values)) }
  } catch (e) {
    return { text, body, warning: `not filled in, shown as written: ${e.message}` }
  }
}

/* Title, description and the document's ## headings: enough to decide whether a
 * full read is worth it, at roughly fifteen lines rather than two hundred. */
async function renderBrief(doc, bundle) {
  const { text, body } = await readBody(doc, bundle)
  const headings = []
  if (text !== null) {
    for (const line of body.split(/\r?\n/)) {
      if (line.startsWith('## ')) headings.push(line.slice(3).trim())
    }
  }
  const rows = [`--- ${doc.ref} · brief`]
  if (doc.title) rows.push(doc.title)
  if (doc.description) rows.push(doc.description)
  if (headings.length) rows.push('  ' + headings.map(h => `## ${h}`).join('  '))
  return rows.join('\n')
}

/* ---------- refs ---------- */

/* Accepted forms, in the order tried:
 *   knowledge-base:<id>/<abs>   what documents contain (with or without .md)
 *   <id>/<abs>      what list prints — canonical (with or without .md)
 *   <id>            the bundle root
 *   /<abs>          bundle-absolute; ambiguous unless one bundle has it
 *   <path>          a plain filesystem path, e.g. from grep
 * Each may name a document or a directory carrying an index.md. */
/* Normalises what a search tool hands back so its output can be pasted straight
 * in: ripgrep prints Windows separators and a :line suffix, and neither is part
 * of the address. There is deliberately no grep command here — the rune has no
 * shell grant, and the only thing plain grep lacks is knowing where the bundles
 * are, which list already prints. */
function normaliseRef(ref) {
  return ref.replace(/\\/g, '/').replace(/^\.\//, '').replace(/:\d+(:.*)?$/, '')
}

function resolveRef(ref, bundles, baseFilter, folderFirst = false) {
  const cleaned = normaliseRef(ref)
  const bare = (cleaned.startsWith(SCHEME) ? cleaned.slice(SCHEME.length) : cleaned).replace(/\/+$/, '')
  const pool = baseFilter ? bundles.filter(b => b.id === baseFilter) : bundles

  if (baseFilter && pool.length === 0) {
    return { error: `No bundle with id ${baseFilter}. Known: ${bundles.map(b => b.id).join(', ')}` }
  }

  const inBundle = (b, abs) => {
    const folder = b.indexes.find(i => i.dirAbs === abs || i.abs === abs)
    if (folder && folderFirst) return { index: folder, bundle: b }

    const absWithMd = abs.endsWith('.md') ? abs : `${abs}.md`
    const docWithMd = b.docs.find(d => d.abs === absWithMd)
    if (docWithMd) return { doc: docWithMd, bundle: b }

    const docDirect = b.docs.find(d => d.abs === abs)
    if (docDirect) return { doc: docDirect, bundle: b }

    return folder ? { index: folder, bundle: b } : null
  }

  if (!bare.startsWith('/')) {
    const slash = bare.indexOf('/')
    const id = slash === -1 ? bare : bare.slice(0, slash)
    const bundle = pool.find(b => b.id === id)
    if (bundle) {
      const abs = slash === -1 ? '' : bare.slice(slash)
      const hit = inBundle(bundle, abs)
      if (hit) return hit
      return { error: `${ref} — bundle ${id} has no ${abs || '/'}. Try: knowledge-base folder read ${id}`, fatal: true }
    }
    for (const b of pool) {
      const bareWithMd = bare.endsWith('.md') ? bare : `${bare}.md`
      const doc = b.docs.find(d => d.path === bareWithMd || d.path === bare)
      if (doc) return { doc, bundle: b }
      const ix = b.indexes.find(i => i.path === bare || dirOf(i.path) === bare)
      if (ix) return { index: ix, bundle: b }
    }
    return { error: `${ref} — not found. Known bundles: ${bundles.map(b => b.id).join(', ')}`, fatal: false }
  }

  const hits = []
  for (const b of pool) {
    const hit = inBundle(b, bare)
    if (hit) hits.push(hit)
  }
  if (hits.length === 1) return hits[0]
  if (hits.length === 0) {
    const isExplicitMd = cleaned.endsWith('.md')
    return {
      error: `${ref} — no bundle has that path. Try: knowledge-base list`,
      fatal: isExplicitMd,
    }
  }
  /* Hand back the refs rather than naming the bundles: the answer to an
   * ambiguous path is a full ref, and these can be pasted straight back. */
  const full = hits.map(h => (h.doc ? h.doc.ref : h.index.ref))
  return { error: `${ref} — in ${hits.length} bundles. Use one of: ${full.join('  ')}`, fatal: false }
}

/* ---------- checks ---------- */

/* Findings are errors, so that a script that calls a check gets exit code 1. A warning is something that
 * cannot be decided here, such as a link into a bundle this project does not have. */
const report = (bundle, items, fine) => section.create(bundle.id, items.length ? { type: 'problems', items } : { type: 'markdown', content: `✓ ${fine}` }, { title: bundle.title || bundle.id })

const unread = problems => (problems.length ? [section.create('knowledge-base:problems', { type: 'problems', items: problems.map(message => ({ severity: 'error', message: `could not search ${message}` })) }, { title: 'Problems' })] : [])

/* The bundles to check, each with whether something in it, by its bundle-absolute path, was asked for. */
function scope(name, { refs, all }, bundles) {
  const wanted = [].concat(refs ?? [])
  if (!wanted.length && !all) throw new Error(`Say what to check: knowledge-base page ${name} <ref>, or --all for every knowledge base.`)
  if (!bundles.length) throw new Error(`No knowledge base in: ${vars.read('roots', ['.']).join(', ')}\nOne is a folder whose index.md says \`knowledge_base: <name>\` at the top.`)
  if (all) return bundles.map(bundle => ({ bundle, asked: () => true }))
  const hits = wanted.map(ref => resolveRef(ref, bundles, null))
  const wrong = hits.filter(h => h.error)
  if (wrong.length) throw new Error(wrong.map(h => h.error).join('\n'))
  return [...new Set(hits.map(h => h.bundle))].map(bundle => ({
    bundle,
    asked: abs => hits.some(h => h.bundle === bundle && (h.doc ? h.doc.abs === abs : abs === h.index.dirAbs || abs.startsWith(`${h.index.dirAbs}/`))),
  }))
}

const bodyOf = async path => splitFrontmatter((await fs.read(path, { throw: false })) ?? '').body

/* Links that lead nowhere, page by page. */
async function broken(bundle, asked, bundles) {
  const items = []
  let links = 0
  const sources = [...bundle.docs.filter(d => asked(d.abs)), ...bundle.indexes.filter(i => asked(i.dirAbs))]
  for (const source of sources) {
    for (const target of linksIn(await bodyOf(source.path), source.abs)) {
      links++
      const { error, fatal } = resolveRef(target, bundles, target.startsWith('/') ? bundle.id : null)
      if (error) items.push({ severity: fatal === false ? 'warning' : 'error', message: `${source.ref}: ${error}` })
    }
  }
  return report(bundle, items, `${sources.length} document(s), ${links} link(s). All links valid.`)
}

/* At a bundle's root these two are for readers who do not know the format, and need no front matter. */
const isDocument = doc => doc.abs !== '/README.md' && doc.abs !== '/AGENTS.md'

/* Lines of the indexes that no longer say what the page or folder beside them says about itself. */
async function drifted(bundle) {
  const found = []
  for (const index of bundle.indexes) {
    for (const line of (await bodyOf(index.path)).replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, '').split(/\r?\n/)) {
      const [, title, link, says = ''] = line.match(BULLET) ?? []
      const [target] = link ? linksIn(`[x](${link})`, index.abs) : []
      if (!target?.startsWith('/')) continue
      const { doc, index: folder } = resolveRef(target, [bundle], bundle.id)
      const own = doc ? doc.abs : folder?.dirAbs
      if (!own || dirOf(own) !== index.dirAbs || (doc && !isDocument(doc))) continue
      const now = doc ? doc.description : headline(await bodyOf(folder.path)).intro.split(/\n\s*\n/)[0].replace(/\s+/g, ' ')
      if (now && now.trim() !== says) found.push({ abs: own, message: `${(doc ?? folder).ref}: its line in ${bundle.id}${index.abs} says something else. Now:\n* [${title}](${link}) - ${now.trim()}` })
    }
  }
  return found
}

/* What nobody is led to, and what somebody would be told wrongly or not at all. */
async function dead(bundle, asked, referenced) {
  const pages = bundle.docs
  const folders = bundle.indexes.filter(i => i.dirAbs !== '')
  const faults = [
    ...[...pages.map(d => ({ ref: d.ref, abs: d.abs })), ...folders.map(i => ({ ref: i.ref, abs: i.dirAbs }))]
      .filter(i => !referenced.has(i.ref)).map(({ ref, abs }) => ({ abs, message: `${ref}: unreferenced, no index and no page links to it` })),
    ...pages.filter(isDocument).flatMap(d => (d.malformed ? ['front matter that cannot be read as YAML; a text with a colon in it needs quotes'] : ['title', 'description'].filter(k => !d[k]).map(k => `no ${k}`)).map(says => ({ abs: d.abs, message: `${d.ref}: ${says}` }))),
    ...await drifted(bundle),
  ]
  const items = faults.filter(f => asked(f.abs)).map(({ message }) => ({ severity: 'error', message }))
  return report(bundle, items, `All ${[...pages.map(d => d.abs), ...folders.map(i => i.dirAbs)].filter(asked).length} document(s) are referenced, and the indexes say what they say.`)
}

/* Everything any page or index links to, over all bundles. */
async function linkedRefs(bundles) {
  const referenced = new Set()
  for (const b of bundles) for (const item of [...b.docs, ...b.indexes]) {
    for (const target of linksIn(await bodyOf(item.path), item.abs)) {
      const hit = resolveRef(target, bundles, target.startsWith('/') ? b.id : null)
      if (!hit.error) referenced.add((hit.doc ?? hit.index).ref)
    }
  }
  return referenced
}

/* ---------- search ---------- */

/* Documents that hold all the words, in their text or in what their front matter says about them. */
async function search(args, bundles) {
  const words = [args.all ? args.name : null, ...[].concat(args.words ?? [])].filter(w => w != null).flatMap(w => String(w).split(/\s+/)).filter(Boolean).map(w => w.toLowerCase())
  if (!words.length) throw new Error('Say where and what: knowledge-base page search <name> <words...>, or --all <words...> for every knowledge base.')
  const looked = args.all ? bundles : bundles.filter(b => b.id === args.name)
  if (!looked.length) throw new Error(`No knowledge base "${args.name}". Known: ${bundles.map(b => b.id).join(', ')}`)
  const hits = []
  for (const b of looked) for (const d of b.docs) {
    const { body } = await readBody(d, b)
    const text = [d.ref, d.title, d.description, d.type, d.tags.join(' '), body].join('\n').toLowerCase()
    if (words.every(w => text.includes(w))) hits.push(`- **${d.title || d.abs.slice(1)}**${d.description ? ` - ${d.description}` : ''}\n  ${md.code(d.ref)}${d.status && d.status !== 'stable' ? ` · ${d.status}` : ''}${d.tags.length ? ` · #${d.tags.join(' #')}` : ''}`)
  }
  return section.create('search', { type: 'markdown', content: hits.length ? `${hits.length} found\n\n${hits.join('\n')}` : `Nothing holds all of: ${words.join(', ')}` }, { title: 'search' })
}

const { init, newPage, newFolder } = writing({ resolveRef, linksIn, isDocument, dirOf })

/* ---------- read ---------- */

/* Pages in full, or the indexes of folders, as `wanted` says, and below them in brief what they link to. */
async function read(args, bundles, wanted) {
  if (!args.refs?.length) return rune.helpSection(args.$command)
  const out = []
  const emitted = new Set()
  const primaries = []

  /* Primaries are resolved before anything is emitted, so a document named
   * explicitly is always full even if another ref also links to it. */
  for (const ref of args.refs) {
    const hit = resolveRef(ref, bundles, null, wanted === 'folder')
    const other = hit.doc ? 'page' : 'folder'
    const error = hit.error ?? (other === wanted ? null : `${(hit.doc ?? hit.index).ref} is a ${other}. Read it: knowledge-base ${other} read ${(hit.doc ?? hit.index).ref}`)
    if (error) {
      out.push(section.create(`unresolved:${ref}`, {
        type: 'problems',
        items: [{ severity: 'error', message: error }],
      }, { title: ref }))
      continue
    }
    primaries.push(hit)
    emitted.add(hit.doc ? hit.doc.ref : hit.index.ref)
  }

  for (const hit of primaries) {
    if (hit.doc) {
      out.push(section.create(hit.doc.ref, {
        type: 'markdown',
        content: await renderFull(hit.doc, hit.bundle),
      }, { title: hit.doc.title || hit.doc.ref }))
      continue
    }
    const { body, warning } = await readBody(hit.index, hit.bundle)
    out.push(section.create(hit.index.ref, {
      type: 'markdown',
      content: (warning ? `! ${warning}\n\n` : '') + body.trim() || `${hit.index.ref}\n  ! index is empty`,
    }, { title: hit.index.ref }))
  }

  /* One hop, and links are always brief. A document wanted in full is passed
   * as a ref of its own — which is also why there is no promotion syntax. */
  for (const hit of primaries) {
    const source = hit.doc ? hit.doc : hit.index
    const { text, body } = await readBody(source, hit.bundle)
    if (text === null) continue

    for (const target of linksIn(body, source.abs)) {
      /* A bundle-absolute link resolves inside the linking document's own
       * bundle, which is what bundle-absolute means. A knowledge-base: link carries its
       * own id and resolves globally. */
      const link = resolveRef(target, bundles, target.startsWith('/') ? hit.bundle.id : null)
      if (link.error) {
        const name = `unresolved:${target}`
        if (emitted.has(name)) continue
        emitted.add(name)
        out.push(section.create(name, {
          type: 'markdown',
          content: `${target} — unresolvable from ${source.ref}`,
        }, { title: target }))
        continue
      }
      if (!link.doc) continue
      if (emitted.has(link.doc.ref)) continue
      emitted.add(link.doc.ref)
      out.push(section.create(link.doc.ref, {
        type: 'code',
        content: await renderBrief(link.doc, link.bundle),
        lang: 'markdown',
      }, { title: link.doc.title || link.doc.ref }))
    }
  }

  return out
}

/* ---------- rune ---------- */

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Knowledge bases available, each with its directory tree', c => {
      c.option('--brief', 'Drop descriptions, keep ids, paths, counts and tree', false)
    })
    .command('init', 'Make a knowledge base, with its own copy of the rules', c => {
      c.positional('<name>', 'Its name, usually that of the project, in small letters').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it is about')
        .option('--at <folder>', 'Which of the folders in the setting roots, when there are several')
    })
    .command('page', 'The pages of a knowledge base', c => {
      c.command('read', 'Pages in full, and in brief those they link to', s => { s.positional('<refs...>', '<name>/<folder>/<page>') })
        .command('search', 'Pages that hold all the words, in their text, title, description or tags', s => {
          s.positional('[name]', 'Knowledge base to look in; left out with --all').positional('[words...]', 'Words').option('--all', 'In every knowledge base', false)
        })
        .command('new', "Write a page. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
          s.positional('<folder>', '<name>/<folder>, or only <name> for the top').positional('[title]', 'A few words, which become its name')
            .option('--description <text>', 'One sentence on what it answers').option('--tags <tags>', 'Separated by commas')
        })
        .command('broken', 'Find links that lead nowhere, in pages and indexes', s => {
          s.positional('[refs...]', 'Pages, folders or knowledge bases').option('--all', 'Every knowledge base', false)
        })
        .command('dead', 'Find pages and folders nobody links to, a missing title or description, and index lines that say something else than the page', s => {
          s.positional('[refs...]', 'Pages, folders or knowledge bases').option('--all', 'Every knowledge base', false)
        })
    })
    .command('folder', 'The folders of a knowledge base', c => {
      c.command('read', 'The index of folders, and in brief the pages in it', s => { s.positional('<refs...>', '<name>/<folder>, or only <name> for the top') })
        .command('new', 'Make one folder with its index', s => {
          s.positional('<folder>', '<name>/<folder>; the one above it has to be there').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what is in it')
        })
    })
}

export async function run(args) {
  /* Help is scoped to the matched command: knowledge-base page --help renders the commands
   * about pages, not the whole index. Bare knowledge-base prints the index, as every other rune
   * does. Discovery is skipped entirely on both paths — there is no reason to
   * scan a corpus to print a command list. */
  if (args.help) return rune.helpSection(args.$command)
  if (!args.$command) return rune.helpSection()

  const { bundles, problems } = await discover()

  switch (args.$command) {
    case 'list': {
      if (bundles.length === 0) {
        const roots = vars.read('roots', ['.'])
        return section.create('knowledge-base', {
          type: 'markdown',
          content:
            `No bundles found. Looked under: ${roots.join(', ')}\n` +
            'A bundle root is an index.md whose frontmatter says `knowledge_base: <name>`.' +
            problemBlock(problems),
        }, { title: 'Knowledge bases' })
      }
      /* One section per bundle, which is also how a caller selects a single
       * knowledge base: run -s <id> knowledge-base list. That is why there is no flag for it. */
      const out = bundles.map(b => section.create(b.id, {
        type: 'markdown',
        content: renderBundle(b, { brief: !!args.brief }),
      }, { title: b.title || b.id }))
      if (problems.length) {
        out.push(section.create('knowledge-base:problems', {
          type: 'markdown',
          content: problemBlock(problems).trim(),
        }, { title: 'Problems' }))
      }
      return out
    }

    case 'page read':
      return read(args, bundles, 'page')

    case 'folder read':
      return read(args, bundles, 'folder')

    case 'page search':
      return [await search(args, bundles), ...unread(problems)]

    case 'init':
      return init(args, bundles)

    case 'page new':
      return newPage(args, bundles)

    case 'folder new':
      return newFolder(args, bundles)

    case 'page broken':
      return [...await Promise.all(scope('broken', args, bundles).map(({ bundle, asked }) => broken(bundle, asked, bundles))), ...unread(problems)]

    case 'page dead': {
      const looked = scope('dead', args, bundles)
      const referenced = await linkedRefs(bundles)
      return [...await Promise.all(looked.map(({ bundle, asked }) => dead(bundle, asked, referenced))), ...unread(problems)]
    }

    default:
      return rune.helpSection(args.$command)
  }
}

