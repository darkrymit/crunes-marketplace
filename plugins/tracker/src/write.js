import { fs, md, os, rune, stdin, vars } from '@utils'
import { addLine, fileLine, fileSpec, folderName, header, inside, itemLine, leadsTo, removeLine, withStatus, STATUSES, cleanTag, brokenNames } from './items.js'

const heading = status => status[0].toUpperCase() + status.slice(1)
const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim()

// Shortcut: a folder is taken as a whole; when somebody needs more than this in one item, make it a setting.
const MAX_FILES = 200

/** What a hook has to say: the text of its sections, else what it printed. */
const said = r => ((r.sections ?? []).map(s => s?.data?.content).filter(c => typeof c === 'string').join('\n').trim() || (r.ok ? r.stdout.trim() : ''))
const refusal = r => r.stderr.replace(/^✗ Rune ".*" failed:\s*/, '').trim() || said(r) || `ended with ${r.exitCode}`

/**
 * Tells every rune in the setting `hooks` about something, one after another: `{ event, kind, plugin, in, dir, item }` as
 * JSON on its standard input. The first one that fails stops the rest and is thrown. Returns what they printed.
 */
async function tell(event, about) {
  const heard = []
  for (const key of [].concat(vars.read('hooks', []) ?? [])) {
    let r
    try { r = await rune.exec(key, [], { stdin: JSON.stringify({ event, ...about }) }) } catch (e) { throw new Error(`The hook ${key} could not run: ${e?.message ?? e}`) }
    if (!r.ok) throw new Error(`The hook ${key} said no to ${event}: ${refusal(r)}`)
    if (said(r)) heard.push(`${key}: ${said(r)}`)
  }
  return heard
}

/** The same for what has already happened: a hook that fails is reported and changes nothing. */
async function report(event, about) {
  try { return await tell(event, about) } catch (e) { return [`! ${e.message}`] }
}

/**
 * The commands that write, for one kind of folder. `kind` is what `commands` takes, with `templates`: the
 * files that the place, a named folder and an item begin with. `reader` is what `commands` gives.
 */
