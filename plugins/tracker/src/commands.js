import { fs, md, vars } from '@utils'
import { nameIn, parseItem, brokenNames, brokenLines, itemFaults, statusFaults, leadsTo, listedItems, listFaults, extraFiles, newestFirst, cleanTag, matches, pick, OWN } from './items.js'

const TEXT_FILE = /^references\/.*\.(md|txt|log|csv|json|ya?ml|html?|xml)$/i
const MAX_SEARCHED = 500_000

const parent = path => path.slice(0, Math.max(0, path.lastIndexOf('/')))
const under = (files, dir) => files.filter(f => f.startsWith(`${dir}/`)).map(f => f.slice(dir.length + 1))
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
const unseen = problems => (problems.length ? `\n\nCould not look into:\n${problems.map(p => `- ${p}`).join('\n')}` : '')

/**
 * The five commands that read, for one kind of folder. `kind` says what it is called and how it is laid out:
 * - `key`: the front matter field of index.md that makes a folder one of these, also its name in messages
 * - `main`, `items`: the main file of an item, and the folder open items lie in; closed ones lie in `<items>-archive`
 * - `one`, `note`: the word for a single item, and what is said above one that is read
 * - `groups(items)`: headings with their items, for open ones read in the order of their index
 * `find` and `chosen` come along for the commands that write.
 */
