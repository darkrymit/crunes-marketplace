import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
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
      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'read', 'two-docs']), /Text of two-docs/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('fills in a template from the values of its bundle, and says so when it cannot', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../.crunes-package/manifest.json'), 'utf8'))
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-knowledge-base-template-'))
    const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true }); fs.writeFileSync(path.join(tmp, file), text) }
    const read = (...refs) => runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'read', ...refs])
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

      assert.doesNotMatch(crunes('run', 'knowledge-base', 'broken', '--all'), /✗/)
      assert.doesNotMatch(crunes('run', 'knowledge-base', 'dead', '--all'), /unreferenced/)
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
      assert.match(pages.find(p => p.reference === 'knowledge-base/recipes/links').text, /knowledge-base broken --all/)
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
        '---\nokf_version: "0.2"\nknowledge_base: sample\nknowledge_base_version: "0.1"\n---\n# Sample Bundle\n\nTest bundle.\n\n## Categories\n\n* [notes](/notes/index.md)\n',
        'utf8'
      )
      fs.writeFileSync(
        path.join(bundleDir, 'notes', 'index.md'),
        '# Notes\n\n* [first](/notes/first.md "First") - First note.\n',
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

      const indexOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'read', 'sample/notes'])
      assert.match(indexOut, /First Note/)

      assert.match(runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'read', './docs/knowledge-bases/sample/notes/first.md']), /Body text\./)

      const readOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'read', 'sample/notes/first.md'])
      assert.match(readOut, /Body text\./)

      const brokenOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'broken', '--all'])
      assert.match(brokenOut, /All links valid/)

      const partial = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'broken', '--all', '--limit', '1'])
      assert.doesNotMatch(partial, /All links valid/)
      assert.match(partial, /Stopped after 1 document\(s\) \(--limit\)/)

      const deadOut = runCrunes(tmp, ['-p', 'run', 'knowledge-base', 'dead', '--all'])
      assert.match(deadOut, /All 2 document\(s\) are referenced/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
