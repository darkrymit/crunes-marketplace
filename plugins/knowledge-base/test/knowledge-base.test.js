import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '../src')
const localCrunesCli = path.resolve(__dirname, '../../../../crunes-cli/dist/cli.js')

function runCrunes(cwd, args) {
  const useLocal = fs.existsSync(localCrunesCli)
  const cmd = process.execPath
  const cli = useLocal ? localCrunesCli : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
  const fullArgs = [cli, ...args]
  return execFileSync(cmd, fullArgs, { cwd, encoding: 'utf8' })
}

/** The permissions the plugin ships, and that to import its files, which only a rune of a project needs. */
const asProjectRune = manifest => ({ allow: [...manifest.runes['knowledge-base'].run.permissions.allow, 'fs.read:.crunes/runes/knowledge-base/**'] })

describe('knowledge-base (E2E isolate)', () => {
  it('reads every configured root with the grants the manifest ships', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../.crunes-package/manifest.json'), 'utf8'))
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-roots-'))
    try {
      fs.cpSync(srcDir, path.join(tmp, '.crunes', 'runes', 'knowledge-base'), { recursive: true })
      const rune = { vars: { roots: ['one', 'two/docs'] }, run: { command: '.crunes/runes/knowledge-base/index.rune.js', permissions: asProjectRune(manifest) } }
      fs.writeFileSync(path.join(tmp, '.crunes', 'config.json'), JSON.stringify({ format: '1', runes: { 'knowledge-base': rune } }), 'utf8')
      for (const root of rune.vars.roots) {
        const id = root.replace('/', '-')
        fs.mkdirSync(path.join(tmp, root), { recursive: true })
        fs.writeFileSync(path.join(tmp, root, 'index.md'), `---\nokf_version: "0.2"\nknowledge_base: ${id}\nknowledge_base_version: "0.1"\n---\n# Bundle ${id}\n\nText of ${id}.\n`, 'utf8')
      }

      const listOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'list'])
      assert.match(listOut, /Bundle one/)
      assert.match(listOut, /Bundle two-docs/)
      assert.doesNotMatch(listOut, /could not search/)
      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'folder', 'read', 'two-docs']), /Text of two-docs/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('fills in a template from the values of its bundle, and says so when it cannot', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../.crunes-package/manifest.json'), 'utf8'))
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-template-'))
    const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true }); fs.writeFileSync(path.join(tmp, file), text) }
    const read = (...refs) => runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'read', ...refs])
    try {
      fs.cpSync(srcDir, path.join(tmp, '.crunes', 'runes', 'knowledge-base'), { recursive: true })
      write('.crunes/config.json', JSON.stringify({ runes: { 'knowledge-base': { vars: manifest.runes['knowledge-base'].vars, run: { command: '.crunes/runes/knowledge-base/index.rune.js', permissions: asProjectRune(manifest) } } } }))
      write('docs/knowledge-bases/index.md', '---\nknowledge_base: t\nknowledge_base_version: "0.1"\n---\n# T\n')
      write('docs/knowledge-bases/values.json', JSON.stringify({ team: { name: 'A & B' }, services: [{ name: 'web', port: 80 }, { name: 'db', port: 5432 }], beta: false }))
      write('docs/knowledge-bases/services.md', '---\ntype: spec\nknowledge_base_template: mustache\n---\n# {{team.name}}\n\n{{#services}}\n- {{name}} of {{team.name}}: {{port}}\n{{/services}}\n{{#beta}}\n## Beta\n{{/beta}}\n{{^beta}}\n## Done\n{{/beta}}\n')
      write('docs/knowledge-bases/wrong.md', '---\nknowledge_base_template: mustache\n---\n# Wrong\n\n{{#services}}{{colour}}{{/services}}\n')
      write('docs/knowledge-bases/plain.md', '---\ntype: spec\n---\n# Plain {{team.name}}\n\nSee [services](/services.md).\n')

      const page = read('t/services')
      assert.match(page, /# A & B\n\n- web of A & B: 80\n- db of A & B: 5432\n## Done/)
      assert.doesNotMatch(page, /Beta|\{\{/)
      assert.match(read('t/plain'), /# Plain \{\{team\.name\}\}[\s\S]*## Done/) // the brief of the linked page is filled in too
      assert.match(read('t/wrong'), /! not filled in, shown as written: no value for \{\{colour\}\}[\s\S]*\{\{#services\}\}/)
      write('docs/knowledge-bases/part.md', '---\nknowledge_base_template: mustache\n---\n{{>other}}\n')
      write('docs/knowledge-bases/none.md', '---\nknowledge_base_template: mustache\n---\n{{nothing}}\n')
      write('docs/knowledge-bases/values.json', JSON.stringify({ team: { name: 'A & B' }, services: [], beta: false, nothing: null }))
      assert.match(read('t/part'), /! not filled in[^\n]*cannot include/)
      assert.match(read('t/none'), /! not filled in[^\n]*no value for \{\{nothing\}\}/)
      fs.rmSync(path.join(tmp, 'docs/knowledge-bases/values.json'))
      assert.match(read('t/services'), /there is no docs\/knowledge-bases\/values\.json/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('finds nothing wrong in the pages that plugins ship, and crunes docs can show them', () => {
    const plugins = path.resolve(__dirname, '../..')
    const withPages = fs.readdirSync(plugins).filter(name => fs.existsSync(path.join(plugins, name, 'docs/index.md')))
    assert.ok(['knowledge-base', 'messenger', 'notepad', 'tracker'].every(name => withPages.includes(name)))
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-docs-'))
    const env = { ...process.env, CRUNES_STORE: path.join(tmp, 'store'), CRUNES_NO_GLOBAL: '1' }
    const cli = fs.existsSync(localCrunesCli) ? localCrunesCli : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
    const crunes = (...args) => execFileSync(process.execPath, [cli, '-p', ...args], { cwd: tmp, encoding: 'utf8', env })
    const each = value => Object.fromEntries(withPages.map(name => [`crunes@${name}`, value(name)]))
    try {
      fs.mkdirSync(path.join(tmp, '.crunes'), { recursive: true })
      fs.mkdirSync(path.join(tmp, 'store'))
      for (const name of withPages) fs.cpSync(path.join(plugins, name, 'docs'), path.join(tmp, 'docs/knowledge-bases', name), { recursive: true })
      fs.writeFileSync(path.join(tmp, '.crunes/config.json'), JSON.stringify({ plugins: each(() => true) }))
      fs.writeFileSync(path.join(tmp, 'store/packages.json'), JSON.stringify({ format: '1', plugins: each(name => ({ version: '0', path: path.join(plugins, name) })), libraries: {} }))

      for (const check of ['broken', 'dead']) assert.match(crunes('run', 'knowledge-base', 'page', check, '--all'), /✓/)
      const pages = JSON.parse(crunes('docs', 'read', ...withPages.map(name => `${name}/*/*`), '--format', 'json'))
      const files = withPages.flatMap(name => fs.readdirSync(path.join(plugins, name, 'docs'), { recursive: true }).filter(f => f.endsWith('.md') && !f.endsWith('index.md')))
      assert.equal(pages.length, files.length)
      for (const { reference, title, description, text } of pages) {
        const [name, folder, page] = reference.split('/')
        const index = fs.readFileSync(path.join(plugins, name, 'docs', folder, 'index.md'), 'utf8').replaceAll('\r\n', '\n')
        assert.ok(index.includes(`* [${title}](/${folder}/${page}.md) - ${description}\n`), `${reference} in its index`)
        assert.doesNotMatch(text.replace(/~~~[\s\S]*?~~~|```[\s\S]*?```|`[^`\n]*`/g, ''), /\]\(knowledge-base:/, `${reference} has its links as references`)
      }
      assert.match(pages.find(p => p.reference === 'knowledge-base/recipes/begin').text, /folders of this project: `docs\/knowledge-bases`/)
      assert.match(pages.find(p => p.reference === 'knowledge-base/recipes/links').text, /knowledge-base page broken --all/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('writes a page and a folder that its own checks find nothing wrong with', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../.crunes-package/manifest.json'), 'utf8'))
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-write-'))
    const cli = fs.existsSync(localCrunesCli) ? localCrunesCli : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
    const run = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'knowledge-base', ...args], { cwd: tmp, encoding: 'utf8', input }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
    const base = path.join(tmp, 'docs/knowledge-bases/app')
    const text = file => fs.readFileSync(path.join(base, file), 'utf8')
    const files = () => fs.readdirSync(base, { recursive: true }).sort().map(f => `${f} ${fs.statSync(path.join(base, f)).isFile() ? text(f) : ''}`)
    try {
      fs.cpSync(srcDir, path.join(tmp, '.crunes', 'runes', 'knowledge-base'), { recursive: true })
      fs.writeFileSync(path.join(tmp, '.crunes/config.json'), JSON.stringify({ runes: { 'knowledge-base': { vars: manifest.runes['knowledge-base'].vars, run: { command: '.crunes/runes/knowledge-base/index.rune.js', permissions: asProjectRune(manifest) } } } }))
      fs.mkdirSync(base, { recursive: true })
      fs.writeFileSync(path.join(base, 'README.md'), 'For people.\n')
      fs.writeFileSync(path.join(base, 'index.md'), '---\nknowledge_base: app\n---\n# App\n\nThe app.\n\n## About this knowledge base\n\n* [README](README.md) - For people.\n')

      const kept = files()
      for (const [input, args, says] of [
        ['x', ['page', 'new', 'app/auth/decisions', 'Sessions', '--description', 'x'], /no folder app\/auth\. Make it first:\s+crunes run knowledge-base folder new app\/auth /],
        ['', ['folder', 'new', 'app/auth/decisions', 'Decisions', '--description', 'x'], /no folder app\/auth\. Make it first/],
        ['', ['page', 'new', 'app'], /a title[\s\S]*--description[\s\S]*the text/], ['', ['folder', 'new', 'app/Two Words'], /small letters[\s\S]*a title[\s\S]*--description/],
        ['x', ['page', 'new', 'app', 'Index', '--description', 'x'], /meaning of its own/], ['x', ['page', 'new', 'app', 'Привіт', '--description', 'x'], /a letter from a to z/],
        ['x', ['page', 'new', 'moon', 'X', '--description', 'x'], /not found\. Known bundles: app/], ['', ['folder', 'new', 'app', 'X', '--description', 'x'], /names no folder/],
      ]) { const r = run(input, ...args); assert.ok(r.failed && says.test(r.text), args.join(' ') + r.text) }
      assert.deepEqual(files(), kept)

      const ok = r => { assert.equal(r.failed, false, r.text); return r.text }
      ok(run('', 'folder', 'new', 'app/auth', 'Sign-in', '--description', 'How people sign in.'))
      ok(run('', 'folder', 'new', 'app/auth/decisions', 'Decisions', '--description', 'Why it works this way.'))
      assert.match(ok(run('Ends `daily`: "always" $now.\n\n## Why\n\nA shared computer.', 'page', 'new', 'app/auth/decisions', 'Sessions: one day', '--description', 'Why: they end.', '--tags', 'Auth, #login')), /app\/auth\/decisions\/sessions-one-day /)
      assert.equal(text('auth/decisions/sessions-one-day.md'), '---\ntype: decision\ntitle: "Sessions: one day"\ndescription: "Why: they end."\ntags: [auth, login]\n---\n# Sessions: one day\n\nEnds `daily`: "always" $now.\n\n## Why\n\nA shared computer.\n')
      assert.equal(text('auth/decisions/index.md'), '# Decisions\n\nWhy it works this way.\n\n* [Sessions: one day](/auth/decisions/sessions-one-day.md) - Why: they end.\n')
      ok(run('# Overview\n\nAll of it.', 'page', 'new', 'app/auth', 'Overview', '--description', 'The whole.'))
      assert.equal(text('auth/index.md'), '# Sign-in\n\nHow people sign in.\n\n* [Overview](/auth/overview.md) - The whole.\n* [Decisions](/auth/decisions/) - Why it works this way.\n')
      assert.match(text('auth/overview.md'), /^---\ntype: page\n[\s\S]*---\n# Overview\n\nAll of it\.\n$/)
      ok(run('x', 'page', 'new', 'docs/knowledge-bases/app', 'Start', '--description', 'Where to begin.'))
      ok(run('', 'folder', 'new', 'app/specs', 'Specs', '--description', 'Facts.'))
      assert.equal(text('index.md'), '---\nknowledge_base: app\n---\n# App\n\nThe app.\n\n## Categories\n\n* [Sign-in](/auth/) - How people sign in.\n* [Specs](/specs/) - Facts.\n\n## Documents\n\n* [Start](/start.md) - Where to begin.\n\n## About this knowledge base\n\n* [README](README.md) - For people.\n')
      assert.match(run('x', 'page', 'new', 'app', 'Start!', '--description', 'x').text, /app\/start is there already/)
      assert.match(run('', 'folder', 'new', 'app/specs', 'Specs', '--description', 'x').text, /app\/specs is there already/)
      for (const check of ['broken', 'dead']) ok(run('', 'page', check, '--all'))
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('makes a knowledge base with the rules of the layout, as an installed plugin', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-init-'))
    const plugin = path.resolve(__dirname, '..')
    const cli = fs.existsSync(localCrunesCli) ? localCrunesCli : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
    const env = { ...process.env, CRUNES_STORE: path.join(tmp, 'store'), CRUNES_NO_GLOBAL: '1' }
    const run = (input, ...args) => { const r = spawnSync(process.execPath, [cli, '-p', 'run', 'knowledge-base', ...args], { cwd: tmp, encoding: 'utf8', input, env }); return { failed: r.status !== 0, text: r.stdout + r.stderr } }
    const place = path.join(tmp, 'docs/knowledge-bases')
    const text = file => fs.readFileSync(path.join(place, file), 'utf8')
    const config = more => fs.writeFileSync(path.join(tmp, '.crunes/config.json'), JSON.stringify({ plugins: { 'crunes@knowledge-base': true }, ...more }))
    try {
      fs.mkdirSync(path.join(tmp, '.crunes'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'store'))
      config({})
      fs.writeFileSync(path.join(tmp, 'store/packages.json'), JSON.stringify({ format: '1', plugins: { 'crunes@knowledge-base': { version: '0', path: plugin } }, libraries: {} }))
      const ok = r => { assert.equal(r.failed, false, r.text); return r.text }

      assert.match(run('', 'init', 'Two Words').text, /small letters[\s\S]*a title[\s\S]*--description/)
      assert.equal(fs.existsSync(place), false)
      ok(run('', 'init', 'app', 'The app', '--description', 'How the $& app works.'))
      const files = dir => fs.readdirSync(path.join(place, dir), { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => f.endsWith('.md')).sort()
      assert.deepEqual(files('.'), ['AGENTS.md', 'README.md', 'app/AGENTS.md', 'app/README.md', 'app/index.md', 'app/specs/index.md', 'app/specs/knowledge-base.md', 'index.md'])
      for (const f of files('.').filter(f => !f.includes('specs/'))) assert.doesNotMatch(text(f), /<name>|<What/, f)
      assert.match(text('app/README.md'), /^# Knowledge base: app\nHow the \$& app works\. \[index\.md\]/)
      assert.equal(text('index.md'), '# Knowledge bases\n\n* [The app](app/index.md) - How the $& app works.\n')

      const layout = fs.readFileSync(path.join(plugin, 'docs/specs/layout.md'), 'utf8').replaceAll('\r\n', '\n')
      const copy = text('app/specs/knowledge-base.md')
      const headings = t => t.replace(/```[\s\S]*?```/g, '').match(/^#+ .*$/gm)
      assert.deepEqual(headings(copy), [...headings(layout), '## Registered extensions'])
      assert.equal(copy.match(/^<!--/gm).length, 1)
      const strong = t => t.match(/^\*\*(?:OKF|KB|EXT).*$/gm)
      assert.deepEqual(strong(copy), strong(layout))

      for (const check of ['broken', 'dead']) ok(run('', 'page', check, '--all'))
      ok(run('', 'folder', 'new', 'app/decisions', 'Decisions', '--description', 'Why.'))
      ok(run('x', 'page', 'new', 'app/decisions', 'First', '--description', 'x'))
      ok(run('', 'init', 'other', 'Other', '--description', 'Another.'))
      assert.match(text('index.md'), /\(app\/index\.md\).*\n\* \[Other\]\(other\/index\.md\) - Another\.\n$/)
      for (const check of ['broken', 'dead']) ok(run('', 'page', check, '--all'))
      assert.match(run('', 'init', 'app', 'x', '--description', 'x').text, /app is there already/)

      config({ runes: { 'crunes@knowledge-base:knowledge-base': { vars: { roots: ['docs/knowledge-bases', 'engine/docs'] } } } })
      assert.match(run('', 'init', 'engine', 'Engine', '--description', 'x').text, /--at, one of the folders in `roots`: docs\/knowledge-bases, engine\/docs/)
      ok(run('', 'init', 'engine', 'Engine', '--description', 'x', '--at', 'engine/docs/'))
      assert.ok(fs.existsSync(path.join(tmp, 'engine/docs/engine/specs/knowledge-base.md')))
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('keeps every layout free of links to other pages, because projects copy it', () => {
    const plugins = path.resolve(__dirname, '../..')
    for (const name of ['knowledge-base', 'messenger', 'notepad', 'tracker']) {
      const text = fs.readFileSync(path.join(plugins, name, 'docs/specs/layout.md'), 'utf8').replace(/~~~[\s\S]*?~~~|```[\s\S]*?```|`[^`\n]*`/g, '')
      assert.deepEqual(text.match(/\]\((?!https?:)[^)]*\)/g) ?? [], [], name)
    }
  })

  it('lists bundles, reads a document, and checks links', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-test-'))
    try {
      fs.mkdirSync(path.join(tmp, '.crunes', 'runes'), { recursive: true })
      fs.cpSync(srcDir, path.join(tmp, '.crunes', 'runes', 'knowledge-base'), { recursive: true })
      fs.writeFileSync(
        path.join(tmp, '.crunes', 'config.json'),
        JSON.stringify({
          format: '1',
          runes: {
            'knowledge-base': {
              vars: { roots: ['.'] },
              run: {
                command: '.crunes/runes/knowledge-base/index.rune.js',
                permissions: { allow: ['fs.glob:**/*.md', 'fs.read:**'] },
              },
            },
          },
        }),
        'utf8'
      )

      const bundleDir = path.join(tmp, 'docs', 'knowledge-bases', 'sample')
      fs.mkdirSync(path.join(bundleDir, 'notes'), { recursive: true })
      fs.writeFileSync(
        path.join(bundleDir, 'index.md'),
        '---\nokf_version: "0.2"\nknowledge_base: sample\nknowledge_base_version: "0.1"\n---\n# Sample Bundle\n\nTest bundle.\n\n## Categories\n\n* [notes](/notes/index.md) - Short notes.\n',
        'utf8'
      )
      fs.writeFileSync(
        path.join(bundleDir, 'notes', 'index.md'),
        '# Notes\n\nShort notes.\n\n* [first](/notes/first.md "First") - A sample note\n',
        'utf8'
      )
      fs.writeFileSync(
        path.join(bundleDir, 'notes', 'first.md'),
        '---\ntype: note\ntitle: First Note\ndescription: A sample note\ntags: [test]\n---\n# First Note\n\nBody text.\n',
        'utf8'
      )

      const vendored = path.join(tmp, 'pkg', 'node_modules', 'dep', 'knowledge-base')
      fs.mkdirSync(vendored, { recursive: true })
      fs.writeFileSync(path.join(vendored, 'index.md'), '---\nknowledge_base: vendored\nknowledge_base_version: "0.1"\n---\n# Vendored\n', 'utf8')

      const listOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'list'])
      assert.match(listOut, /Sample Bundle/)
      assert.match(listOut, /sample\/notes/)
      assert.doesNotMatch(listOut, /vendored/i)

      const indexOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'folder', 'read', 'sample/notes'])
      assert.match(indexOut, /First Note/)

      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'read', './docs/knowledge-bases/sample/notes/first.md']), /Body text\./)

      const fails = (...args) => { try { runCrunes(tmp, ['-p', 'run', 'knowledge-base', ...args]) } catch (e) { return e.stdout + e.stderr } assert.fail(`${args.join(' ')} found nothing`) }
      assert.match(fails('page', 'read', 'sample/notes'), /sample\/notes is a folder\. Read it: knowledge-base folder read sample\/notes/)
      assert.match(fails('folder', 'read', 'sample/notes/first'), /is a page\. Read it: knowledge-base page read sample\/notes\/first/)
      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page']), /search[\s\S]*broken/)

      const readOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'read', 'sample/notes/first.md'])
      assert.match(readOut, /Body text\./)

      const brokenOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'broken', '--all'])
      assert.match(brokenOut, /All links valid/)

      const deadOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'dead', '--all'])
      assert.match(deadOut, /All 2 document\(s\) are referenced/)

      const put = (file, text) => fs.writeFileSync(path.join(bundleDir, file), text, 'utf8')
      const found = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'search', 'sample', 'BODY', 'test'])
      assert.match(found, /1 found[\s\S]*\*\*First Note\*\* - A sample note[\s\S]*sample\/notes\/first\.md[\s\S]*#test/)
      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'search', '--all', 'body', 'moon']), /Nothing holds all of: body, moon/)
      assert.match(fails('page', 'search', 'moon', 'x'), /No knowledge base "moon"\. Known: sample/)
      assert.match(fails('page', 'search', 'sample'), /Say where and what/)
      for (const check of ['broken', 'dead']) assert.match(fails('page', check), /or --all/)

      put('README.md', 'For people.\n')
      put('notes/index.md', '# Notes\n\nOther notes.\n\n* [first](/notes/first.md) - Something else.\n\nSee [the top](/index.md).\n')
      put('notes/lost.md', '---\ntype: note\n---\nSee [gone](/notes/gone.md) and [far](knowledge-base:elsewhere/x.md).\n')
      const broken = fails('page', 'broken', 'sample')
      assert.match(broken, /sample\/notes\/lost\.md: \/notes\/gone\.md[\s\S]*elsewhere[\s\S]*1 error, 1 warning/)
      const dead = fails('page', 'dead', '--all')
      for (const says of [/README\.md: unreferenced/, /lost\.md: unreferenced/, /lost\.md: no title/, /lost\.md: no description/, /first\.md: its line in sample\/notes\/index\.md says something else\. Now:\s+\* \[first\]\(\/notes\/first\.md\) - A sample note/, /sample\/notes: its line in sample\/index\.md says something else\. Now:\s+\* \[notes\]\(\/notes\/index\.md\) - Other notes\./]) assert.match(dead, says)
      assert.doesNotMatch(dead, /README\.md: no/)
      put('notes/odd.md', '---\ntitle: Time: 9:30\ndescription: x\n---\n')
      const odd = fails('page', 'dead', 'sample/notes/odd')
      assert.ok(/odd\.md: front matter that cannot be read/.test(odd) && !/no title/.test(odd), odd)
      const one = fails('page', 'dead', 'sample/notes/first')
      assert.ok(/1 error/.test(one) && !/lost/.test(one), one)
      put('notes/lost.md', '---\ntype: note\n---\nSee [far](knowledge-base:elsewhere/x.md).\n')
      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'page', 'broken', 'sample/notes']), /1 warning/)
      assert.equal(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'list']).match(/first/g), null)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
