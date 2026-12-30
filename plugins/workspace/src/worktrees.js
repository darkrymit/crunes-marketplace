import { fs, md, shell } from '@utils'
import { addLine, inside, leadsTo, removeLine } from './items.js'
import { tell } from './write.js'

const OPEN = 'worktrees'
const ARCHIVE = 'worktrees-archive'
export const FOLDERS = [OPEN, ARCHIVE]

const LONG = 600_000 // a checkout of a large repository takes its time
const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
const address = w => `${w.within}/${w.id}`
const heading = folder => (folder === OPEN ? '# Worktrees\n' : '# Archive\n')

// The words of git's own language that a shell leaves alone, and nothing that could be taken for an option.
const REF = /^[\p{L}\p{N}@][\p{L}\p{N}@._/~^{}-]*$/u

async function git(args) {
  const { stdout, stderr, exitCode } = await shell.exec(`git ${args}`, { throw: false, timeout: LONG })
  if (exitCode !== 0) throw new Error(`git ${args}\n${stderr.trim()}`)
  return stdout
}
const has = async args => (await shell.exec(`git ${args}`, { throw: false })).exitCode === 0

const textOf = async file => ((await fs.exists(file)) ? fs.read(file) : '')

/** The lines of an index of worktrees: the folder and what is said about it. */
const lines = index => new Map([...index.matchAll(/^\s*[*-]\s+\[[^\]]*\]\(([^)/]+)\/\)(?:\s+-\s+(.*?))?\s*$/gm)].map(m => [m[1], m[2] ?? '']))

async function foldersIn(dir) {
  return (await fs.exists(dir)) ? (await fs.glob('*', { cwd: dir, onlyDirectories: true })).map(f => f.replace(/[\\/]+$/, '')) : []
}

/** The worktrees of one workspace, open or archived: those that lie there, in the order of the index, and those only the index knows. */
async function part(b, folder) {
  const dir = `${b.dir}/${folder}`
  const listed = lines(await textOf(`${dir}/index.md`))
  const there = await foldersIn(dir)
  return [...new Set([...[...listed.keys()], ...there])].map(id => ({ id, dir: `${dir}/${id}`, folder, within: b.name, box: b, there: there.includes(id), listed: listed.has(id), description: listed.get(id) ?? '' }))
}
const everyOne = async b => (await Promise.all(FOLDERS.map(f => part(b, f)))).flat()

export const beside = async b => count((await part(b, OPEN)).filter(w => w.there).length, 'worktree', 'worktrees')

/** What git says about a worktree, or `lost` with the reason when it knows nothing of it. */
async function state(w) {
  try {
    const [top, common] = (await git(`-C "${w.dir}" rev-parse --path-format=absolute --show-toplevel --git-common-dir`)).split(/\r?\n/)
    if (!top.endsWith(`/${w.dir}`)) return { ...w, lost: 'it is no worktree of its own' }
    const [head, ...files] = (await git(`-C "${w.dir}" status --porcelain --branch`)).split(/\r?\n/)
    const branch = /^## (?:No commits yet on )?(.+?)(?:\.\.\.|$)/.exec(head)[1]
    const repo = common.replace(/\/?\.git$/, '')
    return { ...w, top, common, repo, branch: branch.startsWith('HEAD (') ? '' : branch, files: files.filter(Boolean) }
  } catch (e) {
    return { ...w, lost: e.message.split('\n')[1] ?? e.message }
  }
}

const facts = w => (!w.there ? ['its folder is gone'] : w.lost ? [`git cannot read it: ${w.lost}`] : [w.repo.split('/').pop(), w.branch ? `branch ${w.branch}` : 'no branch', w.files.length ? count(w.files.length, 'unsaved file', 'unsaved files') : 'clean'])
const entry = w => `- **${w.id}**${w.description ? ` - ${w.description}` : ''}\n  ${[md.code(address(w)), ...facts(w)].join(' · ')}`
const look = w => (w.there ? state(w) : w)