export function commands(kind) {
  const { key, main, items: open, one, note, groups } = kind
  const folders = [open, `${open}-archive`]
  const title = s => `${s.title || s.id}`

  /** One glob for each root, spelled exactly as it is granted: crunes compares a glob with the grants letter by letter. */
  async function find() {
    const roots = [].concat(vars.read('roots') ?? [])
    const found = new Map()
    const places = new Map()
    const problems = roots.length ? [] : ['The setting `roots` names no folder']
    for (const root of roots) {
      let files
      try { files = (await fs.glob(`${root}/**`, { ignore: ['**/node_modules/**'] })).map(f => f.replace(/\\/g, '/')).sort() } catch (e) { problems.push(`${root}/**: ${e?.message ?? e}`); continue }
      for (const file of files.filter(f => f.endsWith('/index.md') && !/\/(?:references|assets)\//.test(f))) {
        const dir = parent(file)
        const index = await fs.read(file)
        const name = nameIn(index, key)
        if (!name || found.has(dir)) continue
        const own = under(files, dir)
        found.set(dir, { name, dir, index, files: own, parts: await Promise.all(folders.map(f => part(`${dir}/${f}`, under(own, f), f !== open, name))) })
        const place = parent(dir)
        // Seen only when the setting names the place and not the folder in it.
        if (place === `${key}s` || place.endsWith(`/${key}s`) || files.includes(`${place}/index.md`)) places.set(place, under(files, place))
      }
    }
    return { all: [...found.values()], places, problems, roots }
  }

  /** The open or the archived items of one folder, in the order of their index; what it does not list comes last. */
  async function part(dir, files, archived, name) {
    const index = files.includes('index.md') ? await fs.read(`${dir}/index.md`) : ''
    const listed = listedItems(index, main)
    const items = []
    const other = []
    for (const id of new Set(files.filter(f => f.includes('/')).map(f => f.split('/')[0]))) {
      const inside = under(files, id)
      if (!inside.includes(main)) { other.push(id); continue }
      const raw = await fs.read(`${dir}/${id}/${main}`)
      const list = inside.includes('index.md') ? await fs.read(`${dir}/${id}/index.md`) : ''
      items.push({ ...parseItem(raw), id, archived, dir: `${dir}/${id}`, within: name, files: inside, raw, list, heading: listed.get(id)?.heading })
    }
    const place = s => listed.get(s.id)?.place ?? Infinity
    items.sort((a, b) => (place(a) !== place(b) ? place(a) - place(b) : newestFirst(a, b)))
    return { dir, files, index, items, other, archived }
  }

  const where = all => all.map(b => `- ${b.name}: ${b.dir}`).join('\n')

  function chosen(all, ref) {
    if (!ref) return all
    const want = String(ref).replace(/\\/g, '/').replace(/\/$/, '')
    const found = all.filter(b => b.dir === want || b.name === want)
    if (found.length === 1) return found
    if (found.length) throw new Error(`${found.length} ${key}s are called "${ref}". Name the folder:\n${where(found)}`)
    throw new Error(`No ${key} "${ref}".${all.length ? ` There are:\n${where(all)}` : ''}`)
  }

  const address = s => `${s.within}/${s.id}`

  function entry(s, status) {
    return [
      `- **${title(s)}**${s.description ? ` - ${s.description}` : ''}`,
      `  ${md.code(address(s))}${status && s.status ? ` · ${s.status}` : ''}${s.tags.length ? ` · #${s.tags.join(' #')}` : ''}`,
    ].join('\n')
  }

  const everyItem = all => all.flatMap(b => b.parts.flatMap(p => p.items))

  /** What an address means: `{ b }` for a whole folder, `{ b, s }` for one item. It is `<name>`, `<name>/<item>`, only a part of an item's folder name, or a path as a search prints it. */
  function resolve(all, ref) {
    const want = String(ref).trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/(\.md):\d+(:.*)?$/, '$1').replace(/\/+$/, '')
    const at = [...all].sort((a, b) => b.dir.length - a.dir.length).find(b => `/${want}/`.includes(`/${b.dir}/`))
    const [name, ...more] = want.split('/')
    const boxes = at ? [at] : all.filter(b => b.name === name)
    if (!boxes.length && more.length) return { error: `${ref}: there is no ${key} "${name}".${all.length ? ` There are:\n${where(all)}` : ''}` }
    if (boxes.length > 1) return { error: `${ref}: ${boxes.length} ${key}s are called "${name}". Name the folder:\n${where(boxes)}` }
    const [b] = boxes
    const rest = !b ? [name] : at ? `/${want}/`.split(`/${b.dir}/`)[1].split('/').filter(Boolean) : more
    if (b && folders.includes(rest[0])) rest.shift()
    if (!rest.length || (b && rest[0] === 'index.md')) return { b }
    const fit = pick(everyItem(b ? [b] : all), rest[0])
    if (fit.length === 1) return { b: all.find(x => x.dir === parent(parent(fit[0].dir))), s: fit[0] }
    if (fit.length) return { error: `${ref}: ${fit.length} fit. Use one of:\n${fit.map(s => `- ${address(s)}  ${title(s)}${s.archived ? ' (archived)' : ''}`).join('\n')}` }
    return { error: `${ref}: no ${one}${b ? ` in ${b.name}` : ` and no ${key}`} has that in its name.${b ? '' : ` See: crunes run ${key} list`}` }
  }

  /** All addresses at once, or an error that says everything that is wrong with them. */
  function resolved(all, refs, problems) {
    const hits = [].concat(refs).map(ref => resolve(all, ref))
    const wrong = hits.filter(h => h.error)
    if (wrong.length) throw new Error(wrong.map(h => h.error).join('\n') + unseen(problems))
    return hits
  }

  /** The words between the heading of an index and its list. */
  const intro = index => index.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('# ')).join('\n').split(/^(?:[*-] |#)/m)[0].replace(/\s+/g, ' ').trim()

  async function list() {
    const { all, problems, roots } = await find()
    const lines = all.map(b => {
      const says = intro(b.index)
      return `- **${b.name}** (${count(b.parts[0].items.length, one, open)})${says ? ` - ${says}` : ''}\n  ${b.dir}/`
    })
    return (lines.join('\n') || `No ${key} in: ${roots.join(', ')}\nA ${key} is a folder whose index.md says \`${key}: <name>\` at the top.`) + unseen(problems)
  }

  function readBox(b, { archive, tag, sort }) {
    const { items } = b.parts[archive ? 1 : 0]
    const shown = tag ? items.filter(s => s.tags.includes(tag)) : [...items]
    if (sort) shown.sort((x, y) => (sort === 'old' ? newestFirst(y, x) : newestFirst(x, y)))
    const lines = !shown.length ? [tag ? `Nothing with the tag ${tag}.` : 'Nothing in it.']
      : groups && !archive && !sort ? groups(shown).filter(([, some]) => some.length).flatMap(([heading, some]) => ['', `### ${heading} (${some.length})`, ...some.map(s => entry(s))])
        : shown.map(s => entry(s, true))
    return [`## ${b.name}${archive ? ', archive' : ''} (${shown.length}) · ${b.dir}/`, ...lines].join('\n')
  }

  function readItem(s) {
    const files = extraFiles(s.files, main)
    return [`## ${address(s)}`, `_${note}_`, '', s.raw.trim(), '', `Folder: ${s.dir}/`, ...(files.length ? [`Files: ${files.map(f => md.code(f)).join(', ')}`] : [])].join('\n')
  }

  async function read(parsed) {
    const { all, problems } = await find()
    const { archive, sort } = parsed
    const tag = cleanTag(parsed.tag)
    if (sort && !['new', 'old'].includes(sort)) throw new Error(`--sort takes new or old, not "${sort}".`)
    const hits = resolved(all, parsed.address, problems)
    const single = hits.find(h => h.s)
    if (single && (archive || sort || tag)) throw new Error(`--archive, --sort and --tag are for a whole ${key}, and ${address(single.s)} is one ${one}.`)
    return hits.map(({ b, s }) => (s ? readItem(s) : readBox(b, { archive, tag, sort }))).join('\n\n') + unseen(problems)
  }

  async function search(parsed) {
    const words = [parsed.all ? parsed[key] : null, ...[].concat(parsed.words ?? [])].filter(w => w != null).flatMap(w => String(w).split(/\s+/)).filter(Boolean)
    if (!words.length) throw new Error(`Say where and what: crunes run ${key} search <${key}> <words...>, or --all <words...> for every ${key}.`)
    const { all, problems } = await find()
    const hits = []
    for (const s of everyItem(parsed.all ? all : chosen(all, parsed[key]))) {
      const texts = []
      for (const f of s.files.filter(f => TEXT_FILE.test(f))) if ((await fs.stat(`${s.dir}/${f}`)).size <= MAX_SEARCHED) texts.push(await fs.read(`${s.dir}/${f}`))
      if (matches(s, words, texts)) hits.push(entry(s, true))
    }
    return (hits.length ? `## ${hits.length} found\n${hits.join('\n')}` : `Nothing holds all of: ${words.join(', ')}`) + unseen(problems)
  }

  /** Findings end the rune with an error, so that whoever calls it as a check gets exit code 1. So does a root nobody could look into. */
  function verdict(name, faults, fine, problems) {
    if (!faults.length && !problems.length) return fine
    throw new Error(`${name}: ${faults.length}${faults.map(f => `\n- ${f}`).join('')}${unseen(problems)}`)
  }

  /** What `broken` and `dead` look at: whole folders, or single items of them. */
  async function scope(parsed, name) {
    const refs = [].concat(parsed.address ?? [])
    if (!refs.length && !parsed.all) throw new Error(`Say what to check: crunes run ${key} ${name} <${key}>, or --all for every ${key}.`)
    const { all, places, problems } = await find()
    const hits = parsed.all ? all.map(b => ({ b })) : resolved(all, refs, problems)
    const looked = [...new Set(hits.map(h => h.b))].map(b => {
      const whole = hits.some(h => h.b === b && !h.s)
      const parts = whole ? b.parts : b.parts.map(p => ({ ...p, items: p.items.filter(s => hits.some(h => h.s === s)) }))
      return { ...b, whole, parts }
    })
    const items = everyItem(looked).length
    const boxes = looked.filter(b => b.whole).length
    return { all, looked, problems, places: parsed.all ? places : new Map(), checked: `${count(items, one, open)}${boxes ? ` in ${count(boxes, key, `${key}s`)}` : ''}` }
  }

  const gone = (dir, index, files) => brokenLines(index, files).map(l => `${dir}/index.md: a line for ${l}, which is not there`)

  async function broken(parsed) {
    const { looked, places, problems, checked } = await scope(parsed, 'broken')
    const faults = []
    for (const [place, files] of places) if (files.includes('index.md')) faults.push(...gone(place, await fs.read(`${place}/index.md`), files))
    for (const b of looked) {
      if (b.whole) faults.push(...gone(b.dir, b.index, b.files))
      for (const p of b.parts) {
        if (b.whole) faults.push(...gone(p.dir, p.index, p.files))
        for (const s of p.items) for (const f of [main, 'index.md'].filter(f => s.files.includes(f))) {
          faults.push(...brokenNames(await fs.read(`${s.dir}/${f}`), s.files).map(x => `${s.dir}/${f}: names ${x}`))
        }
      }
    }
    return verdict('Broken', faults, `Nothing broken: ${checked}.`, problems)
  }

  async function dead(parsed) {
    const { all, looked, places, problems, checked } = await scope(parsed, 'dead')
    const faults = []
    for (const [place, files] of places) {
      faults.push(...OWN.filter(f => !files.includes(f)).map(f => `${place}: no ${f}`))
      const index = files.includes('index.md') ? await fs.read(`${place}/index.md`) : null
      if (index !== null) for (const b of all.filter(b => parent(b.dir) === place)) {
        const at = `${b.dir.slice(place.length + 1)}/index.md`
        if (!leadsTo(index, at)) faults.push(`${place}/index.md: no line for ${b.name}. Add:\n  * [${b.name}](${at})`)
      }
    }
    for (const b of looked.filter(b => b.whole)) {
      faults.push(...OWN.filter(f => !b.files.includes(f)).map(f => `${b.dir}: no ${f}`))
      for (const p of b.parts) {
        const at = `${p.dir.slice(b.dir.length + 1)}/index.md`
        if (p.index && !leadsTo(b.index, at)) faults.push(`${b.dir}/index.md: no line for ${at}`)
      }
    }
    faults.push(...looked.flatMap(b => b.parts.flatMap(p => [
      ...listFaults(p.index, p.items, main),
      ...(b.whole ? p.other.map(id => `${id}: a folder without ${main}`) : []),
      ...p.items.flatMap(s => [...itemFaults(s), ...statusFaults(s, p.archived, groups ? s.heading : undefined)].map(f => `${s.id}: ${f}`)),
    ].map(f => `${p.dir}/${f}`))))
    return verdict('Dead', faults, `Everything can be found: ${checked}.`, problems)
  }

  return { list, read, search, broken, dead, find, chosen, resolve, resolved }
}
