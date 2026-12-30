import { fs, stdin, vars } from '@utils'

/* The type of a page is the singular of the nearest of these folders above it. */
const TYPES = { guides: 'guide', recipes: 'recipe', vision: 'vision', specs: 'spec', subsystems: 'subsystem', modules: 'module', flows: 'flow', patterns: 'pattern', concepts: 'concept', decisions: 'decision', practice: 'practice', gotchas: 'gotcha', glossary: 'glossary' }
const RESERVED = ['index', 'log', 'readme', 'agents']

const oneLine = value => String(value ?? '').replace(/\s+/g, ' ').trim()

/* A value as YAML reads it back unchanged. */
const plain = v => (/^[\p{L}\p{N}(][^\n]*$/u.test(v) && !/: |:$| #|^(?:true|false|null|yes|no|on|off|~)$|^[\d.+-]+$/i.test(v) ? v : JSON.stringify(v))

/* `Late parcels: why?` -> `late-parcels-why`. Nothing when there is no letter from a to z and no number in it. */
function fileName(title) {
  const words = title.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replaceAll('ß', 'ss').split(/[^a-z0-9]+/).filter(Boolean)
  let short = ''
  for (const w of words.slice(0, 6)) { if (short && short.length + w.length >= 40) break; short += (short ? '-' : '') + w.slice(0, 40) }
  return short
}

const typeOf = dirAbs => TYPES[dirAbs.split('/').findLast(part => Object.hasOwn(TYPES, part))] ?? 'page'

/* The page with the rules and the templates. It ships with the plugin, so nothing of it is repeated here. */
const LAYOUT = '@plugin/docs/specs/layout.md'
const SPECS = 'Exact rules others rely on.'

/* The template the layout shows below the name of a file. */
function template(layout, file) {
  const at = layout.indexOf(`\n\`${file}\`\n\n\`\`\`markdown\n`)
  if (at < 0) throw new Error(`The layout has no template for ${file}.`)
  const from = layout.indexOf('```markdown\n', at) + 12
  return layout.slice(from, layout.indexOf('\n```', from) + 1)
}

/* The rules as a project keeps them: without front matter and without the comments for whoever applies them. */
function rules(layout) {
  const kept = []
  let fenced = false
  let comment = false
  for (const line of layout.replace(/^---\n[\s\S]*?\n---\n+/, '').split('\n')) {
    if (/^(?:```|~~~)/.test(line)) fenced = !fenced
    if (!fenced && line.startsWith('<!--')) comment = true
    if (!comment) { if (line || kept.at(-1)) kept.push(line) }
    else if (line.endsWith('-->')) comment = false
  }
  return kept.join('\n').trim()
}

/* An index with one more line. `kinds` says of each line whether it lists a page, a folder or neither: the new
 * one goes below the last of its own kind, else beside the other kind, under a heading of its own when the
 * index has headings. */
function withLine(text, line, kind, kinds) {
  const lines = text.replace(/\r\n/g, '\n').trimEnd().split('\n')
  const last = what => kinds.findLastIndex(k => k === what)
  const heading = i => /^## /.test(lines[i] ?? '')
  const done = () => `${lines.join('\n')}\n`
  if (last(kind) >= 0) { lines.splice(last(kind) + 1, 0, line); return done() }
  const other = last(kind === 'page' ? 'folder' : 'page')
  const first = lines.findIndex((_, i) => heading(i))
  if (first < 0) {
    if (other < 0) lines.push('', line)
    else lines.splice(kind === 'page' ? kinds.indexOf('folder') : other + 1, 0, line)
    return done()
  }
  let at = first
  if (other >= 0) { at = other + 1; while (at < lines.length && !heading(at)) at++ }
  const block = [`## ${kind === 'page' ? 'Documents' : 'Categories'}`, '', line]
  lines.splice(at, 0, ...(at >= lines.length ? ['', ...block] : [...block, '']))
  return done()
}

/* The commands that write. Each makes one thing and the line that leads to it, or says all that is missing and writes nothing. */
export function writing({ resolveRef, linksIn, isDocument, dirOf }) {
  /* The folder an address means. When it is not there, the error names the first one that is missing. */
  function folderAt(ref, bundles) {
    const { index, bundle, doc, error } = resolveRef(ref, bundles, null)
    if (index) return { index, bundle }
    if (doc) throw new Error(`${doc.ref} is a page. Name the folder it lies in.`)
    const parts = String(ref).replace(/\\/g, '/').replace(/\/+$/, '').split('/')
    for (let n = 1; n < parts.length; n++) {
      const above = resolveRef(parts.slice(0, n).join('/'), bundles, null)
      const missing = parts.slice(0, n + 1).join('/')
      if (above.index && !resolveRef(missing, bundles, null).index) throw new Error(`There is no folder ${missing}. Make it first:\n  crunes run knowledge-base folder new ${missing} "<title>" --description "<what is in it>"`)
    }
    throw new Error(error)
  }

  async function addLine({ index, bundle }, line, kind) {
    const text = await fs.read(index.path)
    const kinds = text.replace(/\r\n/g, '\n').split('\n').map(l => {
      if (!/^\s*[*-]\s+\[/.test(l)) return null
      const [target] = linksIn(l, index.abs)
      if (!target?.startsWith('/')) return null
      const hit = resolveRef(target, [bundle], bundle.id)
      if (hit.doc) return isDocument(hit.doc) && dirOf(hit.doc.abs) === index.dirAbs ? 'page' : null
      return hit.index && hit.index.dirAbs !== index.dirAbs && dirOf(hit.index.dirAbs) === index.dirAbs ? 'folder' : null
    })
    await fs.write(index.path, withLine(text, line, kind, kinds))
  }

  const stop = missing => { if (missing.length) throw new Error(`Nothing was written. Still needed:\n${missing.map(m => `- ${m}`).join('\n')}`) }

  /* A new knowledge base with its own copy of the rules. What is there already stays as it is. */
  async function init(args, bundles) {
    const name = oneLine(args.name)
    const title = oneLine(args.title)
    const description = oneLine(args.description)
    const roots = [].concat(vars.read('roots') ?? [])
    const place = (args.at ? String(args.at).replace(/\\/g, '/') : roots.length === 1 ? roots[0] : '').replace(/^\.\/|\/+$/g, '')
    const dir = !place || place === '.' ? name : `${place}/${name}`
    stop([
      ...(!/^[a-z0-9][a-z0-9-]*$/.test(name) ? [`a name of small letters, numbers and "-"; "${name}" is none`] : bundles.some(b => b.id === name) || (place && await fs.exists(`${dir}/index.md`)) ? [`another name: ${name} is there already`] : []),
      ...(place ? [] : [`--at, one of the folders in \`roots\`: ${roots.join(', ')}`]),
      ...(title ? [] : ['a title']),
      ...(description ? [] : ['--description, what it is about']),
    ])
    const layout = (await fs.read(LAYOUT)).replace(/\r\n/g, '\n')
    const put = async (file, text) => { if (!(await fs.exists(file))) await fs.write(file, text) }
    const shown = file => template(layout, `docs/knowledge-bases/${file}`)

    await put(`${place}/README.md`, shown('README.md'))
    await put(`${place}/AGENTS.md`, shown('AGENTS.md'))
    await put(`${place}/index.md`, '# Knowledge bases\n')
    await put(`${dir}/README.md`, shown('<name>/README.md').replaceAll('<name>', () => name).replace(/<What [^>]*>/, () => description))
    await put(`${dir}/AGENTS.md`, shown('<name>/AGENTS.md'))
    const about = 'The rules this knowledge base is written by.'
    await put(`${dir}/specs/knowledge-base.md`, `---\ntype: spec\ntitle: Knowledge base layout\ndescription: ${about}\ntags: [knowledge-base, okf]\n---\n\n<!-- Copied from the crunes plugin knowledge-base, without its comments. To refresh, copy it again and keep Registered extensions. -->\n\n${rules(layout)}\n\n## Registered extensions\n\nNone yet. What this knowledge base does beyond the rules above is written here.\n`)
    await put(`${dir}/specs/index.md`, `# Specifications\n\n${SPECS}\n\n* [Knowledge base layout](/specs/knowledge-base.md) - ${about}\n`)
    await fs.write(`${dir}/index.md`, `---\nokf_version: "0.2"\nknowledge_base: ${name}\nknowledge_base_version: "0.1"\n---\n# ${title}\n\n${description}\n\n## Categories\n\n* [Specifications](/specs/) - ${SPECS}\n\n## About this knowledge base\n\n* [README](README.md) - What this is, for people.\n* [AGENTS](AGENTS.md) - What to know before changing a page, for an AI.\n`)
    const list = await fs.read(`${place}/index.md`)
    if (!list.includes(`](${name}/`)) await fs.write(`${place}/index.md`, withLine(list, `* [${title}](${name}/index.md) - ${description}`, 'folder', list.replace(/\r\n/g, '\n').split('\n').map(l => (/^\s*[*-]\s+\[/.test(l) ? 'folder' : null))))
    return `${name}  ${dir}/`
  }

  async function newPage(args, bundles) {
    const title = oneLine(args.title)
    const description = oneLine(args.description)
    const tags = [].concat(args.tags ?? []).flatMap(t => String(t).split(',')).map(t => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean)
    const body = ((await stdin.read()) ?? '').replace(/\r\n/g, '\n').trim()
    const { index, bundle } = folderAt(args.folder, bundles)
    const name = fileName(title)
    const path = `${bundle.dir}${index.dirAbs}/${name}.md`
    stop([
      ...(!title ? ['a title'] : !name ? ['a title with a letter from a to z or a number, for the name of the file'] : RESERVED.includes(name) ? [`another title: ${name}.md has a meaning of its own`] : await fs.exists(path) ? [`another title: ${index.ref}/${name} is there already`] : []),
      ...(description ? [] : ['--description, one sentence']),
      ...(body ? [] : ['the text, on standard input: … <<\'END\'']),
    ])
    const header = ['---', `type: ${typeOf(index.dirAbs)}`, `title: ${plain(title)}`, `description: ${plain(description)}`, ...(tags.length ? [`tags: [${tags.map(plain).join(', ')}]`] : []), '---']
    const text = body.startsWith(`# ${title}\n`) ? body : `# ${title}\n\n${body}`
    await fs.write(path, `${header.join('\n')}\n${text}\n`)
    await addLine({ index, bundle }, `* [${title}](${index.dirAbs}/${name}.md) - ${description}`, 'page')
    return `${index.ref}/${name}  ${path}`
  }

  async function newFolder(args, bundles) {
    const title = oneLine(args.title)
    const description = oneLine(args.description)
    const parts = String(args.folder).replace(/\\/g, '/').replace(/\/+$/, '').split('/')
    const name = parts.pop()
    if (!parts.length) throw new Error(`"${args.folder}" names no folder in a knowledge base: <name>/<folder>`)
    const { index, bundle } = folderAt(parts.join('/'), bundles)
    const dirAbs = `${index.dirAbs}/${name}`
    const path = `${bundle.dir}${dirAbs}/index.md`
    stop([
      ...(!/^[a-z0-9][a-z0-9-]*$/.test(name) ? [`a name of small letters, numbers and "-"; "${name}" is none`] : bundle.indexes.some(i => i.dirAbs === dirAbs) ? [`another name: ${index.ref}/${name} is there already`] : []),
      ...(title ? [] : ['a title']),
      ...(description ? [] : ['--description, what is in it']),
    ])
    await fs.write(path, `# ${title}\n\n${description}\n`)
    await addLine({ index, bundle }, `* [${title}](${dirAbs}/) - ${description}`, 'folder')
    return `${index.ref}/${name}  ${bundle.dir}${dirAbs}/`
  }

  return { init, newPage, newFolder }
}
