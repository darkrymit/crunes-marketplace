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

/** The messages that lie in a folder of a channel, oldest first, and folders without one. A message is there once its MESSAGE.md is, which is written last. */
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

const facts = (m, more = []) => [m.from || 'nobody', time(m.id), m.tags.length ? `#${m.tags.join(' #')}` : '', ...more].filter(Boolean).join(' · ')

/** A message where it is listed: enough to see whether it is worth reading. */
function entry(s, m) {
  const answers = answersOf(s, m).messages.length
  const files = own(m).length
  const more = [answers ? count(answers, 'answer', 'answers') : '', files ? count(files, 'file', 'files') : '']
  return `- **${m.title || m.id}**${m.description ? ` - ${m.description}` : ''}\n  ${md.code(m.address)} · ${facts(m, more)}`
}

/** The last ones of some messages, below a heading that says how many there are. `found` is `{ s, m }`: the channel and the message. */
async function listed(found, heading, { tag, last, for: who }) {
  const wanted = cleanTag(tag)
  const n = last === undefined ? SHOWN : number(last)
  const name = who === undefined ? '' : String(who).trim().replace(/^@/, '')
  if (who !== undefined && !NAME.test(name)) throw new Error(`--for takes a name of small letters, numbers and "-", not "${who}".`)
  const loaded = some => Promise.all(some.map(async ({ s, m }) => ({ s, m: await load(m) })))
  const all = wanted || name ? (await loaded(found)).filter(({ m }) => (!wanted || m.tags.includes(wanted)) && (!name || speaksTo(`${m.title}\n${m.description}\n${m.body}`, name))) : found
  const some = wanted || name ? all.slice(-n) : await loaded(all.slice(-n))
  const older = all.length - some.length
  return [`${heading}${wanted ? ` with #${wanted}` : ''}${name ? ` for ${name}` : ''} (${all.length})`, ...(older ? [`${older} older: --last ${all.length} shows all.`] : []), ...(some.length ? [some.map(({ s, m }) => entry(s, m)).join('\n')] : [])].join('\n\n')
}

function one(messages, id, where) {
  const m = messages.find(m => m.id === id)
  if (!m) throw new Error(`${where}/${id}: no message in ${where} is called that. See: crunes run messenger message list ${where}`)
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

/** What the shared commands say about the messages of a channel. */
export const about = {
  inner: 'messages',

  more(s) {
    const all = everyMessage(s)
    const answers = all.length - messagesOf(s).messages.length
    return all.length ? ` · ${count(all.length - answers, 'message', 'messages')}${answers ? `, ${count(answers, 'answer', 'answers')}` : ''}, last ${time(all.map(m => m.id).sort().at(-1))}` : ' · no messages'
  },
}

/** The commands about messages. `reading` is what the shared commands offer, `bring` takes files along. */
export function messaging({ find, resolved, searching, scope, verdict }, bring) {
  async function list(parsed) {
    const { all, problems } = await find()
    const lists = await Promise.all(resolved(all, parsed.address, problems, true).map(({ b, s, rest }) => {
      const { m, answer } = s ? locate(s, rest) : {}
      if (answer) throw new Error(`${answer.address} is an answer, and a thread has no threads. Read it: crunes run messenger message read ${answer.address}`)
      const from = s => (m ? answersOf(s, m).messages : parsed.for ? everyMessage(s) : messagesOf(s).messages)
      const found = (s ? [s] : b.parts[0].items).flatMap(s => from(s).map(m => ({ s, m }))).sort((x, y) => (x.m.id < y.m.id ? -1 : 1))
      return listed(found, `## ${m ? `Answers to ${m.address}` : s ? channel(s) : b.name}`, parsed)
    }))
    return lists.join('\n\n')
  }

  async function read(parsed) {
    const { all, problems } = await find()
    const texts = await Promise.all(resolved(all, parsed.address, problems, true).map(async ({ b, s, rest }) => {
      const { m, answer } = s ? locate(s, rest) : {}
      if (!m) { const at = s ? channel(s) : b.name; throw new Error(`${at} is a whole ${s ? 'channel' : 'messenger'}. See what is said in it: crunes run messenger message list ${at}`) }
      const x = await load(answer ?? m)
      const files = own(x)
      return [
        `## ${x.address}`, `**${x.title || x.id}** · ${facts(x)}${x.description ? `\n${x.description}` : ''}`, x.body,
        ...(files.length ? [`Files: ${files.map(f => md.code(`${x.dir}/${f}`)).join(', ')}`] : []),
        ...(answer ? [] : [await listed(answersOf(s, m).messages.map(m => ({ s, m })), '### Answers', {})]),
      ].join('\n\n')
    }))
    return texts.join('\n\n')
  }

  const search = parsed => searching(parsed, 'message', async (s, words) => (await loadAll(everyMessage(s))).filter(m => matches({ ...m, tags: [...m.tags, m.from] }, words)).map(m => entry(s, m)))

  /** `{ broken, dead }` of the messages an address means: those of a messenger or a channel, or one with its answers. */
  async function check(parsed, name) {
    const { hits, looked, problems } = await scope(parsed, name, 'message', true)
    const found = { broken: [], dead: [] }
    let checked = 0
    for (const b of looked) for (const s of b.parts.flatMap(p => p.items)) {
      const asked = b.whole ? [{}] : hits.filter(h => h.s === s).map(h => locate(s, h.rest))
      const { messages, other } = messagesOf(s)
      const threads = messages.map(m => answersOf(s, m))
      const whole = asked.some(({ m }) => !m)
      const wanted = whole ? [...messages, ...threads.flatMap(t => t.messages)] : asked.flatMap(({ m, answer }) => (answer ? [answer] : [m, ...answersOf(s, m).messages]))
      if (whole) found.dead.push(...[...other, ...threads.flatMap(t => t.other)].map(m => `${m.dir}: a folder without ${MAIN}`))
      checked += wanted.length
      for (const m of await loadAll(wanted)) {
        const list = m.files.includes('index.md') ? await fs.read(`${m.dir}/index.md`) : ''
        found.broken.push(...[[MAIN, m.body], ['index.md', list]].flatMap(([f, text]) => brokenNames(text, m.files).map(x => `${m.dir}/${f}: names ${x}`)))
        found.dead.push(...[...(m.from ? [] : ['no from']), ...itemFaults({ ...m, list, status: 'x' })].map(f => `${m.dir}: ${f}`))
      }
    }
    return { faults: found[name], checked: count(checked, 'message', 'messages'), problems }
  }

  async function broken(parsed) {
    const { faults, checked, problems } = await check(parsed, 'broken')
    return verdict('Broken', faults, `Nothing broken: ${checked}.`, problems)
  }

  async function dead(parsed) {
    const { faults, checked, problems } = await check(parsed, 'dead')
    return verdict('Dead', faults, `Everything can be found: ${checked}.`, problems)
  }

  /** One message into a channel, or as an answer into the thread of a message. */
  async function send(parsed) {
    const { all, problems } = await find()
    const [{ s, rest }] = resolved(all, parsed.address, problems, true)
    if (!s) throw new Error(`${parsed.address} is a whole messenger. Name a channel: ${parsed.address}/<channel>`)
    if (s.archived) throw new Error(`${channel(s)} is archived. Open it again first: crunes run messenger channel restore ${channel(s)}`)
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
    const id = folderName(new Date(), message.title, 'message')
    const dir = `${into}/${id}`
    try {
      for (const c of copies) await fs.copy(c.from, `${dir}/${c.to}`)
      for (const f of folders) await fs.mkdir(`${dir}/${f}`)
      await fs.write(`${dir}/index.md`, list)
      if (m) {
        const index = m.files.includes('index.md') ? await fs.read(`${m.dir}/index.md`) : INDEX
        if (!leadsTo(index, 'thread')) await fs.write(`${m.dir}/index.md`, addLine(index, THREAD))
      }
      await fs.write(`${dir}/${MAIN}`, `${header(message, 'from')}${body}\n`)
    } catch (e) {
      await fs.remove(dir, { recursive: true })
      throw new Error(`Nothing was sent: ${e.message}`)
    }
    return `${m ? m.address : channel(s)}/${id}`
  }

  return { list, read, search, send, broken, dead }
}
