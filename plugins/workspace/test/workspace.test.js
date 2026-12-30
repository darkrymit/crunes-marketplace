import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { templates } from '../src/templates.js'

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const besideThis = path.resolve(pluginDir, '../../../crunes-cli/dist/cli.js')
const cli = fs.existsSync(besideThis) ? besideThis : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
const { runes: { workspace: shipped } } = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))

describe('the plugin stands on its own', () => {
  it('says nothing of other plugins it may stand beside', () => {
    for (const f of ['README.md', 'src/templates.js', 'src/index.rune.js', 'src/worktrees.js', ...fs.readdirSync(path.join(pluginDir, 'docs'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)]) {
      assert.doesNotMatch(fs.readFileSync(path.join(pluginDir, f), 'utf8'), /tracker|notepad|messenger|stick(?:y|ies)|toolkit/i, f)
    }
  })

  it('may run git and nothing else, and no part of git that sends, fetches or throws away', () => {
    const run = shipped.run.permissions.allow.filter(p => p.startsWith('shell.run:'))
    for (const p of run) assert.match(p, /^shell\.run:git -C \* (?:worktree (?:add|move|remove) \*|status --porcelain --branch|log -1 \*|rev-parse \*|rev-list --count \*|show-ref \*|symbolic-ref --short \*)$/)
    assert.doesNotMatch(fs.readFileSync(path.join(pluginDir, 'src/worktrees.js'), 'utf8'), /--force/)
  })

  it('shows in its layout the very files it writes', () => {
    const page = fs.readFileSync(path.join(pluginDir, 'docs/specs/layout.md'), 'utf8').replaceAll('\r\n', '\n')
    const named = Object.values(templates.named).map(text => text.replaceAll('<name>', '<workspace>'))
    for (const text of [...Object.values(templates.place), ...named, ...Object.values(templates.item)]) assert.ok(page.includes(`~~~markdown\n${text}~~~`), text)
  })

  it('shares its code with the tracker, letter for letter', () => {
    for (const f of ['items.js', 'commands.js', 'write.js']) assert.equal(fs.readFileSync(path.join(pluginDir, 'src', f), 'utf8'), fs.readFileSync(path.join(pluginDir, '..', 'tracker', 'src', f), 'utf8'), f)
  })
})

/** A project with a repository inside it, and the rune with the permissions the plugin ships. */
function project() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'workspace-test-'))
  const at = file => path.join(cwd, file)
  const put = (file, text) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text) }
  const text = file => fs.readFileSync(at(file), 'utf8')
  const git = (dir, ...args) => execFileSync('git', args, { cwd: at(dir), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  // Failure is `not 0`: crunes ends with 1, and Volta on Windows passes that on as 126.
  const say = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'workspace', ...args], { cwd, encoding: 'utf8', input }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
  const t = (...args) => say('', ...args)
  const ok = r => { assert.equal(r.failed, false, r.text); return r.text }
  const fails = (says, r) => assert.ok(r.failed && says.test(r.text), r.text)
  // An installed plugin may always load its own files; here it runs as a project's rune, which needs a grant for that.
  const allow = [...shipped.run.permissions.allow, 'fs.read:./.crunes/workspace/**']
  const config = (hooks = [], more = {}) => put('.crunes/config.json', JSON.stringify({ runes: { workspace: { vars: { ...shipped.vars, hooks }, run: { command: '.crunes/workspace/index.rune.js', permissions: { allow } } }, ...more } }))
  const repo = (dir, name) => {
    fs.mkdirSync(at(dir), { recursive: true })
    git(dir, 'init', '-b', 'main'); git(dir, 'config', 'user.email', 'test@example.com'); git(dir, 'config', 'user.name', 'Test'); git(dir, 'config', 'core.autocrlf', 'false')
    put(`${dir}/${name}.txt`, name); git(dir, 'add', `${name}.txt`); git(dir, 'commit', '-m', `${name} begins`)
  }
  fs.cpSync(path.join(pluginDir, 'src'), at('.crunes/workspace'), { recursive: true })
  config()
  return { at, put, text, git, say, t, ok, fails, config, repo, end: () => fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 5 }) }
}

