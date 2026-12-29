import { fs, md, stdin } from '@utils'
import { parseItem, brokenNames, itemFaults, leadsTo, matches, addLine, extraFiles, folderName, header, cleanTag } from './items.js'

const MAIN = 'MESSAGE.md'
const INDEX = '# Files\n\n* [MESSAGE.md](MESSAGE.md) - What was said.\n'
const THREAD = '* [thread](thread/) - The answers.'
const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SHOWN = 20

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
const under = (files, dir) => files.filter(f => f.startsWith(`${dir}/`)).map(f => f.slice(dir.length + 1))

const time = id => id.replace(/^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2}).*$/, '$1 $2:$3')

function number(last) {
  if (!/^[1-9]\d*$/.test(last)) throw new Error(`--last takes a number, not "${last}".`)
  return Number(last)
}

/** Whether a text speaks to somebody: `@ada`, and neither `@ada-two` nor `mail@ada`. */
const speaksTo = (text, name) => new RegExp(`(?<![\\w@./-])@${name}(?![\\w-])`, 'i').test(text)

/** The messages that lie in a folder of a channel, oldest first, and folders without one. */
function inFolder(s, folder, address) {
  const files = under(s.files, folder)
  const ids = [...new Set(files.filter(f => f.includes('/')).map(f => f.split('/')[0]))].sort()
  const all = ids.map(id => ({ id, address: `${address}/${id}`, dir: `${s.dir}/${folder}/${id}`, folder: `${folder}/${id}`, files: under(files, id) }))
  return { messages: all.filter(m => m.files.includes(MAIN)), other: all.filter(m => !m.files.includes(MAIN)) }
}
const channel = s => `${s.within}/${s.id}`
const messagesOf = s => inFolder(s, 'messages', channel(s))
const answersOf = (s, m) => inFolder(s, `${m.folder}/thread`, m.address)
const everyMessage = s => messagesOf(s).messages.flatMap(m => [m, ...answersOf(s, m).messages])

const load = async m => ({ ...m, ...parseItem(await fs.read(`${m.dir}/${MAIN}`)) })
const loadAll = messages => Promise.all(messages.map(load))

const own = m => extraFiles(m.files, MAIN).filter(f => !f.startsWith('thread/'))

const about = (m, more = []) => [m.from || 'nobody', time(m.id), m.tags.length ? `#${m.tags.join(' #')}` : '', ...more].filter(Boolean).join(' · ')

/** A message where it is listed: enough to see whether it is worth reading. */
function entry(s, m) {
  const answers = answersOf(s, m).messages.length
  const files = own(m).length
  const more = [answers ? count(answers, 'answer', 'answers') : '', files ? count(files, 'file', 'files') : '']
  return `- **${m.title || m.id}**${m.description ? ` - ${m.description}` : ''}\n  ${md.code(m.address)} · ${about(m, more)}`
}

