import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const besideThis = path.resolve(pluginDir, '../../../crunes-cli/dist/cli.js')
const cli = fs.existsSync(besideThis) ? besideThis : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
const { runes: { tracker: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('comments on tasks, with the permissions the plugin ships', () => {
  let cwd, parcels, icons, first
  const at = file => path.join(cwd, file)
  const put = (file, text) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text) }
  const text = file => fs.readFileSync(at(file), 'utf8')
  const all = () => fs.readdirSync(at('trackers'), { recursive: true }).map(String).sort().map(f => `${f} ${fs.statSync(at(`trackers/${f}`)).isFile() ? text(`trackers/${f}`) : ''}`)
  const say = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'tracker', ...args], { cwd, encoding: 'utf8', input }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const t = (...args) => say('', ...args)
  const done = r => { assert.equal(r.failed, false, r.text); return r.text.trim() }
  const head = (title, who, ...more) => [title, '--description', `About: ${title}`, '--from', who, ...more]
  const folder = address => { const [box, id, ...c] = address.split('/'); return `trackers/${box}/tasks/${id}${c.length ? `/comments/${c.join('/thread/')}` : ''}` }
  const address = r => done(r).replace(/^trackers\/(.*)\/tasks\/(.*)\/$/, '$1/$2')

  const config = (hooks, more = {}) => {
    const allow = [...shipped.run.permissions.allow, 'fs.read:./.crunes/tracker/**']
    put('.crunes/config.json', JSON.stringify({ runes: { tracker: { vars: { ...shipped.vars, hooks }, run: { command: '.crunes/tracker/index.rune.js', permissions: { allow } } }, ...more } }))
  }

  before(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'comments-test-'))
    fs.cpSync(path.join(pluginDir, 'src'), at('.crunes/tracker'), { recursive: true })
    config([])
    done(t('init', 'shop'))
    parcels = address(say('x', 'task', 'new', 'shop', 'Late parcels', '--description', 'Seen in time.'))
    icons = address(say('x', 'task', 'new', 'shop', 'Icons', '--description', 'They are dark.'))
  })
  after(() => fs.rmSync(cwd, { recursive: true, force: true }))

  it('writes one with its files, and leaves a task without comments as it was', () => {
    assert.match(t('comment', 'list', parcels).text, /^## Comments on shop\/\S+-late-parcels \(0\)\s*$/)
    assert.doesNotMatch(t('task', 'dead', '--all').text, /comment/)
    put('shot.png', 'a picture')
    const body = '@owner please look at `src/x.js`, "now" $x and assets/shot.png. Same cause as #tracker/task/shop/2026-01-01-090000000-old.'
    first = done(say(body, 'comment', 'new', parcels, ...head('List works: try it', 'mal-ben', '--asset', 'shot.png: The list')))
    assert.match(first, /^shop\/\S+-late-parcels\/\d{4}-\d{2}-\d{2}-\d{9}-list-works-try-it$/)
    assert.equal(text(`${folder(first)}/COMMENT.md`), `---\ntitle: "List works: try it"\ndescription: "About: List works: try it"\nfrom: mal-ben\n---\n${body}\n`)
    assert.equal(text(`${folder(first)}/index.md`), '# Files\n\n* [COMMENT.md](COMMENT.md) - What was said.\n* [shot.png](assets/shot.png) - The list\n')
    done(say('Too slow for 2019. @owner-two', 'comment', 'new', parcels, ...head('Old years are slow', 'rex-ivy')))
    assert.equal(text(`${folder(parcels)}/index.md`).match(/\[comments\]\(comments\/\)/g).length, 1)
    assert.match(done(t('task', 'broken', '--all')), /Nothing broken: 2 tasks in 1 tracker\.\nComments are fine too: 2 comments\./)
    assert.match(done(t('task', 'dead', parcels)), /1 task\.\nComments are fine too: 2 comments\./)
  })

  it('shows them where one looks', () => {
    assert.match(t('comment', 'list', parcels).text, /\(2\)\n\n- \*\*List works: try it\*\* - About: .*\n  `shop\/\S+` · mal-ben · \d{4}-\d{2}-\d{2} \d{2}:\d{2} · 1 file\n- \*\*Old years are slow\*\*/)
    assert.match(t('comment', 'list', parcels, '--last', '1').text, /\(2\)\n\n1 older: --last 2 shows all\.\n\n- \*\*Old years/)
    for (const ref of [first, `${folder(first)}/COMMENT.md`]) assert.match(t('comment', 'read', ref).text, /\*\*List works: try it\*\* · mal-ben[\s\S]*@owner please[\s\S]*Files: `trackers\/\S+shot\.png`/, ref)
    assert.match(t('task', 'list', 'shop').text, /Late parcels[\s\S]*late-parcels` · 2 comments, last \d{4}-\d{2}-\d{2} \d{2}:\d{2}\n[\s\S]*-icons`\s*$/)
    const whole = t('task', 'read', parcels).text
    assert.match(whole, /Folder: \S+ · 2 comments, last/)
    assert.doesNotMatch(whole, /COMMENT\.md|@owner/)
  })

  it('finds what speaks to a name, in all open tasks', () => {
    done(say('Which one?', 'comment', 'new', icons, ...head('Ask @Owner', 'mal-ben')))
    const mine = t('comment', 'list', 'shop', '--for', '@owner').text
    assert.match(mine, /## Comments on shop for owner \(2\)[\s\S]*List works[\s\S]*Ask @Owner/)
    assert.doesNotMatch(mine, /Old years/)
    assert.match(t('comment', 'list', parcels, '--for', 'owner-two').text, /\(1\)[\s\S]*Old years/)
  })

  it('is found by a search, beside the tasks', () => {
    const only = done(t('task', 'search', 'shop', 'slow', '2019'))
    assert.match(only, /^## 1 found in comments\n- \*\*Old years are slow\*\*[\s\S]*rex-ivy/)
    assert.match(t('task', 'search', '--all', 'dark').text, /^## 1 found\n- \*\*Icons\*\*(?![\s\S]*in comments)/)
    assert.match(t('task', 'search', '--all', 'x').text, /^## 2 found\n[\s\S]*Late parcels[\s\S]*\n\n## 2 found in comments\n- \*\*List works/)
    assert.match(t('task', 'search', 'shop', 'rex-ivy').text, /1 found in comments/)
    assert.match(t('task', 'search', 'shop', 'moon').text, /^Nothing holds all of: moon\s*$/)
  })

  it('writes nothing when something is missing or the address is wrong', () => {
    const kept = all()
    for (const [args, input, says] of [
      [['new', parcels], '', /a title[\s\S]*--description[\s\S]*--from, the name[\s\S]*the text/], [['new', parcels, ...head('x', 'Mal Ben')], 'x', /small letters/], [['new', parcels, ...head('x', 'ben', '--asset', 'nothing.txt')], 'x', /nothing\.txt: is not there/],
      [['new', 'shop', ...head('x', 'ben')], 'x', /is a whole tracker\. Name one task/], [['new', 'shop/moon', ...head('x', 'ben')], 'x', /no task in shop/], [['archive', parcels], '', /is a whole task\. Name one comment/], [['restore', first], '', /is not in the archive/],
      [['read', parcels], '', /is a whole task\. See what was said: crunes run tracker comment list shop/], [['read', `${parcels}/moon`], '', /no comment on shop\/\S+ is called that/], [['read', `${first}/moon`], '', /no comment on shop\/\S+try-it is called that/],
      [['list', 'shop', '--last', 'all'], '', /--last takes a number/], [['list', 'shop', '--for', 'A B'], '', /--for takes a name/],
    ]) { const r = say(input, 'comment', ...args); assert.ok(r.failed && says.test(r.text), args.join(' ') + r.text) }
    assert.match(t('task', 'archive', first).text, /Name only the task/)
    assert.deepEqual(all(), kept)
  })

  it('takes answers, puts the whole thread away and brings it back', () => {
    const before = text(`${folder(first)}/COMMENT.md`)
    const yes = done(say('Looks right. @mal-ben', 'comment', 'new', first, ...head('Yes', 'owner')))
    assert.match(yes, /-list-works-try-it\/\d{4}-\d{2}-\d{2}-\d{9}-yes$/)
    done(say('Thanks, and @owner one more thing.', 'comment', 'new', first, ...head('One more', 'mal-ben')))
    assert.match(text(`${folder(first)}/index.md`), /shot\.png\) - The list\n\* \[thread\]\(thread\/\) - The answers\.\n$/)
    assert.match(t('comment', 'list', parcels).text, /\(2\)\n\n- \*\*List works.*\n.* · 2 answers · 1 file\n/)
    assert.match(t('comment', 'list', first).text, /## Answers to shop\/\S+ \(2\)[\s\S]*Yes[\s\S]*One more/)
    assert.match(t('comment', 'read', first).text, /@owner please[\s\S]*Files: `[^,]*shot\.png`\n\n### Answers \(2\)/)
    assert.match(t('comment', 'read', yes).text, /\*\*Yes\*\* · owner[\s\S]*Looks right/)
    assert.match(t('comment', 'list', 'shop', '--for', 'owner').text, /\(3\)[\s\S]*One more/)
    assert.match(t('comment', 'list', 'shop', '--for', 'mal-ben').text, /\(1\)[\s\S]*Yes/)
    for (const [args, says] of [[['new', yes, ...head('x', 'ben')], /a thread has no threads\. Answer in the same one: shop\/\S+try-it$/m], [['archive', yes], /stays with its comment/], [['list', yes], /is an answer/]]) { const r = say('x', 'comment', ...args); assert.ok(r.failed && says.test(r.text), r.text) }

    assert.match(done(t('comment', 'archive', first)), /^Archived: trackers\/\S+\/comments-archive\/\S+-list-works-try-it\/$/)
    assert.equal(text(`${folder(first).replace('/comments/', '/comments-archive/')}/COMMENT.md`), before)
    assert.match(t('comment', 'list', 'shop', '--for', 'owner').text, /\(1\)[\s\S]*Ask @Owner/)
    assert.match(t('comment', 'list', parcels, '--archive').text, /## Archived comments on \S+ \(1\)[\s\S]*· archived · 2 answers/)
    assert.match(t('comment', 'read', yes).text, /Looks right/)
    assert.match(t('task', 'search', 'shop', 'looks', 'right').text, /1 found in comments[\s\S]*archived/)
    assert.match(t('task', 'list', 'shop').text, /late-parcels` · 1 comment, 1 archived, last/)
    assert.doesNotMatch(t('task', 'read', parcels).text, /Files:|COMMENT\.md/)
    assert.match(say('x', 'comment', 'new', first, ...head('x', 'ben')).text, /is archived\. Open it again first: crunes run tracker comment restore/)
    assert.match(t('comment', 'archive', first).text, /in the archive already/)
    assert.match(done(t('task', 'dead', '--all')), /Comments are fine too: 5 comments/)
    done(t('task', 'broken', '--all'))
    done(t('comment', 'restore', first))
    assert.equal(text(`${folder(first)}/COMMENT.md`), before)
    done(t('task', 'dead', '--all'))
  })

  it('keeps every path short enough, and works where it is not', () => {
    const long = 'Wonderful explanations concerning extraordinarily complicated circumstances everywhere'
    const task = address(say('x', 'task', 'new', 'shop', long, '--description', 'x'))
    const c = done(say('x', 'comment', 'new', task, ...head(long, 'ben')))
    const a = done(say('x', 'comment', 'new', c, ...head('Internationalisationsbeauftragte '.repeat(3), 'ben')))
    for (const id of [c, a].map(x => x.split('/').at(-1))) assert.ok(id.length <= 46, id)
    const deep = `${'a-folder-with-a-long-name/'.repeat(8)}trackers`
    fs.cpSync(at('trackers/shop'), at(`${deep}/deep`), { recursive: true })
    put(`${deep}/deep/index.md`, '---\ntracker: deep\n---\n# deep\n')
    const far = done(say('Still here.', 'comment', 'new', c.replace('shop/', 'deep/'), ...head('Far down', 'ben')))
    assert.ok(at(`${deep}/x`).length + folder(far).length > 400)
    assert.match(t('comment', 'read', far).text, /Still here/)
    done(t('comment', 'archive', c.replace('shop/', 'deep/')))
    fs.rmSync(at('a-folder-with-a-long-name'), { recursive: true })
    fs.rmSync(at(folder(task)), { recursive: true })
    put('trackers/shop/tasks/index.md', text('trackers/shop/tasks/index.md').split('\n').filter(l => !l.includes(task.split('/')[1])).join('\n'))
  })

  it('tells hooks about a comment and an answer, and lets one refuse', () => {
    put('.crunes/log.rune.js', "import { fs, stdin } from '@utils'\nexport async function run() { await fs.append('seen.txt', `${await stdin.read()}\\n`) }\n")
    put('.crunes/refuse.cjs', "const { event, item } = JSON.parse(require('fs').readFileSync(0, 'utf8')); if (item.title === `no ${event}`) console.log(JSON.stringify({ decision: 'deny', reason: 'not like this' }))\n")
    config(['refuse', 'log'], { log: { run: { command: '.crunes/log.rune.js', permissions: { allow: ['fs.write:seen.txt', 'fs.read:seen.txt'] } } }, refuse: { run: { command: 'node', argv: ['.crunes/refuse.cjs'] } } })
    const kept = all()
    const no = say('x', 'comment', 'new', icons, ...head('no before_create_comment', 'ben'))
    assert.ok(no.failed && /hook refuse said no: not like this/.test(no.text), no.text)
    assert.deepEqual(all(), kept)
    const c = done(say('x', 'comment', 'new', icons, ...head('Fine', 'ben'))), a = done(say('x', 'comment', 'new', c, ...head('Too', 'ada')))
    const item = (title, from) => ({ title, description: `About: ${title}`, from, tags: [] })
    const both = (dir, item) => ['before', 'after'].map(w => ({ event: `${w}_create_comment`, dir, item }))
    assert.deepEqual(text('seen.txt').trim().split('\n').map(l => JSON.parse(l)), [...both(folder(c), item('Fine', 'ben')), ...both(folder(a), item('Too', 'ada'))])
    const late = say('x', 'comment', 'new', icons, ...head('no after_create_comment', 'ben'))
    assert.ok(!late.failed && /-no-after-create-comment\n! The hook refuse said no/.test(late.text), late.text)
    config([])
  })

  it('keeps them with a closed task, which takes no new ones', () => {
    done(t('task', 'archive', parcels))
    assert.match(t('comment', 'read', first).text, /@owner please/)
    assert.match(t('comment', 'list', 'shop', '--for', 'owner').text, /\(1\)[\s\S]*Ask @Owner/)
    assert.match(say('x', 'comment', 'new', parcels, ...head('x', 'ben')).text, /is archived\. Open it again first/)
    done(t('task', 'restore', parcels))
    done(t('task', 'dead', '--all'))
  })

  it('says what is wrong with one, together with what is wrong with the task', () => {
    fs.rmSync(at(`${folder(first)}/assets/shot.png`))
    put(`${folder(first)}/COMMENT.md`, text(`${folder(first)}/COMMENT.md`).replace('from: mal-ben\n', ''))
    put(`${folder(parcels)}/comments/lost/note.txt`, 'x')
    put(`${folder(parcels)}/TASK.md`, `${text(`${folder(parcels)}/TASK.md`)}See assets/gone.png.\n`)
    const broken = t('task', 'broken', 'shop'), dead = t('task', 'dead', 'shop')
    assert.deepEqual([broken.failed, dead.failed], [true, true])
    assert.match(broken.text, /Broken: 1\n- \S+TASK\.md: names assets\/gone\.png[\s\S]*Broken in comments: 2\n- \S+COMMENT\.md: names assets\/shot\.png/)
    assert.match(dead.text, /Dead in comments: 2\n- \S+comments\/lost: a folder without COMMENT\.md\n- \S+: no from/)
    assert.equal(t('task', 'dead', 'moon').text.match(/no tracker "moon"/g).length, 1)
  })
})