describe('worktrees', () => {
  let p
  before(() => { p = project(); p.repo('.', 'shop'); p.repo('api', 'api') })
  after(() => p.end())

  it('makes worktrees of the project and of a repository inside it', () => {
    const { t, ok, fails, text, git, at } = p
    fails(/a workspace, there is none here yet: crunes run workspace init <name>[\s\S]*--description/, t('worktree', 'new', 'shop', 'x'))
    ok(t('init', 'shop'))
    for (const group of ['worktree', 'session']) for (const check of ['broken', 'dead']) ok(t(group, check, '--all'))
    assert.match(ok(t('worktree', 'new', 'shop', 'fix-timers', '--description', 'Timers stop too early.')), /^workspaces\/shop\/worktrees\/fix-timers\/\nBranch fix-timers, from main\s*$/)
    ok(t('worktree', 'new', 'shop', 'api-errors', '--description', 'Errors say what is wrong.', '--repo', 'api', '--branch', 'fix/errors'))
    assert.ok(fs.existsSync(at('workspaces/shop/worktrees/fix-timers/shop.txt')) && fs.existsSync(at('workspaces/shop/worktrees/api-errors/api.txt')))
    assert.equal(git('workspaces/shop/worktrees/api-errors', 'branch', '--show-current'), 'fix/errors')
    assert.equal(text('workspaces/shop/worktrees/index.md'), '# Worktrees\n\n* [api-errors](api-errors/) - Errors say what is wrong.\n* [fix-timers](fix-timers/) - Timers stop too early.\n')
    assert.doesNotMatch(git('.', 'status', '--porcelain', '-uall'), /fix-timers|api-errors/)

    p.put('workspaces/shop/worktrees/fix-timers/note.txt', 'x')
    const list = ok(t('worktree', 'list', 'shop'))
    assert.match(list, /## shop \(2\) · workspaces\/shop\/worktrees\/\n- \*\*api-errors\*\* - Errors say what is wrong\.\n  `shop\/api-errors` · api · branch fix\/errors · clean\n- \*\*fix-timers\*\* - Timers stop too early\.\n  `shop\/fix-timers` · workspace-test-\w+ · branch fix-timers · 1 unsaved file\s*$/)
    assert.match(ok(t('worktree', 'read', 'shop/fix-timers')), /Last commit: \w+ shop begins, [\s\S]*Folder: workspaces\/shop\/worktrees\/fix-timers\/\nUnsaved:\n  \?\? note\.txt/)
    assert.match(ok(t('worktree', 'read', 'workspaces\\shop\\worktrees\\api-errors')), /Repository: .*\/api\//)
    assert.match(ok(t('worktree', 'search', 'shop', 'errors', 'api')), /## 1 found\n- \*\*api-errors/)
    assert.match(ok(t('worktree', 'search', '--all', 'moon')), /Nothing holds all of: moon/)
    assert.match(ok(t('list')), /\*\*shop\*\* \(2 worktrees, 0 sessions\) - Where work on shop happens\./)
  })

  it('makes nothing when something does not fit', () => {
    const { t, fails, git } = p
    const before = git('.', 'worktree', 'list') + git('.', 'branch')
    for (const [args, says] of [
      [['shop'], /a name\n- --description/], [['shop', 'a b', '--description', 'x'], /"a b" is none/], [['shop', '../x', '--description', 'x'], /is none/], [['shop', 'Fix-Timers', '--description', 'x'], /another name: shop\/Fix-Timers is there already/],
      [['moon', 'x', '--description', 'x'], /No workspace "moon"[\s\S]*- shop/], [['shop', 'x', '--description', 'x', '--repo', 'nothing'], /a --repo that is a repository/], [['shop', 'x', '--description', 'x', '--repo', '../..'], /a --repo that is a repository/], [['shop', 'x', '--description', 'x', '--repo', 'workspaces'], /a --repo that is a repository/],
      [['shop', 'x', '--description', 'x', '--branch', '$(touch bad)'], /a --branch git can use/], [['shop', 'x', '--description', 'x', '--from=--force'], /a --from git can use/], [['shop', 'x', '--description', 'x', '--from', 'nowhere'], /invalid reference: nowhere/],
      [['shop', 'x', '--description', 'x', '--branch', 'main'], /already (?:checked out|used by worktree)/], [['shop', 'x', '--description', 'x', '--branch', 'fix-timers', '--from', 'main'], /is there already, so --from/],
    ]) fails(says, t('worktree', 'new', ...args))
    assert.equal(git('.', 'worktree', 'list') + git('.', 'branch'), before)
    for (const [args, says] of [[['list', 'shop/fix-timers'], /is one worktree\. Read it/], [['read', 'shop'], /is a whole workspace\. Name one worktree/], [['read', 'shop/fix'], /no worktree in shop is called fix\. See: crunes run workspace worktree list shop/], [['dead'], /or --all/], [['search', 'shop'], /Say where and what/]]) fails(says, t('worktree', ...args))
    assert.match(t('worktree').text, /restore[\s\S]*Take a worktree out of the archive/)
  })

  it('puts one aside with everything unsaved in it, and takes it back', () => {
    const { t, ok, fails, text, git, put } = p
    put('workspaces/shop/worktrees/fix-timers/shop.txt', 'changed')
    fails(/2 unsaved files\. To put it aside .*: crunes run workspace worktree archive shop\/fix-timers/, t('worktree', 'remove', 'shop/fix-timers'))
    ok(t('worktree', 'archive', 'shop/fix-timers'))
    const away = 'workspaces/shop/worktrees-archive/fix-timers'
    assert.equal(text(`${away}/note.txt`) + text(`${away}/shop.txt`), 'xchanged')
    assert.equal(git(away, 'branch', '--show-current'), 'fix-timers')
    assert.doesNotMatch(text('workspaces/shop/worktrees/index.md'), /timers/)
    assert.doesNotMatch(git('.', 'status', '--porcelain', '-uall'), /fix-timers/)
    assert.match(ok(t('worktree', 'list', 'shop', '--archive')), /## shop, archive \(1\)[\s\S]*Timers stop too early\.[\s\S]*2 unsaved files/)
    fails(/is in the archive already/, t('worktree', 'archive', 'shop/fix-timers'))
    fails(/is there already/, t('worktree', 'new', 'shop', 'fix-timers', '--description', 'x'))
    for (const check of ['broken', 'dead']) ok(t('worktree', check, '--all'))
    ok(t('worktree', 'restore', 'shop/fix-timers'))
    assert.equal(text('workspaces/shop/worktrees/fix-timers/shop.txt'), 'changed')
    ok(t('worktree', 'archive', 'shop/api-errors')); ok(t('worktree', 'restore', 'shop/api-errors'))
    assert.equal(git('workspaces/shop/worktrees/api-errors', 'branch', '--show-current'), 'fix/errors')
  })

  it('removes only what is found somewhere else too', () => {
    const { t, ok, fails, git, put, at, text } = p
    ok(t('worktree', 'new', 'shop', 'gone', '--description', 'Soon gone.'))
    const dir = 'workspaces/shop/worktrees/gone'
    git(dir, 'checkout', '--detach'); put(`${dir}/shop.txt`, 'loose'); git(dir, 'commit', '-am', 'on no branch')
    assert.match(ok(t('worktree', 'list', 'shop')), /`shop\/gone` · \S+ · no branch · clean/)
    fails(/1 commit on no branch/, t('worktree', 'remove', 'shop/gone'))
    git(dir, 'branch', 'kept')
    git(dir, 'checkout', 'gone')
    assert.match(ok(t('worktree', 'remove', 'shop/gone')), /Removed: shop\/gone\. The branch gone stays\./)
    assert.ok(!fs.existsSync(at(dir)) && git('.', 'branch', '--list', 'gone', 'kept').includes('kept'))
    assert.doesNotMatch(text('workspaces/shop/worktrees/index.md'), /gone/)
    assert.match(ok(t('worktree', 'new', 'shop', 'gone', '--description', 'Back again.')), /Branch gone, which was there already/)
  })

  it('continues a branch only the remote has, and begins others at its main branch', () => {
    const { t, ok, git, at } = p
    git('.', 'clone', '-q', 'api', 'remote-copy'); fs.renameSync(at('remote-copy'), at('web'))
    git('web', 'config', 'user.email', 'test@example.com'); git('web', 'config', 'user.name', 'Test')
    git('api', 'branch', 'theirs'); git('web', 'fetch', '-q')
    assert.match(ok(t('worktree', 'new', 'shop', 'theirs', '--description', 'x', '--repo', 'web')), /Branch theirs, from origin\/theirs/)
    assert.match(ok(t('worktree', 'new', 'shop', 'ours', '--description', 'x', '--repo', 'web')), /Branch ours, from origin\/main/)
  })

  it('finds what people do by hand', () => {
    const { t, ok, fails, git, put, at, text } = p
    const at2 = 'workspaces/shop/worktrees'
    git('.', 'worktree', 'add', '-q', `${at2}/by-hand`)
    fs.mkdirSync(at(`${at2}/no-worktree`)); fs.rmSync(at(`${at2}/theirs`), { recursive: true, force: true })
    put(`${at2}/index.md`, `${text(`${at2}/index.md`).replace(' - Back again.', '')}`)
    const dead = t('worktree', 'dead', 'shop')
    for (const says of [/by-hand: no line in the index\.md beside it\. Add:\s+\* \[by-hand\]\(by-hand\/\)/, /gone: its line does not say what it is for/]) fails(says, dead)
    const broken = t('worktree', 'broken', '--all')
    for (const says of [/a line for theirs, which is not there\. Remove it: crunes run workspace worktree remove shop\/theirs/, /no-worktree: git cannot read it: it is no worktree of its own/]) fails(says, broken)
    ok(t('worktree', 'dead', 'shop/ours'))
    assert.match(ok(t('worktree', 'list', 'shop')), /`shop\/theirs` · its folder is gone/)
    fails(/git cannot read it/, t('worktree', 'remove', 'shop/no-worktree'))
    ok(t('worktree', 'remove', 'shop/theirs'))
    fs.rmdirSync(at(`${at2}/no-worktree`))
    ok(t('worktree', 'broken', '--all'))
  })

  it('tells hooks before and after, and lets one deny it before', () => {
    const { t, ok, fails, put, text, config, at } = p
    put('.crunes/log.cjs', "const fs = require('fs'); const s = fs.readFileSync(0, 'utf8'); fs.appendFileSync('seen.txt', s + '\\n'); const { event, item } = JSON.parse(s); if (item.title === event.slice(0, 6)) console.log(JSON.stringify({ decision: 'deny', reason: 'not now' }))\n")
    config(['log'], { log: { run: { command: 'node', argv: ['.crunes/log.cjs'] } } })
    ok(t('worktree', 'new', 'shop', 'told', '--description', 'x', '--repo', 'api'))
    const seen = { dir: 'workspaces/shop/worktrees/told', item: { title: 'told', description: 'x', branch: 'told', repo: 'api' } }
    assert.deepEqual(text('seen.txt').trim().split('\n').map(l => JSON.parse(l)), [{ event: 'before_create_worktree', ...seen }, { event: 'after_create_worktree', ...seen }])
    fails(/hook log said no: not now/, t('worktree', 'new', 'shop', 'before', '--description', 'x'))
    assert.equal(fs.existsSync(at('workspaces/shop/worktrees/before')), false)
    config()
  })
})

describe('sessions', () => {
  let p
  before(() => { p = project() })
  after(() => p.end())

  it('opens, lists, reads, searches and closes them, also where there is no repository', () => {
    const { t, say, ok, fails, text, at, put } = p
    ok(t('init', 'shop'))
    fails(/a title[\s\S]*--description[\s\S]*the text/, t('session', 'new', 'shop'))
    put('log.txt', 'nine minutes')
    const dir = ok(say('Find out why.', 'session', 'new', 'shop', 'Slow refresh', '--description', 'The list takes minutes.', '--tags', 'speed', '--reference', 'log.txt: One run')).trim()
    assert.match(dir, /^workspaces\/shop\/sessions\/\d{4}-\d{2}-\d{2}-\d{9}-slow-refresh\/$/)
    const id = dir.split('/').at(-2)
    assert.equal(text(`${dir}SESSION.md`), '---\ntitle: Slow refresh\ndescription: The list takes minutes.\nstatus: open\ntags: [speed]\n---\nFind out why.\n')
    // Whoever builds on sessions puts into them what they like.
    put(`${dir}desk/now.md`, 'See ../../elsewhere.md'); put(`${dir}README.txt`, 'x')
    for (const check of ['broken', 'dead']) ok(t('session', check, 'shop'))
    assert.match(ok(t('session', 'read', `shop/${id}`)), /asks nobody[\s\S]*Find out why\.[\s\S]*Files: `references\/log\.txt`\s*$/)
    assert.match(ok(t('session', 'list', 'shop')), new RegExp(`## shop \\(1\\)[^\\n]*\\n- \\*\\*Slow refresh\\*\\* - The list takes minutes\\.\\n  \`shop/${id}\` · open · #speed`))
    assert.match(ok(t('session', 'search', 'shop', 'nine')), /1 found/)
    assert.match(ok(t('list')), /\(0 worktrees, 1 session\)/)
    put(`${dir}assets/loose.png`, 'x')
    fails(/loose\.png has no line/, t('session', 'dead', `shop/${id}`))
    fs.rmSync(at(`${dir}assets`), { recursive: true })
    ok(t('session', 'archive', `shop/${id}`))
    assert.equal(text(`workspaces/shop/sessions-archive/${id}/desk/now.md`), 'See ../../elsewhere.md')
    assert.match(ok(t('session', 'list', 'shop', '--archive')), /· done/)
    ok(t('session', 'restore', `shop/${id}`)); ok(t('session', 'dead', '--all'))
    fails(/not a git repository/, t('worktree', 'new', 'shop', 'x', '--description', 'x'))
  })
})