/** The last ones of a list, those with a tag if one is given, below a heading that says how many there are. */
async function listed(s, messages, heading, { tag, last }) {
  const wanted = cleanTag(tag)
  const n = last === undefined ? SHOWN : number(last)
  const all = wanted ? (await loadAll(messages)).filter(m => m.tags.includes(wanted)) : messages
  const some = wanted ? all.slice(-n) : await loadAll(all.slice(-n))
  const older = all.length - some.length
  return [`### ${heading}${wanted ? ` with #${wanted}` : ''} (${all.length})`, ...(older ? [`${older} older: --last ${all.length} shows all.`] : []), ...(some.length ? [some.map(m => entry(s, m)).join('\n')] : [])]
}

function one(messages, id, where) {
  const m = messages.find(m => m.id === id)
  if (!m) throw new Error(`${where}/${id}: no message in ${where} is called that. See: crunes run messenger read ${where}`)
  return m
}

/** The message an address means after its channel, `[<message>]` or `[<message>, <answer>]`, also as the end of a path. */
function locate(s, rest) {
  const end = rest.findIndex(p => ['assets', 'references', MAIN, 'index.md'].includes(p))
  const [first, second] = (end < 0 ? rest : rest.slice(0, end)).filter(p => p !== 'messages' && p !== 'thread')
  if (!first) return {}
  const m = one(messagesOf(s).messages, first, channel(s))
  return second ? { m, answer: one(answersOf(s, m).messages, second, m.address) } : { m }
}

/** What the shared commands need to know about the messages of a channel. */
export const inside = {
  inner: 'messages',

  more(s) {
    const all = everyMessage(s)
    const answers = all.length - messagesOf(s).messages.length
    return all.length ? ` · ${count(all.length - answers, 'message', 'messages')}${answers ? `, ${count(answers, 'answer', 'answers')}` : ''}, last ${time(all.map(m => m.id).sort().at(-1))}` : ' · no messages'
  },

  async show(s, rest, parsed, text) {
    const { m, answer } = locate(s, rest)
    if (!m) return [text, ...await listed(s, messagesOf(s).messages, 'Messages', parsed)].join('\n\n')
    const x = await load(answer ?? m)
    const files = own(x)
    return [
      `## ${x.address}`, `**${x.title || x.id}** · ${about(x)}${x.description ? `\n${x.description}` : ''}`, x.body,
      ...(files.length ? [`Files: ${files.map(f => md.code(`${x.dir}/${f}`)).join(', ')}`] : []),
      ...(answer ? [] : await listed(s, answersOf(s, m).messages, 'Answers', parsed)),
    ].join('\n\n')
  },

  async within(s, words) {
    return (await loadAll(everyMessage(s))).filter(m => matches({ ...m, tags: [...m.tags, m.from] }, words)).map(m => entry(s, m))
  },

  async faults(s) {
    const broken = []
    const dead = []
    const { messages, other } = messagesOf(s)
    const threads = messages.map(m => answersOf(s, m))
    dead.push(...[...other, ...threads.flatMap(t => t.other)].map(m => `${m.dir}: a folder without ${MAIN}`))
    for (const m of await loadAll([...messages, ...threads.flatMap(t => t.messages)])) {
      const list = m.files.includes('index.md') ? await fs.read(`${m.dir}/index.md`) : ''
      broken.push(...[[MAIN, m.body], ['index.md', list]].flatMap(([f, text]) => brokenNames(text, m.files).map(x => `${m.dir}/${f}: names ${x}`)))
      const missing = itemFaults({ ...m, list, status: 'x' })
      dead.push(...[...(m.from ? [] : ['no from']), ...missing].map(f => `${m.dir}: ${f}`))
    }
    return { broken, dead }
  },
}

/** The commands that only a messenger has. `reader` and `writer` are the shared ones. */
export function messaging({ find, resolved, read }, { bring }) {
  /** One message into a channel, or as an answer into the thread of a message. */
  async function send(parsed) {
    const { all, problems } = await find()
    const [{ s, rest }] = resolved(all, parsed.address, problems)
    if (!s) throw new Error(`${parsed.address} is a whole messenger. Name a channel: ${parsed.address}/<channel>`)
    if (s.archived) throw new Error(`${channel(s)} is archived. Open it again first: crunes run messenger restore ${channel(s)}`)
    const { m, answer } = locate(s, rest)
    if (answer) throw new Error(`${answer.address} is an answer already, and a thread has no threads. Answer in the same one: ${m.address}`)

    const from = oneLine(parsed.from)
    const message = { title: oneLine(parsed.title), description: oneLine(parsed.description), from, tags: [].concat(parsed.tags ?? []).flatMap(t => String(t).split(',')).map(cleanTag).filter(Boolean) }
    const body = ((await stdin.read()) ?? '').replace(/\r\n/g, '\n').trim()
    const { copies, folders, list, wrong } = await bring(parsed, [MAIN, 'index.md'], INDEX)
    const missing = [
      ...(message.title ? [] : ['a title']),
      ...(message.description ? [] : ['--description, one sentence']),
      ...(!from ? ['--from, the name of who sends it'] : NAME.test(from) ? [] : [`a --from of small letters, numbers and "-"; "${from}" is none`]),
      ...(body ? [] : ['the text, on standard input: … <<\'END\'']),
      ...wrong,
    ]
    if (missing.length) throw new Error(`Nothing was sent. Still needed:\n${missing.map(x => `- ${x}`).join('\n')}`)

    const into = m ? `${m.dir}/thread` : `${s.dir}/messages`
    const wanted = folderName(new Date(), message.title, 'message')
    let id = wanted
    // Made aside, where nobody looks, and then moved: a move fails when the name is taken, so two that are sent at once never share a folder.
    const dir = `${into}/.${crypto.randomUUID()}`
    try {
      for (const c of copies) await fs.copy(c.from, `${dir}/${c.to}`)
      for (const f of folders) await fs.mkdir(`${dir}/${f}`)
      await fs.write(`${dir}/index.md`, list)
      if (m) {
        const index = m.files.includes('index.md') ? await fs.read(`${m.dir}/index.md`) : INDEX
        if (!leadsTo(index, 'thread')) await fs.write(`${m.dir}/index.md`, addLine(index, THREAD))
      }
      await fs.write(`${dir}/${MAIN}`, `${header(message, 'from')}${body}\n`)
      for (let n = 2; ; n++) {
        try { await fs.move(dir, `${into}/${id}`); break } catch (e) {
          if (!(await fs.exists(`${into}/${id}`))) throw e
          id = `${wanted}-${n}`
        }
      }
    } catch (e) {
      await fs.remove(dir, { recursive: true })
      throw new Error(`Nothing was sent: ${e.message}`)
    }
    return `${m ? m.address : channel(s)}/${id}`
  }

  /** Everything that speaks to one name, in whole messengers or in single channels. */
  async function readFor(parsed) {
    const name = String(parsed.for).trim().replace(/^@/, '')
    if (!NAME.test(name)) throw new Error(`--for takes a name of small letters, numbers and "-", not "${parsed.for}".`)
    const { all, problems } = await find()
    const channels = [...new Set(resolved(all, parsed.address, problems).flatMap(({ b, s }) => (s ? [s] : b.parts[0].items)))]
    const found = (await Promise.all(channels.map(async s => (await loadAll(everyMessage(s))).filter(m => speaksTo(`${m.title}\n${m.description}\n${m.body}`, name)).map(m => ({ s, m }))))).flat()
    found.sort((x, y) => (x.m.id < y.m.id ? -1 : 1))
    const some = parsed.last === undefined ? found : found.slice(-number(parsed.last))
    return [`## For ${name} (${found.length})`, ...(some.length ? [some.map(({ s, m }) => entry(s, m)).join('\n')] : [])].join('\n\n')
  }

  return { send, read: parsed => (parsed.for ? readFor(parsed) : read(parsed)) }
}
