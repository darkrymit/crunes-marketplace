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
 * - `groups(items)`: headings with their items, for the list of open ones; without it they are listed newest first
 * - `detail(item, archived)`: more to show below an item
 * `find` and `chosen` come along for the commands that write.
 */
export function commands(kind) {
  const { key, main, items: open, one, note, groups, detail = () => [] } = kind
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

  /** The open or the archived items of one folder, in the order of their index when the kind has groups. */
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
    items.sort((a, b) => ((groups || archived) && place(a) !== place(b) ? place(a) - place(b) : newestFirst(a, b)))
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

  function entry(s) {
    const files = extraFiles(s.files, main).length
    return [
      `- **${title(s)}**${s.description ? ` - ${s.description}` : ''}`,
      ...detail(s, s.archived).map(d => `  ${d}`),
      `  ${md.code(s.id)}${s.status && (!groups || s.archived) ? ` · ${s.status}` : ''}${s.tags.length ? ` · #${s.tags.join(' #')}` : ''}${files ? ` · ${count(files, 'file', 'files')}` : ''}`,
    ].join('\n')
  }

  const everyItem = all => all.flatMap(b => b.parts.flatMap(p => p.items))

  async function list(parsed) {
    const { all, problems, roots } = await find()
    const tag = cleanTag(parsed.tag)
    const out = []
    for (const b of chosen(all, parsed[key])) {
      const { dir, items } = b.parts[parsed.archive ? 1 : 0]
      const shown = tag ? items.filter(s => s.tags.includes(tag)) : items
      if (tag && !shown.length) continue
      const lines = !shown.length ? ['Nothing in it.']
        : groups && !parsed.archive ? groups(shown).flatMap(([heading, some]) => ['', `### ${heading} (${some.length})`, ...some.map(entry)])
          : shown.map(entry)
      out.push([`## ${b.name} (${shown.length}) · ${dir}/`, ...lines].join('\n'))
    }
    const nothing = tag && all.length ? `Nothing with the tag ${tag}.` : `No ${key} in: ${roots.join(', ')}\nA ${key} is a folder whose index.md says \`${key}: <name>\` at the top.`
    return (out.join('\n\n') || nothing) + unseen(problems)
  }

  async function read(parsed) {
    const { all, problems } = await find()
    const found = pick(everyItem(all), parsed[one])
    if (!found.length) throw new Error(`No ${one} whose folder name holds "${parsed[one]}".${unseen(problems)}`)
    if (found.length > 1) return `${found.length} fit "${parsed[one]}":\n${found.map(s => `- ${s.dir}  ${s.title}`).join('\n')}`
    const [s] = found
    const files = extraFiles(s.files, main)
    return [`## ${s.within} · ${s.dir}/`, `_${note}_`, '', s.raw.trim(), ...(files.length ? ['', `Files: ${files.map(f => md.code(f)).join(', ')}`] : [])].join('\n')
  }

  async function search(parsed) {
    const { all, problems } = await find()
    const words = [].concat(parsed.words ?? []).flatMap(w => String(w).split(/\s+/)).filter(Boolean)
    const hits = []
    for (const s of everyItem(all)) {
      const texts = []
      for (const f of s.files.filter(f => TEXT_FILE.test(f))) if ((await fs.stat(`${s.dir}/${f}`)).size <= MAX_SEARCHED) texts.push(await fs.read(`${s.dir}/${f}`))
      if (matches(s, words, texts)) hits.push(`${entry(s)} · in ${s.within}${s.archived ? ', archived' : ''}`)
    }
    return (hits.length ? `## ${hits.length} found\n${hits.join('\n')}` : `Nothing holds all of: ${words.join(', ')}`) + unseen(problems)
  }

  /** Findings end the rune with an error, so that whoever calls it as a check gets exit code 1. So does a root nobody could look into. */
  function verdict(name, faults, fine, problems) {
    if (!faults.length && !problems.length) return fine
    throw new Error(`${name}: ${faults.length}${faults.map(f => `\n- ${f}`).join('')}${unseen(problems)}`)
  }

  const checked = all => `${count(everyItem(all).length, one, open)} in ${count(all.length, key, `${key}s`)}`
  const gone = (dir, index, files) => brokenLines(index, files).map(l => `${dir}/index.md: a line for ${l}, which is not there`)

  async function broken(parsed) {
    const { all, places, problems } = await find()
    const looked = chosen(all, parsed[key])
    const faults = []
    if (!parsed[key]) for (const [place, files] of places) if (files.includes('index.md')) faults.push(...gone(place, await fs.read(`${place}/index.md`), files))
    for (const b of looked) {
      faults.push(...gone(b.dir, b.index, b.files))
      for (const p of b.parts) {
        faults.push(...gone(p.dir, p.index, p.files))
        for (const s of p.items) for (const f of [main, ...OWN].filter(f => s.files.includes(f))) {
          faults.push(...brokenNames(await fs.read(`${s.dir}/${f}`), s.files).map(x => `${s.dir}/${f}: names ${x}`))
        }
      }
    }
    return verdict('Broken', faults, `Nothing broken: ${checked(looked)}.`, problems)
  }

  async function dead(parsed) {
    const { all, places, problems } = await find()
    const looked = chosen(all, parsed[key])
    const faults = []
    if (!parsed[key]) for (const [place, files] of places) {
      faults.push(...OWN.filter(f => !files.includes(f)).map(f => `${place}: no ${f}`))
      const index = files.includes('index.md') ? await fs.read(`${place}/index.md`) : null
      if (index !== null) for (const b of all.filter(b => parent(b.dir) === place)) {
        const at = `${b.dir.slice(place.length + 1)}/index.md`
        if (!leadsTo(index, at)) faults.push(`${place}/index.md: no line for ${b.name}. Add:\n  * [${b.name}](${at})`)
      }
    }
    for (const b of looked) {
      faults.push(...OWN.filter(f => !b.files.includes(f)).map(f => `${b.dir}: no ${f}`))
      for (const p of b.parts) {
        const at = `${p.dir.slice(b.dir.length + 1)}/index.md`
        if (p.index && !leadsTo(b.index, at)) faults.push(`${b.dir}/index.md: no line for ${at}`)
      }
    }
    faults.push(...looked.flatMap(b => b.parts.flatMap(p => [
      ...listFaults(p.index, p.items, main),
      ...p.other.map(id => `${id}: a folder without ${main}`),
      ...p.items.flatMap(s => [...itemFaults(s, main), ...statusFaults(s, p.archived, groups ? s.heading : undefined)].map(f => `${s.id}: ${f}`)),
    ].map(f => `${p.dir}/${f}`))))
    return verdict('Dead', faults, `Everything can be found: ${checked(looked)}.`, problems)
  }

  return { list, read, search, broken, dead, find, chosen, pick }
}
