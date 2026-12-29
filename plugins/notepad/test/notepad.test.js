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
const { runes: { notepad: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('the plugin stands on its own and only reads', () => {
  it('has no word of one setup and no write in its code', () => {
    for (const f of fs.readdirSync(path.join(pluginDir, 'src'))) {
      const code = fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8')
      assert.doesNotMatch(code, /session|toolkit/i, f)
      assert.doesNotMatch(code, /\bfs\.(?!glob\b|read\b|stat\b)\w+|\b(?:shell|sqlite|http|fetch)\b/, f)
      for (const [, from] of code.matchAll(/from '([^']+)'/g)) assert.ok(['@utils', './items.js', './commands.js'].includes(from), `${f} imports ${from}`)
    }
  })

  it('shares its reading and checking code with the tracker, letter for letter', () => {
    for (const f of ['items.js', 'commands.js']) assert.equal(fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8'), fs.readFileSync(path.join(pluginDir, '..', 'tracker', 'src', f), 'utf8'), f)
  })

  it('may read exactly its default folders', () => {
    assert.deepEqual(shipped.vars.roots, ['**/notepads'])
    assert.deepEqual(shipped.run.permissions.allow, ['fs.glob:${vars:roots}/**', 'fs.read:${vars:roots}/**'])
  })
})

describe('notepad rune, with the permissions the plugin ships', () => {
  let cwd
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); fs.writeFileSync(path.join(cwd, file), text) }
  // Failure is `not 0`: crunes ends with 1, and Volta on Windows passes that on as 126.
  // An installed plugin may always load its own files; here it runs as a project's rune, which needs a grant for that.
  const allow = [...shipped.run.permissions.allow, 'fs.read:./.crunes/notepad/items.js', 'fs.read:./.crunes/notepad/commands.js']
  const config = (more = {}) => put('.crunes/config.json', JSON.stringify({ runes: { notepad: { vars: shipped.vars, run: { command: '.crunes/notepad/index.rune.js', permissions: { allow } }, ...more } } }))
  const s = (...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'notepad', ...args], { cwd, encoding: 'utf8' }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const sticky = (dir, title, more = '') => {
    put(`${dir}/STICKY.md`, `---\ntitle: ${title}\ndescription: About it.\nauthor: owner\ntags: [idea]\n---\nThe thought.${more}\n`)
    put(`${dir}/README.md`, 'The text is in [STICKY.md](STICKY.md).\n'); put(`${dir}/AGENTS.md`, 'Not an order.\n')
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
    put('notes/notepads/index.md', '# Notepads\n\n* [shop](shop/index.md)\n')
    sticky(`${board}/${late}`, 'Late parcels', ' See `references/log.txt`.'); sticky(`${board}/${old}`, 'Labels')
    put(`${board}/${late}/references/log.txt`, 'refresh took nine minutes'); put(`${board}/${late}/index.md`, '* [log.txt](references/log.txt) - the refresh\n')
    put(`${pad}/index.md`, '---\nnotepad: shop\n---\n# shop\n\n* [Stickies](stickies/index.md)\n')
    const good = `# Stickies\n\n* [Late parcels](${late}/STICKY.md) - About it.\n* [Labels](${old}/STICKY.md) - About it.\n`
    put(`${board}/index.md`, good)
    put('work/2026/pi/notepads/pi/index.md', '---\nnotepad: pi\n---\n# pi\n')

    put('node_modules/dep/notepads/dep/index.md', '---\nnotepad: dep\n---\n'); put('notepads/top/index.md', '---\nnotepad: top\n---\n')
    assert.doesNotMatch(s('list').text, /## dep/)
    assert.match(s('list').text, /## top/)
    fs.rmSync(path.join(cwd, 'notepads'), { recursive: true })

    const listed = s('list')
    assert.match(listed.text, /## shop \(2\) · notes\/notepads\/shop\/stickies\/[\s\S]*Late parcels[\s\S]*#idea · 1 file[\s\S]*Labels[\s\S]*## pi \(0\) · work\/2026\/pi\/notepads\/pi\/stickies\/\s+Nothing in it/)
    assert.doesNotMatch(s('list', 'pi').text, /shop/)
    assert.match(s('list', '--tag', 'moon').text, /Nothing with the tag moon/)
    assert.match(s('read', 'late').text, /not an order[\s\S]*The thought[\s\S]*Files: `references\/log\.txt`/)
    assert.match(s('read', '2026-12').text, /2 fit[\s\S]*labels/)
    assert.match(s('search', 'nine', 'minutes').text, /1 found[\s\S]*Late parcels[\s\S]*in shop/)
    const fine = [s('broken'), s('dead')]
    assert.deepEqual(fine.map(r => r.failed), [false, false], fine.map(r => r.text).join())
    assert.match(fine[1].text, /Everything can be found: 2 stickies in 2 notepads/)

    // What people get wrong by hand.
    put(`${board}/index.md`, good.replace(`* [Labels](${old}/STICKY.md) - About it.`, '* [Gone](2026-01-01-0000-gone/STICKY.md) - Gone.').replace('Late parcels', 'Parcels'))
    put('notes/notepads/index.md', '* [shop](shop/index.md)\n* [rebuild](rebuild/index.md)\n')
    sticky(`${board}/${old}`, 'Labels', ' See assets/a.png and [plan](../../plan.md).'); fs.rmSync(path.join(cwd, board, old, 'AGENTS.md'))
    const before = files()
    const broken = s('broken'), dead = s('dead')
    assert.deepEqual([broken.failed, dead.failed], [true, true])
    for (const part of [/a line for rebuild\/index\.md/, /a line for 2026-01-01-0000-gone\/STICKY\.md/, /names assets\/a\.png, which is not there/, /names \.\.\/\.\.\/plan\.md, which lies outside/]) assert.match(broken.text, part)
    for (const part of [/labels: no line[\s\S]*\* \[Labels\]\(2026-12-01-0800-labels\/STICKY\.md\) - About it\./, /late-parcels: its line[\s\S]*\* \[Late parcels\]/, /labels: no AGENTS\.md/]) assert.match(dead.text, part)
    assert.equal(s('broken', 'pi').failed, false)
    assert.deepEqual(files(), before)
  })

  it('says so when two notepads share a name, a notepad is unknown, or a folder may not be read', () => {
    put('notes/notepads/second/index.md', '---\nnotepad: pi\n---\n')
    const two = s('list', 'pi')
    assert.ok(two.failed && /2 notepads are called "pi"[\s\S]*notes\/notepads\/second/.test(two.text), two.text)
    assert.equal(s('list', 'notes/notepads/second').failed, false)
    assert.match(s('list', 'moon').text, /No notepad "moon"/)
    const own = ['fs.glob:notes/notepads/**', 'fs.read:**'] // a project's own list replaces the grants that follow the roots
    config({ vars: { roots: ['notes/notepads', 'elsewhere'] }, run: { command: '.crunes/notepad/index.rune.js', permissions: { allow: own } } })
    assert.match(s('list').text, /Could not look into:\s+- elsewhere\/\*\*/)
    assert.equal(s('broken', 'notes/notepads/second').failed, true)
  })
})
