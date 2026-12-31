import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { templates } from '../src/templates.js'

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const besideThis = path.resolve(pluginDir, '../../../crunes-cli/dist/cli.js')
const cli = fs.existsSync(besideThis) ? besideThis : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
const { runes: { messenger: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('the plugin stands on its own', () => {
  it('says nothing of other plugins it may stand beside', () => {
    for (const f of ['README.md', 'src/templates.js', 'src/index.rune.js', 'src/messages.js', ...fs.readdirSync(path.join(pluginDir, 'docs'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)]) {
      assert.doesNotMatch(fs.readFileSync(path.join(pluginDir, f), 'utf8'), /tracker|notepad|stick(?:y|ies)|\btasks?\b/i, f)
    }
  })

  it('reaches nothing but its own folders and hooks', () => {
    for (const f of fs.readdirSync(path.join(pluginDir, 'src'))) assert.doesNotMatch(fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8'), /toolkit|\b(?:shell|sqlite|http|fetch)\b/, f)
    assert.deepEqual(shipped.vars, { roots: ['**/messengers'], sources: ['.', '~/Desktop', '~/Downloads', '~/AppData/Local/Temp', '/tmp'], hooks: [] })
    assert.deepEqual(shipped.run.permissions.allow, ['fs.glob:${vars:roots}/**', 'fs.read:${vars:roots}/**', 'fs.write:${vars:roots}/**', 'fs.read:${vars:sources}/**', 'fs.glob:${vars:sources}/**::**', 'rune.run:${vars:hooks}'])
  })

  it('shows in its layout the very files it writes', () => {
    const page = fs.readFileSync(path.join(pluginDir, 'docs/specs/layout.md'), 'utf8').replaceAll('\r\n', '\n')
    const named = Object.values(templates.named).map(text => text.replaceAll('<name>', '<messenger>'))
    for (const text of [...Object.values(templates.place), ...named, ...Object.values(templates.item)]) assert.ok(page.includes(`~~~markdown\n${text}~~~`), text)
  })

  it('shares its code with the tracker, letter for letter', () => {
    for (const f of ['items.js', 'commands.js', 'write.js']) assert.equal(fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8'), fs.readFileSync(path.join(pluginDir, '..', 'tracker', 'src', f), 'utf8'), f)
  })
})

describe('messenger rune, with the permissions the plugin ships', () => {
  let cwd
  const at = file => path.join(cwd, file)
  const put = (file, text) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text) }
  const text = file => fs.readFileSync(at(file), 'utf8')
  const all = () => fs.readdirSync(at('.'), { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => f.startsWith('messengers')).sort().map(f => `${f} ${fs.statSync(at(f)).isFile() ? text(f) : ''}`)
  // Failure is `not 0`: crunes ends with 1, and Volta on Windows passes that on as 126.
  const say = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'messenger', ...args], { cwd, encoding: 'utf8', input }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const t = (...args) => say('', ...args)
  const config = (hooks = [], more = {}) => {
    // An installed plugin may always load its own files; here it runs as a project's rune, which needs a grant for that.
    const allow = [...shipped.run.permissions.allow, 'fs.read:./.crunes/messenger/**']
    put('.crunes/config.json', JSON.stringify({ runes: { messenger: { vars: { ...shipped.vars, hooks }, run: { command: '.crunes/messenger/index.rune.js', permissions: { allow } } }, ...more } }))
  }

  before(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'messenger-test-'))
    fs.cpSync(path.join(pluginDir, 'src'), at('.crunes/messenger'), { recursive: true })
    config([])
  })
  after(() => fs.rmSync(cwd, { recursive: true, force: true }))


  const sent = r => { assert.equal(r.failed, false, r.text); return r.text.trim() }
  const folder = address => { const [box, channel, ...m] = address.split('/'); return `messengers/${box}/channels/${channel}/messages/${m.join('/thread/')}` }
  const fine = () => { for (const group of ['channel', 'message']) for (const check of ['broken', 'dead']) { const r = t(group, check, '--all'); assert.equal(r.failed, false, r.text) } }
  let first

  it('opens a channel under its plain name, once', () => {
    assert.equal(t('init', 'app').failed, false)
    assert.match(text('messengers/app/AGENTS.md'), /`@ada` speaks to Ada\.[\s\S]*#messenger\/message\/app\/<channel>\/<message>/)
    const made = say('Two of us work on it.', 'channel', 'new', 'app', 'Export: the yearly one', '--description', 'Work on the export.', '--tags', 'export')
    assert.match(made.text, /^messengers\/app\/channels\/export-the-yearly-one\/\s*$/)
    assert.equal(say('x', 'channel', 'new', 'app', 'Export', '--description', 'x').failed, false)
    assert.match(say('x', 'channel', 'new', 'app', 'export!', '--description', 'x').text, /another title: app\/export is there already/)
    assert.match(say('x', 'channel', 'new', 'app', 'Привіт', '--description', 'x').text, /a letter from a to z/)
    assert.match(t('channel', 'read', 'app/export').text, /Talk settles nothing[\s\S]* · no messages/)
    assert.match(t('message', 'list', 'app/export').text, /^## app\/export \(0\)\s*$/)
    fine()
  })

  const head = (title, who, ...more) => [title, '--description', `About: ${title}`, '--from', who, ...more]

  it('sends messages and answers, each with everything it needs', () => {
    const body = '@ada look at `src/x.js`, "please" $now, and assets/log.txt.'
    put('log.txt', 'nine rows')
    first = sent(say(body, 'message', 'send', 'app/export', ...head('Last row: cut off', 'ben', '--tags', '#Bug, rows', '--asset', 'log.txt: The rows')))
    assert.match(first, /^app\/export\/\d{4}-\d{2}-\d{2}-\d{9}-last-row-cut-off$/)
    assert.equal(text(`${folder(first)}/MESSAGE.md`), `---\ntitle: "Last row: cut off"\ndescription: "About: Last row: cut off"\nfrom: ben\ntags: [bug, rows]\n---\n${body}\n`)
    assert.equal(text(`${folder(first)}/index.md`), '# Files\n\n* [MESSAGE.md](MESSAGE.md) - What was said.\n* [log.txt](assets/log.txt) - The rows\n')
    const answer = sent(say('Yes, mine.', 'message', 'send', first, ...head('Mine', 'ada-two')))
    assert.ok(answer.startsWith(`${first}/`) && answer.endsWith('-mine'))
    sent(say('Watch out.', 'message', 'send', first, ...head('Careful', 'cleo', '--tags', 'bug')))
    assert.match(text(`${folder(first)}/index.md`), /\* \[thread\]\(thread\/\) - The answers\.\n$/)
    fine()

    const list = t('message', 'list', 'app/export').text
    assert.match(list, /## app\/export \(1\)\n\n- \*\*Last row: cut off\*\* - About: Last row: cut off\n  `app\/export\/\S+-last-row-cut-off` · ben · \d{4}-\d{2}-\d{2} \d{2}:\d{2} · #bug #rows · 2 answers · 1 file\s*$/)
    for (const address of [first, `${folder(first)}/MESSAGE.md`]) {
      const whole = t('message', 'read', address).text
      assert.match(whole, /@ada look[\s\S]*Files: `[\s\S]*log\.txt[\s\S]*### Answers \(2\)[\s\S]*\*\*Mine\*\* - About: Mine[\s\S]*\*\*Careful\*\*/, address)
      assert.doesNotMatch(whole, /Yes, mine|Watch out/)
    }
    const only = t('message', 'list', first, '--tag', 'bug').text
    assert.ok(/## Answers to app\/export\/\S+ with #bug \(1\)[\s\S]*Careful/.test(only) && !/\*\*Mine/.test(only), only)
    assert.match(t('message', 'list', 'app/export', '--tag', 'moon').text, /export with #moon \(0\)/)
    const read = t('message', 'read', answer).text
    assert.ok(/\*\*Mine\*\* · ada-two[\s\S]*Yes, mine\./.test(read) && !/@ada look|Answers/.test(read), read)
    assert.match(t('channel', 'list', 'app').text, /Export\*\*[\s\S]*\`app\/export\` · open · 1 message, 2 answers, last \d{4}/)
    assert.doesNotMatch(t('channel', 'read', 'app/export').text, /@ada|Mine/)
    for (const [args, says] of [[['message', 'read', 'app/export'], /is a whole channel\. See what is said in it: crunes run messenger message list app\/export/], [['message', 'read', 'app'], /is a whole messenger/], [['message', 'list', answer], /is an answer/], [['channel', 'read', first], /leads into the messages of app\/export\. Name only the channel/], [['channel', 'archive', first], /Name only the channel/]]) { const r = t(...args); assert.ok(r.failed && says.test(r.text), args.join(' ') + r.text) }
  })

  it('sends nothing when something is missing or the address is wrong', () => {
    const kept = all()
    const answer = `${first}/${fs.readdirSync(at(`${folder(first)}/thread`))[0]}`
    for (const [args, input, says] of [
      [['app/export'], '', /a title[\s\S]*--description[\s\S]*--from, the name[\s\S]*the text/], [['app/export', ...head('x', 'Ben Two')], 'x', /small letters/], [['app/export', ...head('x', '../x')], 'x', /small letters/],
      [['app', ...head('x', 'ben')], 'x', /is a whole messenger/], [['app/moon', ...head('x', 'ben')], 'x', /no channel in app/], [['app/exp', ...head('x', 'ben')], 'x', /no channel in app/],
      [['app/export/last-row', ...head('x', 'ben')], 'x', /no message in app\/export is called that\. See: crunes run messenger message list app\/export/],
      [[answer, ...head('x', 'ben')], 'x', /a thread has no threads\. Answer in the same one: app\/export\/\S+-last-row-cut-off/], [['app/export', ...head('x', 'ben', '--asset', 'nothing.txt')], 'x', /nothing\.txt: is not there/],
    ]) { const r = say(input, 'message', 'send', ...args); assert.ok(r.failed && says.test(r.text), args.join(' ') + r.text) }
    assert.deepEqual(all(), kept)
  })

  it('finds what speaks to a name, and searches through messages', () => {
    sent(say('Not for @ada-two, nor mail@ada.org.', 'message', 'send', 'app/export-the-yearly-one', ...head('Others', 'cleo')))
    sent(say('x', 'message', 'send', first, ...head('Ask @Ada', 'cleo')))
    const forAda = t('message', 'list', 'app', '--for', '@ada').text
    assert.match(forAda, /## app for ada \(2\)[\s\S]*Last row[\s\S]*Ask @Ada/)
    assert.doesNotMatch(forAda, /Others|look at/)
    assert.match(t('message', 'list', 'app/export-the-yearly-one', '--for', 'ada').text, /\(0\)/)
    assert.match(t('message', 'list', 'app', '--for', 'ada', '--last', '1').text, /\(2\)\n\n1 older: --last 2 shows all\.\n\n- \*\*Ask/)
    assert.match(t('message', 'search', 'app', 'yes', 'mine').text, /## 1 found\n- \*\*Mine\*\*/)
    assert.match(t('channel', 'search', 'app', 'yes', 'mine').text, /Nothing holds all of: yes, mine/)
    assert.match(t('message', 'list', 'app').text, /## app \(2\)[\s\S]*Last row[\s\S]*Others/)
    assert.match(t('channel', 'search', '--all', 'two', 'work').text, /## 1 found[\s\S]*app\/export-the-yearly-one/)
  })

  it('shows the last messages of a long channel, and says how many are older', () => {
    const list = `messengers/app/channels/export/messages`
    for (let i = 10; i < 40; i++) { put(`${list}/2020-01-01-0000${i}-old/MESSAGE.md`, `---\ntitle: Number ${i}\ndescription: x\nfrom: ben\ntags: [t${i % 2}]\n---\nx\n`); put(`${list}/2020-01-01-0000${i}-old/index.md`, '* [MESSAGE.md](MESSAGE.md)\n') }
    const talk = t('message', 'list', 'app/export').text
    assert.match(talk, /## app\/export \(31\)\n\n11 older: --last 31 shows all\.\n\n- \*\*Number 21\*\*[\s\S]*Number 39[\s\S]*Last row/)
    assert.doesNotMatch(talk, /Number 20/)
    assert.match(t('message', 'list', 'app/export', '--last', '40').text, /Number 10/)
    assert.match(t('message', 'list', 'app/export', '--tag', 't1', '--last', '2').text, /with #t1 \(15\)\n\n13 older[\s\S]*Number 37[\s\S]*Number 39/)
    assert.match(t('message', 'list', 'app/export', '--last', 'x').text, /takes a number/)
    fs.readdirSync(at(list)).filter(f => f.startsWith('2020')).forEach(f => fs.rmSync(at(`${list}/${f}`), { recursive: true }))
  })

  it('lists messages in the order they were sent, however fast they come', () => {
    const titles = ['Delta', 'Charlie', 'Bravo', 'Alpha']
    for (const title of titles) sent(say('x', 'message', 'send', 'app/export-the-yearly-one', ...head(title, 'ben', '--tags', 'fast')))
    assert.deepEqual([...t('message', 'list', 'app/export-the-yearly-one', '--tag', 'fast').text.matchAll(/^- \*\*(.*?)\*\*/gm)].map(m => m[1]), titles)
  })

  it('loses nothing when several send at the same moment', async () => {
    const before = fs.readdirSync(at(`${folder(first)}/thread`)).length
    const send = from => new Promise(done => { const p = spawn(process.execPath, [cli, '-p', 'run', 'messenger', 'message', 'send', first, `${from} at once`, '--description', 'x', '--from', from], { cwd }); p.on('close', done); p.stdin.end(`From ${from}.`) })
    const names = ['ann', 'bob', 'cem', 'dan', 'eve', 'fay', 'gil', 'hal']
    assert.deepEqual(await Promise.all(names.map(send)), names.map(() => 0))
    const now = fs.readdirSync(at(`${folder(first)}/thread`))
    assert.equal(now.length, before + names.length)
    const said = now.map(f => text(`${folder(first)}/thread/${f}/MESSAGE.md`)).join()
    for (const name of names) assert.match(said, new RegExp(`From ${name}\\.`))
    assert.equal(text(`${folder(first)}/index.md`).match(/thread\//g).length, 1)
    fine()
  })

  it('takes a channel with its messages to the archive and back', () => {
    assert.equal(t('channel', 'archive', 'app/export').failed, false)
    assert.match(say('x', 'message', 'send', 'app/export', ...head('x', 'ben')).text, /is archived\. Open it again first/)
    assert.match(say('x', 'channel', 'new', 'app', 'Export', '--description', 'x').text, /is there already/)
    assert.match(t('channel', 'read', 'app/export').text, /status: done/)
    assert.match(t('message', 'list', 'app/export').text, /Last row/)
    assert.match(t('message', 'search', 'app', 'yes', 'mine').text, /1 found/)
    assert.equal(t('channel', 'restore', 'app/export').failed, false)
    fine()
  })

  it('finds what people get wrong by hand', () => {
    put(`${folder(first)}/MESSAGE.md`, 'No header, see assets/gone.png.\n')
    put('messengers/app/channels/export/messages/2020-01-01-000000-eve/index.md', '# Files\n')
    put(`${folder(first)}/loose.txt`, 'x')
    const dead = t('message', 'dead', 'app/export'), broken = t('message', 'broken', 'app/export')
    assert.deepEqual([dead.failed, broken.failed], [true, true])
    for (const says of [/-cut-off: no title/, /-cut-off: no from/, /-eve: a folder without MESSAGE\.md/, /-cut-off: loose\.txt has no line/]) assert.match(dead.text, says)
    assert.match(broken.text, /-cut-off\/MESSAGE\.md: names assets\/gone\.png, which is not there/)
    const one = t('message', 'dead', first).text
    assert.ok(/no title/.test(one) && !/-eve/.test(one), one)
    assert.equal(t('channel', 'dead', 'app/export').failed, false)
    assert.doesNotMatch(t('message', 'list', 'app/export').text, /eve/)
    assert.equal(t('message', 'dead', 'app/export-the-yearly-one').failed, false)
  })
})
