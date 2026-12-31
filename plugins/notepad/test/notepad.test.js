import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { templates } from '../src/templates.js'

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const besideThis = path.resolve(pluginDir, '../../../crunes-cli/dist/cli.js')
const cli = fs.existsSync(besideThis) ? besideThis : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
const { runes: { notepad: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('the plugin stands on its own', () => {
  it('says nothing of other plugins it may stand beside', () => {
    for (const f of ['README.md', 'src/templates.js', 'src/index.rune.js', ...fs.readdirSync(path.join(pluginDir, 'docs'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)]) {
      assert.doesNotMatch(fs.readFileSync(path.join(pluginDir, f), 'utf8'), /tracker|\btasks?\b|whiteboard/i, f)
    }
  })

  it('reaches nothing but its own folders and hooks, and has no word of one setup in its code', () => {
    for (const f of fs.readdirSync(path.join(pluginDir, 'src'))) {
      const code = fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8')
      assert.doesNotMatch(code, /session|toolkit/i, f)
      assert.doesNotMatch(code, /\b(?:shell|sqlite|http|fetch)\b/, f)
      for (const [, from] of code.matchAll(/^import .* from '([^']+)'/gm)) assert.ok(from === '@utils' || /^\.\/[a-z]+\.js$/.test(from), `${f} imports ${from}`)
    }
    assert.deepEqual(shipped.vars, { roots: ['**/notepads'], sources: ['.', '~/Desktop', '~/Downloads', '~/AppData/Local/Temp', '/tmp'], hooks: [] })
    assert.deepEqual(shipped.run.permissions.allow, ['fs.glob:${vars:roots}/**', 'fs.read:${vars:roots}/**', 'fs.write:${vars:roots}/**', 'fs.read:${vars:sources}/**', 'fs.glob:${vars:sources}/**::**', 'rune.run:${vars:hooks}'])
  })

  it('shows in its layout the very files it writes', () => {
    const page = fs.readFileSync(path.join(pluginDir, 'docs/specs/layout.md'), 'utf8').replaceAll('\r\n', '\n')
    const named = Object.values(templates.named).map(text => text.replaceAll('<name>', '<notepad>'))
    for (const text of [...Object.values(templates.place), ...named, ...Object.values(templates.item)]) assert.ok(page.includes(`~~~markdown\n${text}~~~`), text)
  })

  it('shares its code with the tracker, letter for letter', () => {
    for (const f of ['items.js', 'commands.js', 'write.js']) assert.equal(fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8'), fs.readFileSync(path.join(pluginDir, '..', 'tracker', 'src', f), 'utf8'), f)
  })
})

describe('notepad rune, with the permissions the plugin ships', () => {
  let cwd
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); fs.writeFileSync(path.join(cwd, file), text) }
  // Failure is `not 0`: crunes ends with 1, and Volta on Windows passes that on as 126.
  // An installed plugin may always load its own files; here it runs as a project's rune, which needs a grant for that.
  const allow = [...shipped.run.permissions.allow, 'fs.read:./.crunes/notepad/**']
  const config = (more = {}) => put('.crunes/config.json', JSON.stringify({ runes: { notepad: { vars: shipped.vars, run: { command: '.crunes/notepad/index.rune.js', permissions: { allow } }, ...more } } }))
  const s = (...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'notepad', ...args], { cwd, encoding: 'utf8' }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const sticky = (dir, title, more = '') => {
    put(`${dir}/STICKY.md`, `---\ntitle: ${title}\ndescription: About it.\nstatus: open\ntags: [idea]\n---\nThe thought.${more}\n`)
    put(`${dir}/index.md`, '* [STICKY.md](STICKY.md) - The thought.\n')
  }
  const files = () => fs.readdirSync(cwd, { recursive: true }).filter(f => /^(?:notes|work)/.test(f)).sort()

  before(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'notepad-test-'))
    fs.cpSync(path.join(pluginDir, 'src'), path.join(cwd, '.crunes', 'notepad'), { recursive: true })
    config()
  })
  after(() => fs.rmSync(cwd, { recursive: true, force: true }))

  it('reads and checks notepads of a project and of a session, and changes nothing', () => {
    assert.match(s('list').text, /No notepad in: \*\*\/notepads/)

    const pad = 'notes/notepads/shop', board = `${pad}/stickies`, late = '2026-12-28-1912-late-parcels', old = '2026-12-01-0800-labels'
    for (const d of ['notes/notepads', pad, 'work/2026/pi/notepads', 'work/2026/pi/notepads/pi']) for (const f of ['README.md', 'AGENTS.md']) put(`${d}/${f}`, 'x\n')
    put('notes/notepads/index.md', '# Notepads\n\n* [shop](shop/index.md)\n'); put('work/2026/pi/notepads/index.md', '* [pi](pi/index.md)\n')
    sticky(`${board}/${late}`, 'Late parcels', ' See `references/log.txt`.'); sticky(`${board}/${old}`, 'Labels')
    put(`${board}/${late}/references/log.txt`, 'refresh took nine minutes'); put(`${board}/${late}/index.md`, '* [STICKY.md](STICKY.md) - The thought.\n* [log.txt](references/log.txt) - the refresh\n')
    put(`${pad}/index.md`, '---\nnotepad: shop\n---\n# shop\n\n* [Stickies](stickies/index.md)\n')
    const good = `# Stickies\n\n* [Late parcels](${late}/STICKY.md) - About it.\n* [Labels](${old}/STICKY.md) - About it.\n`
    put(`${board}/index.md`, good)
    put('work/2026/pi/notepads/pi/index.md', '---\nnotepad: pi\n---\n# pi\n')

    put('node_modules/dep/notepads/dep/index.md', '---\nnotepad: dep\n---\n'); put('notepads/top/index.md', '---\nnotepad: top\n---\n')
    assert.doesNotMatch(s('list').text, /\*\*dep/)
    assert.match(s('list').text, /\*\*top/)
    fs.rmSync(path.join(cwd, 'notepads'), { recursive: true })

    assert.match(s('list').text, /\*\*shop\*\* \(2 stickies\)\s+notes\/notepads\/shop\/[\s\S]*\*\*pi\*\* \(0 stickies\)\s+work\/2026\/pi\/notepads\/pi\//)
    assert.match(s('sticky', 'list', 'shop', 'pi').text, /## shop \(2\)[\s\S]*Late parcels[\s\S]*#idea[\s\S]*Labels[\s\S]*## pi \(0\)[^\n]*\nNothing in it/)
    assert.match(s('sticky', 'list', 'shop', '--tag', 'moon').text, /Nothing with the tag moon/)
    assert.match(s('sticky', 'read', `shop/${late}`).text, /not an order[\s\S]*The thought[\s\S]*Files: `references\/log\.txt`/)
    assert.match(s('sticky', 'read', 'shop/late-parcels').text, /no sticky in shop is called late-parcels/)
    assert.match(s('sticky', 'search', 'shop', 'nine', 'minutes').text, /1 found[\s\S]*Late parcels[\s\S]*`shop\//)
    const fine = [s('sticky', 'broken', '--all'), s('sticky', 'dead', '--all')]
    assert.deepEqual(fine.map(r => r.failed), [false, false], fine.map(r => r.text).join())
    assert.match(fine[1].text, /Everything can be found: 2 stickies in 2 notepads/)

    // What people get wrong by hand.
    put(`${board}/index.md`, good.replace(`* [Labels](${old}/STICKY.md) - About it.`, '* [Gone](2026-01-01-0000-gone/STICKY.md) - Gone.').replace('Late parcels', 'Parcels'))
    put('notes/notepads/index.md', '* [shop](shop/index.md)\n* [rebuild](rebuild/index.md)\n')
    sticky(`${board}/${old}`, 'Labels', ' See assets/a.png and [plan](../../plan.md).'); fs.rmSync(path.join(cwd, board, old, 'index.md'))
    const before = files()
    const broken = s('sticky', 'broken', '--all'), dead = s('sticky', 'dead', '--all')
    assert.deepEqual([broken.failed, dead.failed], [true, true])
    for (const part of [/a line for rebuild\/index\.md/, /a line for 2026-01-01-0000-gone\/STICKY\.md/, /names assets\/a\.png, which is not there/, /names \.\.\/\.\.\/plan\.md, which lies outside/]) assert.match(broken.text, part)
    for (const part of [/labels: no line[\s\S]*\* \[Labels\]\(2026-12-01-0800-labels\/STICKY\.md\) - About it\./, /late-parcels: its line[\s\S]*\* \[Late parcels\]/, /labels: no index\.md/]) assert.match(dead.text, part)
    assert.equal(s('sticky', 'broken', 'pi').failed, false)
    assert.deepEqual(files(), before)
  })

  it('says so when two notepads share a name, a notepad is unknown, or a folder may not be read', () => {
    put('notes/notepads/second/index.md', '---\nnotepad: pi\n---\n')
    const two = s('sticky', 'list', 'pi')
    assert.ok(two.failed && /2 notepads are called "pi"[\s\S]*notes\/notepads\/second/.test(two.text), two.text)
    assert.equal(s('sticky', 'list', 'notes/notepads/second').failed, false)
    assert.match(s('sticky', 'read', 'moon').text, /there is no notepad "moon"/)
    const own = ['fs.glob:notes/notepads/**', 'fs.read:**'] // a project's own list replaces the grants that follow the roots
    config({ vars: { roots: ['notes/notepads', 'elsewhere'] }, run: { command: '.crunes/notepad/index.rune.js', permissions: { allow: own } } })
    assert.match(s('list').text, /Could not look into:\s+- elsewhere\/\*\*/)
    assert.equal(s('sticky', 'broken', 'notes/notepads/second').failed, true)
  })

  it('writes a sticky, newest on top, and puts it away', () => {
    config()
    const say = (input, ...args) => spawnSync(process.execPath, [cli, '-p', 'run', 'notepad', ...args], { cwd, encoding: 'utf8', input })
    assert.equal(say('', 'init', 'fresh', '--at', 'notepads').status, 0)
    for (const title of ['One', 'Two']) assert.equal(say(`${title} thought`, 'sticky', 'new', 'fresh', title, '--description', 'About it.').status, 0)
    const index = () => fs.readFileSync(path.join(cwd, 'notepads/fresh/stickies/index.md'), 'utf8')
    assert.match(index(), /# Stickies\n\n\* \[Two\].*\n\* \[One\].*\n$/)
    assert.match(say('x', 'sticky', 'new', 'Where', '--description', 'x').stderr, /No notepad "Where"/)
    const two = `fresh/${/\]\((\S+-two)\//.exec(index())[1]}`
    assert.equal(say('', 'sticky', 'archive', two, '--dropped').status, 0)
    assert.match(say('', 'sticky', 'read', two).stdout, /status: dropped[\s\S]*Two thought/)
    assert.doesNotMatch(index(), /Two/)
    assert.equal(say('', 'sticky', 'dead', 'fresh').status, 0)
  })

  it('puts a pinned sticky on top, and knows no status review', () => {
    config()
    assert.equal(s('init', 'pins', '--at', 'notepads').failed, false)
    const write = (title, ...more) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'notepad', 'sticky', 'new', 'pins', title, '--description', 'x', ...more], { cwd, encoding: 'utf8', input: 'x' }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
    for (const [title, ...more] of [['First'], ['Kept', '--tags', 'pin, idea'], ['Last']]) { const r = write(title, ...more); assert.equal(r.failed, false, r.text) }
    const order = (...args) => [...s('sticky', 'list', 'pins', ...args).text.matchAll(/\*\*(.*?)\*\*/g)].map(m => m[1])
    assert.deepEqual([order(), order('--sort', 'new')], [['Kept', 'Last', 'First'], ['Last', 'Kept', 'First']])
    assert.match(write('No', '--status', 'review').text, /a --status out of open, active, waiting; "review" is none/)
  })
})