/** The commands about worktrees. `reading` is what the shared commands offer. */
export function worktrees({ find, chosen, verdict }) {
  /** What an address means: `{ b }` for a whole workspace, `{ b, id }` for one worktree. It may also be a path. */
  function resolve(all, ref) {
    const want = oneLine(ref).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '')
    const at = all.find(b => `/${want}/`.includes(`/${b.dir}/`))
    const [name, ...more] = want.split('/')
    const [b] = at ? [at] : chosen(all, name || ' ')
    const rest = at ? `/${want}/`.split(`/${b.dir}/`)[1].split('/').filter(Boolean) : more
    if (FOLDERS.includes(rest[0])) rest.shift()
    return { b, id: rest[0] }
  }

  async function one(all, ref) {
    const { b, id } = resolve(all, ref)
    if (!id) throw new Error(`${b.name} is a whole workspace. Name one worktree: ${b.name}/<worktree>. See: crunes run workspace worktree list ${b.name}`)
    const w = (await everyOne(b)).find(w => w.id === id)
    if (!w) throw new Error(`${ref}: no worktree in ${b.name} is called ${id}. See: crunes run workspace worktree list ${b.name}`)
    return w
  }

  async function list(parsed) {
    const { all } = await find()
    return (await Promise.all(parsed.address.map(async ref => {
      const { b, id } = resolve(all, ref)
      if (id) throw new Error(`${ref} is one worktree. Read it: crunes run workspace worktree read ${b.name}/${id}`)
      const folder = parsed.archive ? ARCHIVE : OPEN
      const some = await Promise.all((await part(b, folder)).map(look))
      return [`## ${b.name}${parsed.archive ? ', archive' : ''} (${some.length}) · ${b.dir}/${folder}/`, ...(some.length ? some.map(entry) : ['Nothing in it.'])].join('\n')
    }))).join('\n\n')
  }

  async function read(parsed) {
    const { all } = await find()
    return (await Promise.all(parsed.address.map(async ref => {
      const w = await look(await one(all, ref))
      const last = w.top && w.files ? await git(`-C "${w.dir}" log -1 --format="%h %s, %cr"`).catch(() => 'none yet') : ''
      const shown = (w.files ?? []).slice(0, 30)
      return [
        `## ${address(w)}${w.folder === ARCHIVE ? ', archived' : ''}`, w.description, facts(w).join(' · '),
        ...(w.top ? [`Last commit: ${last}`, `Repository: ${w.repo}/`] : []), `Folder: ${w.dir}/`,
        ...(shown.length ? [`Unsaved:\n${shown.map(f => `  ${f}`).join('\n')}${w.files.length > shown.length ? `\n  and ${w.files.length - shown.length} more` : ''}`] : []),
      ].filter(Boolean).join('\n')
    }))).join('\n\n')
  }

  async function search(parsed) {
    const words = [parsed.all ? parsed.workspace : null, ...(parsed.words ?? [])].filter(w => w != null).flatMap(w => String(w).split(/\s+/)).filter(Boolean)
    if (!words.length) throw new Error('Say where and what: crunes run workspace worktree search <workspace> <words...>, or --all <words...> for every workspace.')
    const { all } = await find()
    const some = await Promise.all((await Promise.all((parsed.all ? all : chosen(all, parsed.workspace)).map(everyOne))).flat().map(look))
    const hits = some.filter(w => { const text = [w.id, w.description, ...facts(w)].join('\n').toLowerCase(); return words.every(x => text.includes(x.toLowerCase())) })
    return hits.length ? `## ${hits.length} found\n${hits.map(entry).join('\n')}` : `Nothing holds all of: ${words.join(', ')}`
  }

  /** The folder a worktree goes to, kept out of `git status` around it: git would show every worktree in it as something new. */
  async function ready(b, folder) {
    const dir = `${b.dir}/${folder}`
    if (!(await fs.exists(`${dir}/.gitignore`))) await fs.write(`${dir}/.gitignore`, '/*/\n')
    return dir
  }
  const line = (id, description) => `* [${id}](${id}/)${description ? ` - ${description}` : ''}`
  async function enter(b, folder, id, description) {
    const file = `${b.dir}/${folder}/index.md`
    await fs.write(file, addLine((await textOf(file)) || heading(folder), line(id, description), true))
  }
  async function strike(w) {
    const file = `${w.box.dir}/${w.folder}/index.md`
    if (w.listed) await fs.write(file, removeLine(await fs.read(file), w.id, ''))
  }

  /** Where a new branch begins: where one is told, else where the main line of the repository stands. */
  async function base(repo, from) {
    if (from) return from
    const { stdout } = await shell.exec(`git -C "${repo}" symbolic-ref --short refs/remotes/origin/HEAD`, { throw: false })
    if (stdout.trim()) return stdout.trim()
    for (const name of ['main', 'master']) if (await has(`-C "${repo}" show-ref --verify --quiet "refs/heads/${name}"`)) return name
    return 'HEAD'
  }

  async function create(parsed) {
    const name = oneLine(parsed.name)
    const description = oneLine(parsed.description)
    const branch = oneLine(parsed.branch) || name
    const from = oneLine(parsed.from)
    const repo = parsed.repo ? inside(oneLine(parsed.repo)) : '.'
    const { all } = await find()
    let b
    const missing = []
    if (!all.length) missing.push('a workspace, there is none here yet: crunes run workspace init <name>')
    else if (!parsed.workspace) missing.push('the workspace it goes to, as the first word')
    else try { [b] = chosen(all, parsed.workspace) } catch (e) { missing.push(e.message.replace(/\n- /g, '\n  - ')) }
    if (!/^[a-z0-9][\w.-]*$/i.test(name)) missing.push(name ? `a name of letters, numbers, ".", "_" and "-"; "${name}" is none` : 'a name')
    else if (b && (await everyOne(b)).some(w => w.id.toLowerCase() === name.toLowerCase())) missing.push(`another name: ${b.name}/${name} is there already`)
    if (!description) missing.push('--description, one sentence on what it is for')
    for (const [option, value] of [['--branch', branch], ['--from', from]]) if (value && value !== name && !REF.test(value)) missing.push(`a ${option} git can use; "${value}" is none`)
    if (!repo || /["`$]/.test(repo) || !(await fs.exists(`${repo}/.git`).catch(() => false))) { if (parsed.repo) missing.push(`a --repo that is a repository in this project; "${parsed.repo}" is none`) }
    if (missing.length) throw new Error(`Nothing was made. Still needed:\n${missing.map(m => `- ${m}`).join('\n')}`)

    const known = await has(`-C "${repo}" show-ref --verify --quiet "refs/heads/${branch}"`)
    if (known && from) throw new Error(`Nothing was made. The branch ${branch} is there already, so --from has nothing to do.`)
    // A branch that only the remote has is continued from there; begun anew it would hide its commits.
    const remote = !known && !from && await has(`-C "${repo}" show-ref --verify --quiet "refs/remotes/origin/${branch}"`)
    const start = known ? '' : remote ? `origin/${branch}` : await base(repo, from)

    const dir = `${b.dir}/${OPEN}/${name}`
    const item = { title: name, description, branch, repo }
    await tell('before_create_worktree', dir, item)
    await ready(b, OPEN)
    const up = repo === '.' ? '' : '../'.repeat(repo.split('/').length)
    await git(`-C "${repo}" worktree add ${known ? '' : `-b "${branch}" `}"${up}${dir}" "${known ? branch : start}"`)
    await enter(b, OPEN, name, description)
    const said = `${dir}/\nBranch ${branch}, ${known ? 'which was there already' : `from ${start}`}`
    try { await tell('after_create_worktree', dir, item) } catch (e) { return `${said}\n! ${e.message}` }
    return said
  }

  /** Between the open ones and the archive. git moves it, so that it stays a working worktree with everything unsaved in it. */
  async function move(parsed, away) {
    const { all } = await find()
    const w = await look(await one(all, parsed.address))
    if ((w.folder === ARCHIVE) === away) throw new Error(`${address(w)} ${away ? 'is in the archive already' : 'is not in the archive'}.`)
    if (!w.top) throw new Error(`${address(w)}: ${facts(w)[0]}. It stays where it is.`)
    const folder = away ? ARCHIVE : OPEN
    await ready(w.box, folder)
    await git(`-C "${w.common}" worktree move "${w.top}" "${w.top.slice(0, -`${w.folder}/${w.id}`.length)}${folder}/${w.id}"`)
    await strike(w)
    await enter(w.box, folder, w.id, w.description)
    return `${away ? 'Archived' : 'Restored'}: ${w.box.dir}/${folder}/${w.id}/`
  }

  /** Gone for good, unless something in it is found nowhere else. */
  async function remove(parsed) {
    const { all } = await find()
    const w = await look(await one(all, parsed.address))
    if (!w.there) { await strike(w); return `The folder of ${address(w)} was gone already, now its line is too.` }
    if (!w.top) throw new Error(`${address(w)}: ${facts(w)[0]}. Look at it yourself: ${w.dir}/`)
    const put = `To put it aside with everything in it: crunes run workspace worktree archive ${address(w)}`
    if (w.files.length) throw new Error(`${address(w)} has ${count(w.files.length, 'unsaved file', 'unsaved files')}. ${put}`)
    const loose = Number(await git(`-C "${w.dir}" rev-list --count HEAD --not --branches --tags --remotes`))
    if (loose) throw new Error(`${address(w)} has ${count(loose, 'commit', 'commits')} on no branch. ${put}`)
    await git(`-C "${w.common}" worktree remove "${w.top}"`)
    await strike(w)
    return `Removed: ${address(w)}${w.branch ? `. The branch ${w.branch} stays.` : ''}`
  }

  /** The worktrees a check looks at, and the workspaces that are looked at as a whole. */
  async function scope(parsed, name) {
    if (!parsed.address?.length && !parsed.all) throw new Error(`Say what to check: crunes run workspace worktree ${name} <workspace>, or --all for every workspace.`)
    const { all, problems } = await find()
    const hits = parsed.all ? all.map(b => ({ b })) : parsed.address.map(ref => resolve(all, ref))
    const whole = [...new Set(hits.filter(h => !h.id).map(h => h.b))]
    const single = await Promise.all(hits.filter(h => h.id && !whole.includes(h.b)).map(h => one(all, address({ within: h.b.dir, id: h.id }))))
    const some = await Promise.all([...(await Promise.all(whole.map(everyOne))).flat(), ...single].map(look))
    return { whole, some, problems, checked: `${count(some.length, 'worktree', 'worktrees')}${whole.length ? ` in ${count(whole.length, 'workspace', 'workspaces')}` : ''}` }
  }

  async function broken(parsed) {
    const { some, checked, problems } = await scope(parsed, 'broken')
    const faults = some.flatMap(w => (!w.there ? [`${w.box.dir}/${w.folder}/index.md: a line for ${w.id}, which is not there. Remove it: crunes run workspace worktree remove ${address(w)}`] : w.lost ? [`${w.dir}: ${facts(w)[0]}`] : []))
    return verdict('Broken', faults, `Nothing broken: ${checked}.`, problems)
  }

  async function dead(parsed) {
    const { whole, some, checked, problems } = await scope(parsed, 'dead')
    const faults = []
    for (const b of whole) for (const folder of FOLDERS) {
      if (!b.files.includes(`${folder}/index.md`)) faults.push(`${b.dir}/${folder}: no index.md`)
      else if (!leadsTo(b.index, `${folder}/index.md`)) faults.push(`${b.dir}/index.md: no line for ${folder}/index.md`)
    }
    faults.push(...some.filter(w => w.there).flatMap(w => (!w.listed ? [`${w.dir}: no line in the index.md beside it. Add:\n  ${line(w.id, '<what it is for>')}`] : w.description ? [] : [`${w.dir}: its line does not say what it is for`])))
    return verdict('Dead', faults, `Everything can be found: ${checked}.`, problems)
  }

  return { list, read, search, new: create, archive: p => move(p, true), restore: p => move(p, false), remove, broken, dead }
}
