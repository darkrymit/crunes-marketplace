import { fs, md, stdin } from '@utils'
import { parseItem, brokenNames, itemFaults, leadsTo, addLine, extraFiles, folderName, header, matches, titleWords } from './items.js'
import { templates } from './templates.js'
import { tell } from './write.js'

const MAIN = 'COMMENT.md'
const OPEN = 'comments'
const ARCHIVE = 'comments-archive'
const INDEX = '# Files\n\n* [COMMENT.md](COMMENT.md) - What was said.\n'
const LINES = { [OPEN]: '* [comments](comments/) - What was said about it, oldest first.', [ARCHIVE]: '* [comments-archive](comments-archive/) - What was said and is settled.' }
const THREAD = '* [thread](thread/) - The answers.'
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SHOWN = 20
const PARTS = [MAIN, 'index.md', 'assets', 'references']

const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
const under = (files, dir) => files.filter(f => f.startsWith(`${dir}/`)).map(f => f.slice(dir.length + 1))
const time = id => id.replace(/^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2}).*$/, '$1 $2:$3')
const task = s => `${s.within}/${s.id}`

/** The words of a title that go into the folder of a comment. Few, because an answer lies deep and some programs on Windows stop at 260 characters. */
export const fewWords = title => {
  let short = ''
  for (const w of titleWords(title).split('-')) { if (short && short.length + w.length >= 24) break; short += `${short && ' '}${w.slice(0, 24)}` }
  return short
}

/** Whether a text speaks to somebody: `@ada`, and neither `@ada-two` nor `mail@ada`. */
const speaksTo = (text, name) => new RegExp(`(?<![\\w@./-])@${name}(?![\\w-])`, 'i').test(text)

/** The comments that lie in a folder of a task, oldest first, and folders that are none. A comment is there once its COMMENT.md is, which is written last. */
function inFolder(s, folder, address) {
  const files = under(s.files, folder)
  const ids = [...new Set(files.filter(f => f.includes('/')).map(f => f.split('/')[0]))].sort()
  const all = ids.map(id => ({ id, address: `${address}/${id}`, dir: `${s.dir}/${folder}/${id}`, folder: `${folder}/${id}`, archived: folder.split('/')[0] === ARCHIVE, files: under(files, id) }))
  return { comments: all.filter(c => c.files.includes(MAIN)), other: all.filter(c => !c.files.includes(MAIN)) }
}
const commentsOf = (s, folder = OPEN) => inFolder(s, folder, task(s))
const answersOf = (s, c) => inFolder(s, `${c.folder}/thread`, c.address)
const withAnswers = (s, comments) => comments.flatMap(c => [c, ...answersOf(s, c).comments])
const everyComment = s => [OPEN, ARCHIVE].flatMap(folder => withAnswers(s, commentsOf(s, folder).comments))

const load = async c => ({ ...c, ...parseItem(await fs.read(`${c.dir}/${MAIN}`)) })
const own = c => extraFiles(c.files, MAIN).filter(f => !f.startsWith('thread/'))
const facts = (c, more = []) => [c.from || 'nobody', time(c.id), ...(c.archived ? ['archived'] : []), ...more].join(' · ')

/** A comment where it is listed: enough to see whether it is worth reading. */
function entry(s, c) {
  const answers = answersOf(s, c).comments.length
  const files = own(c).length
  const more = [...(answers ? [count(answers, 'answer', 'answers')] : []), ...(files ? [count(files, 'file', 'files')] : [])]
  return `- **${c.title || c.id}**${c.description ? ` - ${c.description}` : ''}\n  ${md.code(c.address)} · ${facts(c, more)}`
}

function one(comments, id, where) {
  const c = comments.find(c => c.id === id)
  if (!c) throw new Error(`${where}/${id}: no comment on ${where} is called that. See: crunes run tracker comment list ${where}`)
  return c
}

/** What the end of an address means: `{}` for the task itself, `{ c }` for a comment, `{ c, answer }` for an answer to it. */
function locate(s, rest) {
  const [first, second] = rest.filter(p => ![OPEN, ARCHIVE, 'thread'].includes(p))
  if (!first || first === 'TASK.md' || PARTS.includes(first)) return {}
  const c = one([OPEN, ARCHIVE].flatMap(folder => commentsOf(s, folder).comments), first, task(s))
  return !second || PARTS.includes(second) ? { c } : { c, answer: one(answersOf(s, c).comments, second, c.address) }
}

/** What the shared commands say about the comments of a task. */
export const about = {
  inner: OPEN,

  more(s) {
    const open = commentsOf(s).comments.length
    const archived = commentsOf(s, ARCHIVE).comments.length
    if (!open && !archived) return ''
    const last = everyComment(s).map(c => c.id).sort().at(-1)
    return ` · ${[...(open ? [count(open, 'comment', 'comments')] : []), ...(archived ? [`${open ? '' : 'comments: '}${archived} archived`] : [])].join(', ')}, last ${time(last)}`
  },
}

