import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { fileSpec, fileLine, frontMatter, parseItem, nameIn, itemLine, namedFiles, brokenNames, brokenLines, itemFaults, listedItems, listFaults, matches, pick, statusFaults, folderName, header, withStatus, addLine, removeLine } from '../src/items.js'

const MAIN = 'TASK.md'
const whole = (more = {}) => ({ id: '2026-01-01-0900-a', title: 'A', description: 'About a.', status: 'open', tags: [], body: 'x', files: ['TASK.md', 'index.md'], list: '* [TASK.md](TASK.md)', ...more })

describe('items.js', () => {
  it('reads front matter as people write it', () => {
    assert.deepEqual(parseItem('---\r\ntitle: Time: 9:30\r\ndescription: "What # and : do"\r\nstatus: open\r\ntags:\r\n  - Pi\r\n  - "#idea"\r\n---\r\n\r\nHello\r\n'),
      { title: 'Time: 9:30', description: 'What # and : do', status: 'open', tags: ['pi', 'idea'], body: 'Hello' })
    assert.equal(parseItem('---\ntitle: a\ndescription: >-\n  One sentence\n  on two lines.\ntags: [x, y]\n---\n').description, 'One sentence on two lines.')
    assert.deepEqual(parseItem('---\ntags: [x, y]\n---\n').tags, ['x', 'y'])
    assert.equal(parseItem('just text').title, '')
    assert.deepEqual(frontMatter('---\nno end').data, {})
  })

  it('knows a folder by its front matter only', () => {
    assert.equal(nameIn('---\ntracker: shop\n---\n# shop', 'tracker'), 'shop')
    assert.equal(nameIn('# shop\ntracker: shop', 'tracker'), null)
  })

  it('takes links, references/ and assets/ as names, and leaves talk and web addresses alone', () => {
    const text = 'See [the log](references/log.txt#top), ![list](assets/my%20list.png), assets/b.png. and `assets/two words.png`.\n[web](https://example.org/assets/x.png) `src/report.js` docs/references/y.md references/*.md\n```\nassets/in-a-block.png\n```\n'
    assert.deepEqual(namedFiles(text).sort(), ['assets/b.png', 'assets/my list.png', 'assets/two words.png', 'references/log.txt'])
  })

  it('tells missing files from those that lie outside', () => {
    const files = ['TASK.md', 'references/log.txt']
    assert.deepEqual(brokenNames('`references/log.txt` [text](TASK.md) [folder](references) references/', files), [])
    assert.deepEqual(brokenNames('assets/a.png', files), ['assets/a.png, which is not there'])
    for (const out of ['[a](../other/TASK.md)', '[a](/docs/x.md)', '`~/notes.md`', '`C:\\x\\y.md`', '[a](references/../../x.md)', '[a](file:///x.md)']) assert.match(brokenNames(out, files).join(), /lies outside/, out)
  })

  it('finds index lines whose folder is gone, and does not mind links to elsewhere', () => {
    assert.deepEqual(brokenLines('* [a](a/TASK.md)\n* [b](b/TASK.md) - B\n[map](../map.md) [web](https://example.org)', ['index.md', 'a/TASK.md']), ['b/TASK.md'])
  })

  it('names everything an item misses', () => {
    assert.deepEqual(itemFaults(whole()), [])
    assert.deepEqual(itemFaults(whole({ title: '', description: '', status: '', body: '', files: [MAIN] })), ['no title', 'no description', 'no status', 'no text', 'no index.md'])
    const files = [...whole().files, 'assets/a.png', 'README.md']
    assert.deepEqual(itemFaults(whole({ files })), ['README.md has no line in its index.md', 'assets/a.png has no line in its index.md'])
    assert.deepEqual(itemFaults(whole({ files, list: '* [TASK.md](TASK.md)\n* [a](assets/a.png)\n* [r](README.md)' })), [])
  })

  it('gives the line to paste for an item without one, and for a line that says something else', () => {
    const s = whole({ title: 'With [brackets]' })
    assert.match(listFaults('', [s], MAIN)[0], /no line[\s\S]*\* \[With \[brackets\]\]\(2026-01-01-0900-a\/TASK\.md\) - About a\./)
    assert.deepEqual(listFaults(itemLine(s, MAIN), [s], MAIN), [])
    assert.deepEqual(listFaults(itemLine(s, MAIN).replace('*', '-'), [s], MAIN), [])
    assert.match(listFaults(itemLine({ ...s, title: 'Old' }, MAIN), [s], MAIN)[0], /no longer says the same/)
  })

  it('searches for all words, and picks by a part of the folder name', () => {
    assert.ok(matches(whole({ title: 'Late Parcels' }), ['late', 'NINE'], ['nine minutes']) && !matches(whole(), ['late']))
    const two = [whole({ id: '2026-01-01-0900-late-parcels' }), whole({ id: '2026-01-02-0900-late-trains' })]
    assert.deepEqual([pick(two, 'parcels').length, pick(two, 'late').length, pick(two, 'moon').length, pick(two, '').length], [1, 2, 0, 0])
    assert.equal(pick(two, 'notes/trackers/shop/tasks/2026-01-02-0900-late-trains/TASK.md')[0], two[1])
  })

  it('takes a file, a new path and a description apart', () => {
    assert.deepEqual(fileSpec('C:\\a b\\x.png'), { to: '', from: 'C:/a b/x.png', description: '' })
    assert.deepEqual(fileSpec('icons/moon.svg=~/x=1.svg: One: and = two'), { to: 'icons/moon.svg', from: '~/x=1.svg', description: 'One: and = two' })
    assert.deepEqual(fileSpec('icons/=: Tried'), { to: 'icons/', from: '', description: 'Tried' })
    assert.deepEqual(fileSpec('icons/=C:/icons:  All of them'), { to: 'icons/', from: 'C:/icons', description: 'All of them' })
  })

  it('writes a line for a file that leads to it, whatever its name', () => {
    assert.equal(fileLine('assets/icons', true, 'All.'), '* [icons](assets/icons/) - All.')
    for (const path of ['assets/a b (1).png', 'assets/100% #1.png', 'assets/Знімок екрана.png']) assert.deepEqual(brokenLines(fileLine(path, false, ''), []), brokenLines(fileLine(path, false, ''), ['x']))
    for (const path of ['assets/a b (1).png', 'assets/100% #1.png', 'assets/Знімок екрана.png']) assert.deepEqual(brokenLines(fileLine(path, false, ''), [path]), [], path)
  })

  it('knows the order of an index and the heading above each line', () => {
    const listed = listedItems('# Tasks\n\n## Active\n* [A](a/TASK.md) - x\n\n## Open\n* [B](b/TASK.md)\n* [other](b/STICKY.md)\n', MAIN)
    assert.deepEqual([...listed].map(([id, l]) => [id, l.place, l.heading]), [['a', 0, 'Active'], ['b', 1, 'Open']])
  })

  it('finds a status that does not fit', () => {
    for (const [status, archived, heading] of [['open', false, 'Open'], ['waiting', false, undefined], ['done', true, '']]) assert.deepEqual(statusFaults({ status }, archived, heading), [], status)
    for (const [status, archived, heading, says] of [['soon', false, 'Open', /not one of/], ['open', true, '', /lies in the archive/], ['done', false, '', /does not lie in the archive/], ['active', false, 'Open', /stands under "Open"/]]) assert.match(statusFaults({ status }, archived, heading).join(), says)
  })

  it('names a folder after the time here and the first words', () => {
    const now = new Date(2026, 0, 2, 3, 4)
    assert.equal(folderName(now, "Don't lose: the Größe of café!", 'task'), '2026-01-02-0304-dont-lose-the-grosse-of-cafe')
    assert.equal(folderName(now, 'Привіт', 'task'), '2026-01-02-0304-task')
    assert.ok(folderName(now, 'x'.repeat(200), 'task').length < 60)
  })

  it('writes front matter that says the same when it is read', () => {
    for (const title of ['Plain', 'Time: 9:30', 'yes', '2026', '# not a comment', 'a # b', '"quoted"', "it's", '- dash', 'ends:', '[x]', 'back\\slash', '@at']) {
      const s = { title, description: title, status: 'open', tags: ['a', 'c:d'] }
      assert.deepEqual(parseItem(header(s) + 'x'), { ...s, body: 'x' }, title)
    }
    assert.match(header({ title: 'Plain words', description: 'One (two).', status: 'open', tags: [] }), /^---\ntitle: Plain words\ndescription: One \(two\)\.\nstatus: open\n---\n$/)
  })

  it('changes the status and nothing else', () => {
    assert.equal(withStatus('---\r\ntitle: a\r\nstatus: open # now\r\nmine: 1\r\n---\r\nstatus: stays\r\n', 'done'), '---\r\ntitle: a\r\nstatus: done\r\nmine: 1\r\n---\r\nstatus: stays\r\n')
    assert.equal(withStatus('---\ntitle: a\n---\nx', 'done'), '---\ntitle: a\nstatus: done\n---\nx')
  })

  it('adds a line to an index and takes it out, and leaves the rest alone', () => {
    const index = '# Tasks\n\n## Active\n\n## Open\n* [A](a/TASK.md) - x\n\n## Waiting\n\nMy own words.\n'
    const more = addLine(index, '* [B](b/TASK.md)', 'Open')
    assert.equal(more, index.replace('- x\n', '- x\n* [B](b/TASK.md)\n'))
    assert.equal(removeLine(more, 'b', MAIN), index)
    assert.match(addLine(index, '* [B](b/TASK.md)', 'Active'), /## Active\n\* \[B\]/)
    assert.match(addLine('# Tasks\n', '* [B](b/TASK.md)', 'Open'), /# Tasks\n\n## Open\n\* \[B\]\(b\/TASK\.md\)\n$/)
    assert.equal(addLine('# Stickies\n', '* [B](b)', null, true), '# Stickies\n\n* [B](b)\n')
    assert.equal(addLine('# S\n\n* [A](a)\n', '* [B](b)', null, true), '# S\n\n* [B](b)\n* [A](a)\n')
  })
})