export function writing(kind, { find, chosen, pick, resolved }) {
  const { key, main, items: open, one, groups, templates } = kind
  const archive = `${open}-archive`
  const plugin = rune.key

  async function target(name) {
    const { all, places } = await find()
    const fit = chosen(all, name)
    if (!fit.length) throw new Error(`There is no ${key} here yet. Make one: crunes run ${key} init <name>`)
    if (fit.length > 1) throw new Error(`There are ${fit.length} ${key}s. Say which one with --in:\n${fit.map(b => `- ${b.name}: ${b.dir}`).join('\n')}`)
    return { ...fit[0], places }
  }

  const readIndex = async (file, title) => (await fs.exists(file)) ? fs.read(file) : `# ${title}\n`
  const about = (event, b, s, dir) => [event, { kind: one, plugin, in: b.name, dir, item: { id: s.id, title: s.title, description: s.description, status: s.status, tags: s.tags } }]
  const done = (lines, heard) => [...lines, ...(heard.length ? ['', ...heard] : [])].join('\n')

  async function init(parsed) {
    const name = oneLine(parsed.name)
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(name)) throw new Error(`"${name}" cannot be a folder name. Use letters, numbers, ".", "_" or "-".`)
    const { all, places } = await find()
    const found = [...places.keys()]
    const place = parsed.at ? String(parsed.at).replace(/\\/g, '/').replace(/^\.\/|\/+$/g, '') : found.length === 1 ? found[0] : found.length ? null : `${key}s`
    if (!place) throw new Error(`There are ${found.length} places. Say which one with --at:\n${found.map(p => `- ${p}`).join('\n')}`)
    const dir = `${place}/${name}`
    if (all.some(b => b.dir === dir) || await fs.exists(`${dir}/index.md`)) throw new Error(`${dir} is there already.`)
    const event = { kind: key, plugin, in: name, dir, item: { title: name } }
    const heard = await tell('before_create', event)
    const made = []
    const put = async (file, text) => { if (!(await fs.exists(file))) { await fs.write(file, text); made.push(file) } }
    for (const [file, text] of Object.entries(templates.place)) await put(`${place}/${file}`, text)
    for (const [file, text] of Object.entries(templates.named)) await put(`${dir}/${file}`, text.replaceAll('<name>', name))
    const index = await fs.read(`${place}/index.md`)
    const line = `* [${name}](${name}/index.md)`
    if (!leadsTo(index, `${name}/index.md`)) await fs.write(`${place}/index.md`, addLine(index, line, null, true))
    try { heard.push(...await tell('after_create', event)) } catch (e) {
      for (const file of made) await fs.remove(file)
      if (await fs.exists(dir)) await fs.remove(dir, { recursive: true })
      if (await fs.exists(`${place}/index.md`)) await fs.write(`${place}/index.md`, index)
      throw new Error(`${e.message}\nNothing was kept.`)
    }
    return done([`Made the ${key} ${name}: ${dir}/`], heard)
  }

  /** A file or folder somebody named: its path as crunes takes it, and what it is. */
  async function source(file) {
    if (!file) throw new Error('names no file')
    let path = file.length > 1 ? file.replace(/\/+$/, '') : file
    if (os.platform === 'win32') path = path.replace(/^\/([a-z])(?=\/)/i, (_, drive) => `${drive}:`).replace(/^[a-z]:/, drive => drive.toUpperCase())
      .replace(/^[A-Z]:\/Users\/[^/]+~\d\//i, '~/') // TEMP often holds the short name of the home folder, which no permission is written with
      .replace(/^\/tmp(?=\/)/, '~/AppData/Local/Temp') // what Git Bash calls it
    if (/(?:^|\/)\.[^./]/.test(path)) throw new Error('hidden files are not taken, because they often hold secrets')
    try { return { path, isFolder: (await fs.stat(path)).isDirectory } } catch (e) {
      throw new Error(/not permitted/.test(e?.message) ? `lies in none of the folders files are taken from: ${[].concat(vars.read('sources') ?? []).join(', ')}` : 'is not there')
    }
  }

  /** What --asset and --reference bring in: the copies and empty folders to make and the index with their lines, or all that is wrong with them. */
  async function bring(parsed, have, list) {
    const taken = [...have]
    const copies = []
    const folders = []
    const added = []
    const wrong = []
    for (const [option, folder] of [['asset', 'assets'], ['reference', 'references']]) for (const text of [].concat(parsed[option] ?? [])) {
      try {
        const spec = fileSpec(text)
        const isEmpty = !spec.from && spec.to.endsWith('/')
        if (isEmpty && !spec.description) throw new Error('an empty folder needs a description: <folder>/=: <description>')
        const from = isEmpty ? { path: '', isFolder: true } : await source(spec.from)
        const into = inside(spec.to && (from.isFolder || !spec.to.endsWith('/')) ? spec.to : `${spec.to}${from.path.split('/').pop()}`)
        if (!into || /[<>:"|?*]/.test(into)) throw new Error('needs a name inside the folder: <new path>=<file>')
        const path = `${folder}/${into}`
        const files = isEmpty ? [] : from.isFolder ? await fs.glob('**', { cwd: from.path }) : ['']
        if (!files.length && !isEmpty) throw new Error('is an empty folder')
        if (files.length > MAX_FILES) throw new Error(`is a folder with ${files.length} files, more than ${MAX_FILES}`)
        const pairs = files.map(f => (f ? { from: `${from.path}/${f}`, to: `${path}/${f}` } : { from: from.path, to: path }))
        const same = (a, b) => `${a}/`.toLowerCase().startsWith(`${b}/`.toLowerCase())
        const clash = isEmpty ? taken.some(t => same(path, t)) && path : pairs.find(({ to }) => taken.some(t => same(t, to) || same(to, t)) || folders.some(f => same(f, to)))?.to
        if (clash) throw new Error(`${clash} is there already`)
        if (spec.description && (added.some(a => a.path === path && a.description) || list.includes(`](${fileLine(path, from.isFolder, '').split('](')[1]}`))) throw new Error(`${path} has a line in index.md already; change it there`)
        taken.push(...pairs.map(c => c.to))
        copies.push(...pairs)
        if (isEmpty) folders.push(path)
        added.push({ path, isFolder: from.isFolder, description: spec.description })
      } catch (e) { wrong.push(`${text}: ${e.message}`) }
    }
    // Folders first: a file in a folder that has a line needs none of its own.
    for (const a of [...added.filter(a => a.isFolder), ...added.filter(a => !a.isFolder)]) {
      if (a.description || !leadsTo(list, a.path)) list = addLine(list, fileLine(a.path, a.isFolder, a.description))
    }
    return { copies, folders, list, wrong }
  }

  /** Files for an item that is there already. */
  async function add(parsed) {
    const { all, problems } = await find()
    const [{ s }] = resolved(all, parsed.address, problems)
    if (!s) throw new Error(`${parsed.address} is a whole ${key}. Name one ${one}: ${parsed.address}/<${one}>`)
    const { copies, folders: empty, list, wrong } = await bring(parsed, s.files, s.list || templates.item['index.md'])
    if (!copies.length && !empty.length && !wrong.length) wrong.push('a file: --asset <file> or --reference <file>')
    if (wrong.length) throw new Error(`Nothing was added:\n${wrong.map(w => `- ${w}`).join('\n')}`)
    const made = []
    try {
      for (const c of copies) { await fs.copy(c.from, `${s.dir}/${c.to}`); made.push(c.to) }
      for (const f of empty) await fs.mkdir(`${s.dir}/${f}`)
      await fs.write(`${s.dir}/index.md`, list)
    } catch (e) {
      for (const f of made) await fs.remove(`${s.dir}/${f}`)
      throw new Error(`Nothing was added: ${e.message}`)
    }
    return [`${s.dir}/`, ...empty.map(f => `- ${f}/`), ...made.map(f => `- ${f}`)].join('\n')
  }

  /** All of an item in one step, or a list of everything that is missing and nothing written. */
  async function create(parsed) {
    const s = {
      title: oneLine(parsed.title), description: oneLine(parsed.description), status: parsed.status ? oneLine(parsed.status) : 'open',
      tags: [].concat(parsed.tags ?? []).flatMap(t => String(t).split(',')).map(cleanTag).filter(Boolean),
      body: ((await stdin.read()) ?? '').replace(/\r\n/g, '\n').trim(),
    }
    const { copies, folders: empty, list, wrong } = await bring(parsed, [main, 'index.md'], templates.item['index.md'])
    const missing = [
      ...(s.title ? [] : ['a title']),
      ...(s.description ? [] : ['--description, one sentence']),
      ...(s.body ? [] : ['the text, on standard input: … <<\'END\'']),
      ...(STATUSES.open.includes(s.status) ? [] : [`a --status out of ${STATUSES.open.join(', ')}; "${s.status}" is none`]),
      ...wrong,
    ]
    if (missing.length) throw new Error(`Nothing was written. Still needed:\n${missing.map(m => `- ${m}`).join('\n')}`)
    const b = await target(parsed.in)
    const wanted = folderName(new Date(), s.title, one)
    s.id = wanted
    for (let n = 2; b.files.some(f => folders(f).includes(s.id)); n++) s.id = `${wanted}-${n}`
    const dir = `${b.dir}/${open}/${s.id}`
    const heard = await tell(...about('before_create', b, s, dir))
    const file = `${b.dir}/${open}/index.md`
    const before = await readIndex(file, heading(open))
    try {
      await fs.write(`${dir}/${main}`, `${header(s)}${s.body}\n`)
      for (const c of copies) await fs.copy(c.from, `${dir}/${c.to}`)
      for (const f of empty) await fs.mkdir(`${dir}/${f}`)
      await fs.write(`${dir}/index.md`, list)
    } catch (e) {
      await fs.remove(dir, { recursive: true })
      throw new Error(`Nothing was written: ${e.message}`)
    }
    await fs.write(file, addLine(before, itemLine(s, main), groups ? heading(s.status) : null, !groups))
    try { heard.push(...await tell(...about('after_create', b, s, dir))) } catch (e) {
      await fs.remove(dir, { recursive: true })
      await fs.write(file, before)
      throw new Error(`${e.message}\nNothing was kept.`)
    }
    const beside = brokenNames(s.body, [main, 'index.md', ...copies.map(c => c.to)])
    return done([`${dir}/`, ...(beside.length ? [`The text names files. Bring them in with add:\n${beside.map(f => `- ${f}`).join('\n')}`] : [])], heard)
  }

  const folders = file => { const p = file.split('/'); return p[0] === open || p[0] === archive ? [p[1]] : [] }

  /** Moves an item between the open ones and the archive, with its status and its line. */
  async function move(parsed, away) {
    const { all } = await find()
    const from = all.flatMap(b => b.parts.flatMap(p => p.items.map(s => ({ s, b }))))
    const fit = pick(from.map(f => f.s), parsed[one])
    if (!fit.length) throw new Error(`No ${one} whose folder name holds "${parsed[one]}".`)
    const here = fit.filter(s => s.archived !== away)
    if (!here.length) throw new Error(`${fit[0].id} ${away ? 'is in the archive already' : 'is not in the archive'}.`)
    if (here.length > 1) throw new Error(`${here.length} fit "${parsed[one]}":\n${here.map(s => `- ${s.id}  ${s.title}`).join('\n')}`)
    const [s] = here
    const { b } = from.find(f => f.s === s)
    const note = away ? ((await stdin.read()) ?? '').replace(/\r\n/g, '\n').trim() : ''
    const next = { ...s, status: away ? (parsed.dropped ? 'dropped' : 'done') : 'open' }
    const dir = `${b.dir}/${away ? archive : open}/${s.id}`
    const heard = away ? await tell(...about('before_archive', b, next, s.dir)) : []
    const [out, into] = away ? [open, archive] : [archive, open]
    const outFile = `${b.dir}/${out}/index.md`
    const intoFile = `${b.dir}/${into}/index.md`
    await fs.move(s.dir, dir)
    await fs.write(`${dir}/${main}`, `${withStatus(s.raw, next.status).trimEnd()}\n${note ? `\n${note}\n` : ''}`)
    await fs.write(outFile, removeLine(await readIndex(outFile, heading(out)), s.id, main))
    await fs.write(intoFile, addLine(await readIndex(intoFile, away ? 'Archive' : heading(open)), itemLine(s, main), groups && !away ? 'Open' : null, away || !groups))
    heard.push(...await report(...about(away ? 'after_archive' : 'after_restore', b, next, dir)))
    return done([`${md.code(next.status)}: ${dir}/`], heard)
  }

  return { init, new: create, add, archive: p => move(p, true), restore: p => move(p, false) }
}
