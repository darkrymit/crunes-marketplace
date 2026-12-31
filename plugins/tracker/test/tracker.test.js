import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { templates } from '../src/templates.js'
import { groups } from '../src/tracker.js'

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const besideThis = path.resolve(pluginDir, '../../../crunes-cli/dist/cli.js')
const cli = fs.existsSync(besideThis) ? besideThis : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
const { runes: { tracker: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('tracker.js', () => {
  it('shows first what waits, and loses no task', () => {
    const tasks = [{ status: 'open' }, { status: 'waiting' }, { status: 'active' }, { status: 'review' }, { status: 'soon' }]
    assert.deepEqual(groups(tasks).map(([h, some]) => [h, some.length]), [['Waiting', 1], ['In review', 1], ['Active', 1], ['Open', 1], ['Without a proper status', 1]])
    assert.equal(groups([]).length, 4)
  })
})

describe('the plugin stands on its own', () => {
  it('says nothing of other plugins it may stand beside', () => {
    for (const f of ['README.md', 'src/templates.js', 'src/index.rune.js', ...fs.readdirSync(path.join(pluginDir, 'docs'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)]) {
      assert.doesNotMatch(fs.readFileSync(path.join(pluginDir, f), 'utf8'), /stick(?:y|ies)|notepad/i, f)
    }
  })

  it('reaches nothing but its own folders and hooks, and has no word of one setup in its code', () => {
    for (const f of fs.readdirSync(path.join(pluginDir, 'src'))) {
      const code = fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8')
      assert.doesNotMatch(code, /session|toolkit/i, f)
      assert.doesNotMatch(code, /\b(?:shell|sqlite|http|fetch)\b/, f)
      for (const [, from] of code.matchAll(/^import .* from '([^']+)'/gm)) assert.ok(from === '@utils' || /^\.\/[a-z]+\.js$/.test(from), `${f} imports ${from}`)
    }
    assert.deepEqual(shipped.vars, { roots: ['**/trackers'], sources: ['.', '~/Desktop', '~/Downloads', '~/AppData/Local/Temp', '/tmp'], hooks: [] })
    assert.deepEqual(shipped.run.permissions.allow, ['fs.glob:${vars:roots}/**', 'fs.read:${vars:roots}/**', 'fs.write:${vars:roots}/**', 'fs.read:${vars:sources}/**', 'fs.glob:${vars:sources}/**::**', 'rune.run:${vars:hooks}'])
  })

  it('shows in its layout the very files it writes', () => {
    const page = fs.readFileSync(path.join(pluginDir, 'docs/specs/layout.md'), 'utf8').replaceAll('\r\n', '\n')
    const named = Object.values(templates.named).map(text => text.replaceAll('<name>', '<tracker>'))
    for (const text of [...Object.values(templates.place), ...named, ...Object.values(templates.item)]) assert.ok(page.includes(`~~~markdown\n${text}~~~`), text)
  })
})

describe('tracker rune, with the permissions the plugin ships', () => {
  let cwd
  const at = file => path.join(cwd, file)
  const put = (file, text) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text) }
  const text = file => fs.readFileSync(at(file), 'utf8')
  const all = () => fs.readdirSync(at('.'), { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => f.startsWith('trackers')).sort().map(f => `${f} ${fs.statSync(at(f)).isFile() ? text(f) : ''}`)
  // Failure is `not 0`: crunes ends with 1, and Volta on Windows passes that on as 126.
  const say = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'tracker', ...args], { cwd, encoding: 'utf8', input }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const t = (...args) => say('', ...args)
  const config = (hooks, more = {}) => {
    // An installed plugin may always load its own files; here it runs as a project's rune, which needs a grant for that.
    const allow = [...shipped.run.permissions.allow, 'fs.read:./.crunes/tracker/**']
    put('.crunes/config.json', JSON.stringify({ runes: { tracker: { vars: { ...shipped.vars, hooks }, run: { command: '.crunes/tracker/index.rune.js', permissions: { allow } } }, ...more } }))
  }
  const ref = short => { const [box, words] = short.split('/'); for (const d of ['tasks', 'tasks-archive']) { const f = fs.existsSync(at(`trackers/${box}/${d}`)) && fs.readdirSync(at(`trackers/${box}/${d}`)).find(f => f.slice(21).startsWith(words)); if (f) return `${box}/${f}` } return short }
  const id = out => /tasks\/(\S+)\//.exec(out.text)?.[1]

  before(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-test-'))
    fs.cpSync(path.join(pluginDir, 'src'), at('.crunes/tracker'), { recursive: true })
    config([])
  })
  after(() => fs.rmSync(cwd, { recursive: true, force: true }))

  it('makes a tracker and tasks that its own checks find nothing wrong with', () => {
    assert.match(t('task', 'new', 'shop', 'x', '--description', 'y').text, /Still needed:\n- a tracker, there is none here yet.*init <name>\n- the text, on standard input/)
    assert.equal(t('init', 'shop').failed, false)
    assert.match(t('init', 'shop').text, /is there already/)
    assert.match(t('task', 'dead', '--all').text, /Everything can be found: 0 tasks in 1 tracker/)

    const empty = all()
    const wrong = t('task', 'new', '--status', 'soon')
    for (const part of [/the tracker it goes to/, /a title/, /--description/, /the text/, /"soon" is none/]) assert.match(wrong.text, part)
    assert.match(say('x', 'task', 'new', 'A title alone', '--description', 'x').text, /No tracker "A title alone"[\s\S]*- shop[\s\S]*a title/)
    assert.deepEqual(all(), empty)

    const body = 'Which one? `x` "y" $z\n\n## Tried\n\nNothing yet.'
    const ask = say(body, 'task', 'new', 'shop', 'Colours: at night', '--description', 'It can be read.', '--status', 'waiting', '--tags', 'look, #Night')
    const first = say('Do it.', 'task', 'new', 'shop', 'First', '--description', 'It is done.'), again = say('Do it.', 'task', 'new', 'shop', 'First', '--description', 'It is done.')
    assert.deepEqual([ask, first, again].map(r => r.failed), [false, false, false], ask.text + first.text + again.text)
    assert.notEqual(id(first), id(again))
    assert.equal(text(`trackers/shop/tasks/${id(ask)}/TASK.md`), `---\ntitle: "Colours: at night"\ndescription: It can be read.\nstatus: waiting\ntags: [look, night]\n---\n${body}\n`)
    assert.deepEqual(fs.readdirSync(at(`trackers/shop/tasks/${id(ask)}`)).sort(), ['TASK.md', 'index.md'])
    assert.match(id(ask), /^\d{4}-\d{2}-\d{2}-\d{9}-colours-at-night$/)
    assert.deepEqual([t('task', 'broken', '--all'), t('task', 'dead', '--all')].map(r => r.failed), [false, false], t('task', 'dead', '--all').text)
    assert.match(t('list').text, /\*\*shop\*\* \(3 tasks\) - Work on shop that has been agreed to\.\s+trackers\/shop\/$/m)
    const read = t('task', 'list', 'shop').text
    assert.match(read, /## shop \(3\)[\s\S]*Waiting \(1\)[\s\S]*Colours: at night[\s\S]*Open \(2\)[\s\S]*First[\s\S]*First/)
    assert.doesNotMatch(read, /Which one|Active \(0\)/)
    assert.match(t('task', 'read', ref('shop/colours')).text, /no permission[\s\S]*## Tried/)
    assert.match(say('x', 'task', 'new', 'shop', 'With a file', '--description', 'x').text, /^trackers\/shop\/tasks\/\S+-with-a-file\/\s*$/)
    assert.equal(text('trackers/shop/tasks/index.md').match(/^\* .*$/gm).length, 4)
    assert.equal(t('task', 'archive', ref('shop/with-a-file'), '--dropped').failed, false)
  })

  it('closes a task and opens it again, and changes nothing but its status', () => {
    assert.match(t('task', 'archive', 'shop').text, /is a whole tracker/)
    assert.match(t('task', 'restore', ref('shop/colours')).text, /is not in the archive/)
    const closed = t('task', 'archive', ref('shop/colours'))
    assert.match(closed.text, /`done`: trackers\/shop\/tasks-archive\//)
    const file = fs.readdirSync(at('trackers/shop/tasks-archive')).find(f => f.includes('colours'))
    assert.match(text(`trackers/shop/tasks-archive/${file}/TASK.md`), /status: done[\s\S]*Nothing yet\.\n$/)
    assert.doesNotMatch(text('trackers/shop/tasks/index.md'), /colours/)
    assert.match(t('task', 'list', 'shop', '--archive').text, /Colours[\s\S]*· done/)
    assert.match(t('task', 'search', 'shop', 'nothing', 'yet').text, /1 found[\s\S]*`shop\/\S+-colours-at-night` · done/)
    assert.match(t('task', 'archive', ref('shop/colours')).text, /in the archive already/)
    assert.equal(t('task', 'dead', 'shop').failed, false)
    assert.equal(t('task', 'restore', ref('shop/colours')).failed, false)
    assert.match(text('trackers/shop/tasks/index.md'), /^# Tasks\n\n.*First.*\n.*First.*\n.*Colours.*\n$/)
    assert.equal(t('task', 'dead', 'shop').failed, false, t('task', 'dead', 'shop').text)
  })

  it('finds what people get wrong by hand, on every level', () => {
    const before = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-kept-'))
    fs.cpSync(at('trackers'), before, { recursive: true })
    const task = fs.readdirSync(at('trackers/shop/tasks')).find(f => f.includes('colours'))
    put(`trackers/shop/tasks/${task}/TASK.md`, text(`trackers/shop/tasks/${task}/TASK.md`).replace('status: open', 'status: done'))
    put('trackers/shop/tasks/index.md', `${text('trackers/shop/tasks/index.md')}* [Lost](2026-01-09-0900-lost/TASK.md) - Gone.\n`)
    put('trackers/index.md', '# Trackers\n'); fs.rmSync(at('trackers/AGENTS.md')); fs.rmSync(at('trackers/shop/README.md'))
    const dead = t('task', 'dead', '--all'), broken = t('task', 'broken', '--all')
    assert.deepEqual([dead.failed, broken.failed], [true, true])
    for (const part of [/is done, but does not lie in the archive/, /trackers: no AGENTS\.md/, /trackers\/shop: no README\.md/, /trackers\/index\.md: no line for shop/]) assert.match(dead.text, part)
    assert.match(broken.text, /a line for 2026-01-09-0900-lost\/TASK\.md/)
    fs.rmSync(at('trackers'), { recursive: true }); fs.cpSync(before, at('trackers'), { recursive: true }); fs.rmSync(before, { recursive: true })
  })

  it('tells tasks of two trackers apart by their address', () => {
    const kept = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-kept-'))
    fs.cpSync(at('trackers'), kept, { recursive: true })
    for (const name of ['app', 'site']) {
      assert.equal(t('init', name).failed, false)
      assert.equal(say(`Icons of ${name}.`, 'task', 'new', name, 'Dark icons', '--description', 'x', '--tags', name).failed, false)
    }
    assert.equal(say('x', 'task', 'new', 'app', 'Later one', '--description', 'x').failed, false)
    assert.match(t('task', 'read', ref('app/dark')).text, /## app\/\S+-dark-icons\n[\s\S]*Icons of app/)
    for (const part of ['app/dark-icons', 'app/20', 'app/2026']) assert.match(t('task', 'read', part).text, /no task in app is called \S+\. See: crunes run tracker task list app/)
    const full = /`(site\/\S+)`/.exec(t('task', 'list', 'site').text)[1]
    for (const ref of [full, `trackers/${full.replace('/', '/tasks/')}/TASK.md`, `${at('trackers')}\\${full.replace('/', '\\tasks\\')}\\TASK.md:7`]) assert.match(t('task', 'read', ref).text, /Icons of site/, ref)
    const both = t('task', 'read', ref('app/dark'), ref('site/dark')).text
    assert.ok(/Icons of app[\s\S]*Icons of site/.test(both), both)
    assert.match(t('task', 'list', 'app', 'site').text, /## app \(2\)[\s\S]*## site \(1\)/)
    assert.match(t('task', 'archive', 'dark-icons').text, /there is no tracker "dark-icons"/)
    assert.equal(t('task', 'archive', ref('app/dark-icons')).failed, false)
    assert.match(t('task', 'read', ref('app/dark-icons')).text, /status: done/)
    assert.match(t('task', 'read', ref('site/dark-icons')).text, /status: open/)
    assert.equal(t('task', 'restore', ref('app/dark-icons')).failed, false)
    const order = (...args) => [...t('task', 'list', 'app', ...args).text.matchAll(/\*\*(.*?)\*\*/g)].map(m => m[1])
    put('trackers/app/tasks/2020-01-01-0000-old/TASK.md', '---\ntitle: Old\ndescription: x\nstatus: open\n---\nx\n')
    assert.equal(order('--sort', 'old')[0], 'Old')
    assert.equal(order('--sort', 'new').at(-1), 'Old')
    assert.deepEqual(order('--tag', 'app'), ['Dark icons'])
    assert.equal(say('x', 'task', 'new', 'app', 'See this', '--description', 'x', '--status', 'review', '--tags', 'pin').failed, false)
    assert.equal(say('x', 'task', 'new', 'app', 'Look at it', '--description', 'x', '--status', 'review').failed, false)
    assert.match(t('task', 'list', 'app').text, /### Pinned \(1\)\n- \*\*See this\*\*.*\n.* · review · #pin\n\n### In review \(1\)\n- \*\*Look at it[\s\S]*### Open/)
    assert.equal(order('--sort', 'new')[0], 'Look at it')
    assert.doesNotMatch(t('task', 'dead', ref('app/look')).text, /not one of/)
    for (const [args, says] of [[['task', 'read', 'moon/x'], /no tracker "moon"[\s\S]*- app/], [['task', 'read', 'app/moon'], /no task in app/], [['task', 'read', 'app'], /app is a whole tracker\. See what is in it: crunes run tracker task list app/], [['task', 'list', 'moon'], /no tracker "moon"[\s\S]*- app/], [['read', 'app'], /Unknown command: read/], [['task', 'list', 'app', '--sort', 'up'], /takes new or old/], [['task', 'list', ref('app/dark'), '--archive'], /is one task\. Read it: crunes run tracker task read app/], [['task', 'search', 'moon', 'x'], /No tracker "moon"/], [['task', 'search', 'app'], /Say where and what/], [['task', 'broken'], /or --all/], [['task', 'dead'], /or --all/]]) {
      const r = t(...args)
      assert.ok(r.failed && says.test(r.text), args.join(' ') + r.text)
    }
    assert.match(t('task').text, /archive[\s\S]*Close a task as done/)
    assert.match(t('task', 'search', 'app', 'icons').text, /1 found/)
    assert.match(t('task', 'search', '--all', 'dark', 'icons').text, /2 found/)
    assert.match(t('task', 'dead', ref('app/dark')).text, /Everything can be found: 1 task\./)
    assert.match(t('task', 'dead', 'app').text, /-old: no line/)
    fs.rmSync(at('trackers'), { recursive: true }); fs.cpSync(kept, at('trackers'), { recursive: true }); fs.rmSync(kept, { recursive: true })
  })

  it('brings files along and adds more later, and never overwrites one', () => {
    const kept = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-kept-'))
    fs.cpSync(at('trackers'), kept, { recursive: true })
    const home = path.join(cwd, 'home')
    const run = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'tracker', ...args], { cwd, encoding: 'utf8', input, env: { ...process.env, HOME: home, USERPROFILE: home } }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
    const png = Buffer.from([0x89, 0x50, 0, 0xff, 0x0a])
    for (const f of ['home/Downloads/x (1).png', 'home/Downloads/icons/sun.svg', 'home/Downloads/icons/old/moon.svg', 'home/Desktop/moon-final.svg', 'home/.ssh/id', 'home/private.txt', 'log.txt', '.env']) { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), png) }

    const made = run('See assets/icons/ and references/log.txt.', 'task', 'new', 'shop', 'Has files', '--description', 'x', '--asset', 'icons/=~/Downloads/icons: As they are today', '--asset', '~/Downloads/x (1).png', '--reference', 'log.txt: What it said')
    assert.equal(made.failed, false, made.text)
    const dir = `trackers/shop/tasks/${id(made)}`
    assert.equal(text(`${dir}/index.md`), '# Files\n\n* [TASK.md](TASK.md) - What it is and where it stands.\n* [icons](assets/icons/) - As they are today\n* [x (1).png](assets/x%20%281%29.png)\n* [log.txt](references/log.txt) - What it said\n')
    assert.deepEqual(fs.readFileSync(at(`${dir}/assets/x (1).png`)), png)
    assert.ok(fs.existsSync(at(`${dir}/assets/icons/old/moon.svg`)))

    const more = run('', 'task', 'add', ref('shop/has-files'), '--asset', 'icons/=~/Desktop/moon-final.svg', '--asset', 'icons/new.svg=~/Desktop/moon-final.svg: The new one')
    assert.equal(more.failed, false, more.text)
    assert.ok(fs.existsSync(at(`${dir}/assets/icons/moon-final.svg`)))
    assert.match(text(`${dir}/index.md`), /said\n\* \[icons\/new\.svg\]\(assets\/icons\/new\.svg\) - The new one\n$/)
    assert.deepEqual([t('task', 'broken', ref('shop/has-files')), t('task', 'dead', ref('shop/has-files'))].map(r => r.failed), [false, false], t('task', 'dead', ref('shop/has-files')).text)

    const tried = run('', 'task', 'add', ref('shop/has-files'), '--asset', 'tried/=: What we tried', '--asset', 'tried/=log.txt')
    assert.equal(tried.failed, false, tried.text)
    assert.equal(run('', 'task', 'add', ref('shop/has-files'), '--reference', 'mail/=: What they wrote').failed, false)
    assert.ok(fs.statSync(at(`${dir}/references/mail`)).isDirectory())
    assert.deepEqual([t('task', 'broken', ref('shop/has-files')), t('task', 'dead', ref('shop/has-files'))].map(r => r.failed), [false, false])
    assert.equal(run('', 'task', 'add', ref('shop/has-files'), '--reference', 'mail/=log.txt').failed, false)
    assert.match(text(`${dir}/index.md`), /The new one\n\* \[tried\]\(assets\/tried\/\) - What we tried\n\* \[mail\]\(references\/mail\/\) - What they wrote\n$/)

    const before = all()
    const wrong = [
      [['--asset', 'more/='], /needs a description/], [['--asset', 'tried/=: Again'], /has a line in index\.md already/], [['--asset', 'icons/sun.svg/=: x'], /is there already/], [['--asset', 'n/=: x', '--asset', 'n=log.txt'], /assets\/n is there already/],
      [['--asset', 'icons/sun.svg=log.txt'], /sun\.svg is there already/], [['--asset', 'icons=log.txt'], /is there already/], [['--asset', 'a.txt=log.txt', '--asset', 'A.txt=log.txt'], /A\.txt is there already/],
      [['--asset', 'icons/=home/Downloads/icons: Again'], /is there already/], [['--asset', '../x.txt=log.txt'], /a name inside the folder/], [['--asset', 'nothing.txt'], /nothing\.txt: is not there/],
      [['--asset', '~/private.txt'], /none of the folders[\s\S]*~\/Desktop/], [['--asset', '~/Downloads/../private.txt'], /none of the folders/], [['--asset', '~/.ssh/id'], /hidden files/], [['--asset', '.env'], /hidden files/], [[], /a file: --asset/],
    ]
    for (const [args, says] of wrong) { const r = run('', 'task', 'add', ref('shop/has-files'), ...args); assert.ok(r.failed && says.test(r.text), args.join(' ') + r.text) }
    assert.match(run('', 'task', 'add', 'shop', '--asset', 'log.txt').text, /is a whole tracker/)
    const none = run('x', 'task', 'new', 'shop', 'Not made', '--description', 'x', '--asset', 'log.txt', '--asset', 'nothing.txt')
    assert.ok(none.failed && /Still needed:[\s\S]*nothing\.txt: is not there/.test(none.text), none.text)
    assert.deepEqual(all(), before)
    fs.rmSync(at('trackers'), { recursive: true }); fs.cpSync(kept, at('trackers'), { recursive: true }); fs.rmSync(kept, { recursive: true })
  })

  it('tells every hook before and after a task is made, and lets one deny it before', () => {
    put('.crunes/log.rune.js', "import { fs, stdin } from '@utils'\nexport async function run() { await fs.append('seen.txt', `${await stdin.read()}\\n`); return 'just talking' }\n")
    put('.crunes/refuse.cjs', "const { event, item } = JSON.parse(require('fs').readFileSync(0, 'utf8')); if (item.title === `no ${event}`) console.log(JSON.stringify({ decision: 'deny', reason: 'not like this' })); if (item.title === `fail ${event}`) { console.error('broke'); process.exit(3) }\n")
    put('.crunes/json.rune.js', "import { section, stdin } from '@utils'\nexport async function run() { if ((await stdin.read()).includes('as json')) return section.create('a', { type: 'json', value: { decision: 'deny', reason: 'json too' } }) }\n")
    const more = { log: { run: { command: '.crunes/log.rune.js', permissions: { allow: ['fs.write:seen.txt', 'fs.read:seen.txt'] } } }, json: { run: { command: '.crunes/json.rune.js', permissions: { allow: [] } } }, refuse: { run: { command: 'node', argv: ['.crunes/refuse.cjs'] } } }
    config(['refuse', 'json', 'log'], more)
    const good = say('x', 'task', 'new', 'shop', 'Fine', '--description', 'y', '--tags', 'a')
    assert.match(good.text, /^trackers\/shop\/tasks\/\S+-fine\/\s*$/)
    const item = { title: 'Fine', description: 'y', status: 'open', tags: ['a'] }, dir = `trackers/shop/tasks/${id(good)}`
    assert.deepEqual(text('seen.txt').trim().split('\n').map(l => JSON.parse(l)), [{ event: 'before_create_task', dir, item }, { event: 'after_create_task', dir, item }])

    const kept = all()
    for (const [title, says] of [['no before_create_task', /hook refuse said no: not like this/], ['fail before_create_task', /hook refuse failed: .*broke/s], ['as json', /hook json said no: json too/]]) {
      const r = say('x', 'task', 'new', 'shop', title, '--description', 'x')
      assert.ok(r.failed && says.test(r.text), r.text)
      assert.deepEqual(all(), kept)
    }
    for (const [title, says] of [['no after_create_task', /! The hook refuse said no: not like this/], ['fail after_create_task', /! The hook refuse failed: .*broke/s]]) {
      const r = say('x', 'task', 'new', 'shop', title, '--description', 'x')
      assert.ok(!r.failed && says.test(r.text), r.text)
      assert.ok(fs.existsSync(at(`trackers/shop/tasks/${id(r)}/TASK.md`)))
    }

    fs.rmSync(at('seen.txt'))
    assert.deepEqual([t('task', 'archive', ref('shop/fine')), t('task', 'restore', ref('shop/fine')), t('init', 'quiet')].map(r => r.failed), [false, false, false])
    assert.equal(fs.existsSync(at('seen.txt')), false)
    config(['nobody'], more)
    const missing = say('x', 'task', 'new', 'shop', 'Fine', '--description', 'x')
    assert.ok(missing.failed && /hook nobody failed: .*Unknown key/s.test(missing.text), missing.text)
  })
})
