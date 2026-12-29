import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { groups, detail, stateFaults } from '../src/tracker.js'

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const besideThis = path.resolve(pluginDir, '../../../crunes-cli/dist/cli.js')
const cli = fs.existsSync(besideThis) ? besideThis : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
const { runes: { tracker: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('tracker.js', () => {
  it('shows questions for the owner first, and loses no task', () => {
    const tasks = [{ state: 'next' }, { state: 'waiting', waiting_for: 'x' }, { state: 'waiting', question: 'Which?' }, { state: 'doing' }, { state: 'soon' }]
    assert.deepEqual(groups(tasks).map(([h, some]) => [h, some.length]), [['Questions for the owner', 1], ['Doing', 1], ['Next', 1], ['Waiting', 1], ['Without a proper state', 1]])
    assert.equal(groups([]).length, 4)
    assert.deepEqual(detail({ state: 'waiting', question: 'Which?', waiting_for: 'the plan' }, false), ['Question: Which?', 'Waits for: the plan'])
    assert.deepEqual(detail({ state: 'dropped', result: 'Nobody needs it.' }, true), ['dropped: Nobody needs it.'])
  })

  it('finds states that do not fit', () => {
    assert.deepEqual(stateFaults({ state: 'next' }, false, 'Next'), [])
    assert.deepEqual(stateFaults({ state: 'waiting', question: 'Which?' }, false, 'Waiting'), [])
    assert.deepEqual(stateFaults({ state: 'done', result: 'Works.' }, true, ''), [])
    const wrong = [[{}, false, 'Next', /state is ""/], [{ state: 'soon' }, false, 'Next', /not one of/], [{ state: 'next' }, true, '', /lies in the archive/], [{ state: 'done', result: 'x' }, false, '', /does not lie in the archive/],
      [{ state: 'doing' }, false, 'Next', /stands under "Next"/], [{ state: 'waiting' }, false, 'Waiting', /neither question nor waiting_for/], [{ state: 'next', question: 'Which?' }, false, 'Next', /still has question/], [{ state: 'dropped' }, true, '', /no result/]]
    for (const [task, archived, heading, says] of wrong) assert.match(stateFaults(task, archived, heading).join(), says)
  })
})

describe('the plugin stands on its own and only reads', () => {
  it('has no word of one setup and no write in its code', () => {
    for (const f of fs.readdirSync(path.join(pluginDir, 'src'))) {
      const code = fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8')
      assert.doesNotMatch(code, /session|toolkit/i, f)
      assert.doesNotMatch(code, /\bfs\.(?!glob\b|read\b|stat\b)\w+|\b(?:shell|sqlite|http|fetch)\b/, f)
      for (const [, from] of code.matchAll(/from '([^']+)'/g)) assert.ok(['@utils', './items.js', './commands.js', './tracker.js'].includes(from), `${f} imports ${from}`)
    }
  })

  it('may read exactly its default folders', () => {
    assert.deepEqual(shipped.vars.roots, ['toolkit/trackers', 'toolkit/sessions/*/trackers'])
    assert.deepEqual(shipped.run.permissions.allow, ['fs.glob:${vars:roots}/**', 'fs.read:${vars:roots}/**'])
  })
})

describe('tracker rune, with the permissions the plugin ships', () => {
  let cwd
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); fs.writeFileSync(path.join(cwd, file), text) }
  // Failure is `not 0`: crunes ends with 1, and Volta on Windows passes that on as 126.
  const t = (...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'tracker', ...args], { cwd, encoding: 'utf8' }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const dir = 'toolkit/trackers/shop'
  const task = (at, title, fields) => {
    put(`${dir}/${at}/TASK.md`, `---\ntitle: ${title}\ndescription: About it.\nauthor: owner\n${fields}\n---\nWhat to do.\n`)
    put(`${dir}/${at}/README.md`, 'See [TASK.md](TASK.md).\n'); put(`${dir}/${at}/AGENTS.md`, 'No permission.\n')
  }
  const line = (title, id) => `* [${title}](${id}/TASK.md) - About it.\n`

  before(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-test-'))
    fs.cpSync(path.join(pluginDir, 'src'), path.join(cwd, '.crunes', 'tracker'), { recursive: true })
    // An installed plugin may always load its own files; here it runs as a project's rune, which needs a grant for that.
    const allow = [...shipped.run.permissions.allow, ...['items', 'commands', 'tracker'].map(f => `fs.read:./.crunes/tracker/${f}.js`)]
    put('.crunes/config.json', JSON.stringify({ runes: { tracker: { vars: shipped.vars, run: { command: '.crunes/tracker/index.rune.js', permissions: { allow } } } } }))
  })
  after(() => fs.rmSync(cwd, { recursive: true, force: true }))

  it('lists by state in the order of the index, keeps the archive apart, and finds what does not fit', () => {
    put(`${dir}/index.md`, '---\ntracker: shop\n---\n# shop\n\n* [Tasks](tasks/index.md)\n* [Archive](tasks-archive/index.md)\n')
    task('tasks/2026-01-01-0900-old', 'Old but first', 'state: next'); task('tasks/2026-01-05-0900-new', 'New', 'state: next')
    task('tasks/2026-01-03-0900-ask', 'Colours', 'state: waiting\nquestion: Which one?'); task('tasks-archive/2026-01-02-0900-gone', 'Fax', 'state: dropped\nresult: Nobody faxes.')
    const good = `# Tasks\n\n## Doing\n\n## Next\n${line('Old but first', '2026-01-01-0900-old')}${line('New', '2026-01-05-0900-new')}\n## Waiting\n${line('Colours', '2026-01-03-0900-ask')}`
    put(`${dir}/tasks/index.md`, good)
    put(`${dir}/tasks-archive/index.md`, `# Archive\n\n${line('Fax', '2026-01-02-0900-gone')}`)

    const open = t('list')
    assert.match(open.text, /## shop \(3\)[\s\S]*Questions for the owner \(1\)[\s\S]*Which one\?[\s\S]*Doing \(0\)[\s\S]*Next \(2\)[\s\S]*Old but first[\s\S]*New/)
    assert.doesNotMatch(open.text, /Fax/)
    assert.match(t('list', '--archive').text, /tasks-archive[\s\S]*Fax[\s\S]*dropped: Nobody faxes/)
    assert.match(t('read', 'ask').text, /no permission[\s\S]*What to do/)
    assert.match(t('search', 'faxes').text, /1 found[\s\S]*archived/)
    const fine = [t('broken'), t('dead')]
    assert.deepEqual(fine.map(r => r.failed), [false, false], fine.map(r => r.text).join())
    assert.match(fine[1].text, /4 tasks in 1 tracker/)

    task('tasks/2026-01-05-0900-new', 'New', 'state: doing')
    task('tasks-archive/2026-01-02-0900-gone', 'Fax', 'state: done')
    put(`${dir}/tasks/index.md`, good + line('Lost', '2026-01-09-0900-lost'))
    const dead = t('dead'), broken = t('broken')
    assert.deepEqual([dead.failed, broken.failed], [true, true])
    for (const part of [/new: is doing, but its line stands under "Next"/, /gone: is closed, but has no result/]) assert.match(dead.text, part)
    assert.match(broken.text, /tasks\/index\.md: a line for 2026-01-09-0900-lost\/TASK\.md/)
  })
})