/** The commands about comments. `reading` is what the shared commands offer, `bring` takes files along. */
export function commenting({ find, resolved, searching, scope, verdict }, bring) {
  /** The last ones of some comments, below a heading that says how many there are. `found` is `{ s, c }`: the task and the comment. */
  async function listed(found, heading, { last, name }) {
    const loaded = await Promise.all(found.map(async ({ s, c }) => ({ s, c: await load(c) })))
    const wanted = loaded.filter(({ c }) => !name || speaksTo(`${c.title}\n${c.description}\n${c.body}`, name)).sort((x, y) => (x.c.id < y.c.id ? -1 : 1))
    const shown = wanted.slice(-(last ?? SHOWN))
    return [
      `${heading}${name ? ` for ${name}` : ''} (${wanted.length})`,
      ...(wanted.length > shown.length ? [`${wanted.length - shown.length} older: --last ${wanted.length} shows all.`] : []),
      ...(shown.length ? [shown.map(({ s, c }) => entry(s, c)).join('\n')] : []),
    ].join('\n\n')
  }

  async function list(parsed) {
    const { last, for: who, archive } = parsed
    if (last !== undefined && !/^[1-9]\d*$/.test(last)) throw new Error(`--last takes a number, not "${last}".`)
    const name = who === undefined ? '' : String(who).trim().replace(/^@/, '')
    if (who !== undefined && !NAME.test(name)) throw new Error(`--for takes a name of small letters, numbers and "-", not "${who}".`)
    const { all, problems } = await find()
    const lists = resolved(all, parsed.address, problems, true).map(({ b, s, rest }) => {
      const { c, answer } = s ? locate(s, rest) : {}
      if (answer) throw new Error(`${answer.address} is an answer, and a thread has no threads. Read it: crunes run tracker comment read ${answer.address}`)
      const from = s => {
        if (c) return answersOf(s, c).comments
        const { comments } = commentsOf(s, archive ? ARCHIVE : OPEN)
        return name ? withAnswers(s, comments) : comments
      }
      const found = (s ? [s] : b.parts[0].items).flatMap(s => from(s).map(c => ({ s, c })))
      return listed(found, `## ${c ? `Answers to ${c.address}` : `${archive ? 'Archived comments' : 'Comments'} on ${s ? task(s) : b.name}`}`, { last, name })
    })
    return (await Promise.all(lists)).join('\n\n')
  }

  async function read(parsed) {
    const { all, problems } = await find()
    const texts = resolved(all, parsed.address, problems, true).map(async ({ b, s, rest }) => {
      const { c, answer } = s ? locate(s, rest) : {}
      if (!c) { const at = s ? task(s) : b.name; throw new Error(`${at} is a whole ${s ? 'task' : 'tracker'}. See what was said: crunes run tracker comment list ${at}`) }
      const x = await load(answer ?? c)
      const files = own(x)
      const answers = answer ? [] : answersOf(s, c).comments
      return [
        `## ${x.address}`, `**${x.title || x.id}** · ${facts(x)}${x.description ? `\n${x.description}` : ''}`, x.body,
        ...(files.length ? [`Files: ${files.map(f => md.code(`${x.dir}/${f}`)).join(', ')}`] : []),
        ...(answers.length ? [await listed(answers.map(c => ({ s, c })), '### Answers', { last: answers.length })] : []),
      ].join('\n\n')
    })
    return (await Promise.all(texts)).join('\n\n')
  }

  /** The comments that hold all the words, archived ones and those of closed tasks included, below what the search in the tasks says. */
  const searchToo = inTasks => async parsed => {
    const tasks = await inTasks(parsed)
    const found = []
    await searching(parsed, 'task', async (s, words) => {
      const comments = await Promise.all(everyComment(s).map(load))
      found.push(...comments.filter(c => matches({ ...c, tags: [c.from ?? ''] }, words)).map(c => entry(s, c)))
      return []
    })
    if (!found.length) return tasks
    return [tasks.replace(/^Nothing holds all of:.*\s*/, ''), `## ${found.length} found in comments\n${found.join('\n')}`].filter(Boolean).join('\n\n')
  }

  /** Gives the index in a folder the line for something new in it. It is read again, because somebody may have changed it since. */
  async function lead({ dir, files }, begin, folder, line) {
    const index = files.includes('index.md') ? await fs.read(`${dir}/index.md`) : begin
    if (!leadsTo(index, folder)) await fs.write(`${dir}/index.md`, addLine(index, line))
  }
  const leadFromTask = (s, folder) => lead(s, templates.item['index.md'], folder, LINES[folder])

  /** One comment on a task, or as an answer into the thread of a comment. */
  async function create(parsed) {
    const { all, problems } = await find()
    const [{ s, rest }] = resolved(all, parsed.address, problems, true)
    if (!s) throw new Error(`${parsed.address} is a whole tracker. Name one task: ${parsed.address}/<task>`)
    const { c, answer } = locate(s, rest)
    if (answer) throw new Error(`${answer.address} is an answer already, and a thread has no threads. Answer in the same one: ${c.address}`)
    if (s.archived) throw new Error(`${task(s)} is archived. Open it again first: crunes run tracker task restore ${task(s)}`)
    if (c?.archived) throw new Error(`${c.address} is archived. Open it again first: crunes run tracker comment restore ${c.address}`)

    const comment = { title: oneLine(parsed.title), description: oneLine(parsed.description), from: oneLine(parsed.from), tags: [] }
    const body = ((await stdin.read()) ?? '').replace(/\r\n/g, '\n').trim()
    const { copies, folders, list, wrong } = await bring(parsed, [MAIN, 'index.md'], INDEX)
    const missing = [
      ...(comment.title ? [] : ['a title']),
      ...(comment.description ? [] : ['--description, one sentence']),
      ...(!comment.from ? ['--from, the name of who writes it'] : NAME.test(comment.from) ? [] : [`a --from of small letters, numbers and "-"; "${comment.from}" is none`]),
      ...(body ? [] : ['the text, on standard input: … <<\'END\'']),
      ...wrong,
    ]
    if (missing.length) throw new Error(`Nothing was written. Still needed:\n${missing.map(m => `- ${m}`).join('\n')}`)

    const id = folderName(new Date(), fewWords(comment.title), c ? 'answer' : 'comment')
    const dir = `${c ? `${c.dir}/thread` : `${s.dir}/${OPEN}`}/${id}`
    await tell('before_create_comment', dir, comment)
    try {
      for (const f of copies) await fs.copy(f.from, `${dir}/${f.to}`)
      for (const f of folders) await fs.mkdir(`${dir}/${f}`)
      await fs.write(`${dir}/index.md`, list)
      if (c) await lead(c, INDEX, 'thread', THREAD)
      else await leadFromTask(s, OPEN)
      await fs.write(`${dir}/${MAIN}`, `${header(comment, 'from')}${body}\n`)
    } catch (e) {
      await fs.remove(dir, { recursive: true })
      throw new Error(`Nothing was written: ${e.message}`)
    }
    const address = `${c ? c.address : task(s)}/${id}`
    try { await tell('after_create_comment', dir, comment) } catch (e) { return `${address}\n! ${e.message}` }
    return address
  }

  /** Puts a comment with its thread away as settled, or takes it out again. Its text stays as it is. */
  const move = away => async parsed => {
    const { all, problems } = await find()
    const [{ s, rest }] = resolved(all, parsed.address, problems, true)
    const { c, answer } = s ? locate(s, rest) : {}
    if (!c) throw new Error(`${parsed.address} is a whole ${s ? 'task' : 'tracker'}. Name one comment: <tracker>/<task>/<comment>`)
    if (answer) throw new Error(`${answer.address} is an answer, and stays with its comment. Name that one: ${c.address}`)
    if (c.archived === away) throw new Error(`${c.address} ${away ? 'is in the archive already' : 'is not in the archive'}.`)
    const folder = away ? ARCHIVE : OPEN
    const dir = `${s.dir}/${folder}/${c.id}`
    await leadFromTask(s, folder)
    await fs.move(c.dir, dir)
    return `${away ? 'Archived' : 'Open again'}: ${dir}/`
  }

  /** What is wrong with the comments of the tasks an address means, for `broken` and `dead` of the tasks. Says nothing where there are none. */
  const checking = name => async parsed => {
    const { looked, problems } = await scope(parsed, name)
    const faults = []
    let checked = 0
    for (const s of looked.flatMap(b => b.parts.flatMap(p => p.items))) {
      const all = everyComment(s)
      checked += all.length
      if (name === 'dead') {
        const other = [...[OPEN, ARCHIVE].flatMap(folder => commentsOf(s, folder).other), ...all.flatMap(c => answersOf(s, c).other)]
        faults.push(...other.map(c => `${c.dir}: a folder without ${MAIN}`))
      }
      for (const c of await Promise.all(all.map(load))) {
        const list = c.files.includes('index.md') ? await fs.read(`${c.dir}/index.md`) : ''
        if (name === 'broken') faults.push(...[[MAIN, c.body], ['index.md', list]].flatMap(([f, text]) => brokenNames(text, c.files).map(x => `${c.dir}/${f}: names ${x}`)))
        else faults.push(...[...(c.from ? [] : ['no from']), ...itemFaults({ ...c, list, status: 'x' })].map(f => `${c.dir}: ${f}`))
      }
    }
    if (!checked && !faults.length) return ''
    return verdict(name === 'broken' ? 'Broken in comments' : 'Dead in comments', faults, `Comments are fine too: ${count(checked, 'comment', 'comments')}.`, problems)
  }

  return { list, read, new: create, archive: move(true), restore: move(false), searchToo, broken: checking('broken'), dead: checking('dead') }
}
