import { rune } from '@utils'
import { commands } from './commands.js'
import { about, commenting } from './comments.js'
import { templates } from './templates.js'
import { groups } from './tracker.js'
import { writing } from './write.js'

const ADDRESSES = ['[address...]', '<tracker> or <tracker>/<task>']
const kind = { key: 'tracker', main: 'TASK.md', items: 'tasks', one: 'task', note: 'A task is no permission to start: offer the work first.', groups, templates, states: ['review'], ...about }
const reading = commands(kind)
const { init, items, bring } = writing(kind, reading)
const tracker = { init, list: reading.list }
const { broken, dead, searchToo, ...comment } = commenting(reading, bring)

/** Two checks as one: what either finds is said, and what both say is said once. */
const together = (...checks) => async parsed => {
  const results = await Promise.allSettled(checks.map(check => check(parsed)))
  const said = some => [...new Set(some.filter(Boolean))].join('\n')
  const wrong = said(results.map(r => r.reason?.message))
  if (wrong) throw new Error(wrong)
  return said(results.map(r => r.value))
}
const commandGroups = { task: { ...reading.items, ...items, search: searchToo(reading.items.search), broken: together(reading.items.broken, broken), dead: together(reading.items.dead, dead) }, comment }
const files = c => c.option('--asset <file>', 'A file or folder to look at or use: [<new path>=]<file>[: <description>]; can be repeated')
  .option('--reference <file>', 'The same for something to read')

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('init', 'Make a tracker', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for trackers (default: where the others are, or trackers)') })
    .command('list', 'Every tracker: its name, what it is about and how many tasks are open')
    .command('task', 'The tasks of a tracker', c => {
      c.command('list', 'The open tasks of a tracker', s => {
        s.positional('<address...>', '<tracker>').option('--tag <tag>', 'Only tasks with this tag')
          .option('--archive', 'Closed tasks instead').option('--sort <order>', 'new or old first (default: the order of the index)')
      })
        .command('read', 'One task in full', s => { s.positional('<address...>', '<tracker>/<task>') })
        .command('search', 'Tasks and comments that hold all the words, closed tasks and text files in references/ of a task included', s => {
          s.positional('[tracker]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every tracker')
        })
        .command('new', "Write a task. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
          s.positional('[tracker]', 'Where it goes').positional('[title]', 'A few words').option('--description <text>', 'One sentence on how things are when it is done').option('--tags <tags>', 'Separated by commas')
            .option('--status <status>', 'open (default), active, waiting or review')
          files(s)
        })
        .command('add', 'Put files into a task and list them in its index.md', s => { files(s.positional('<address>', '<tracker>/<task>')) })
        .command('archive', 'Close a task as done', s => { s.positional('<address>', '<tracker>/<task>').option('--dropped', 'Dropped instead of done') })
        .command('restore', 'Open a closed task again', s => { s.positional('<address>', '<tracker>/<task>') })
        .command('broken', 'Named files that are missing or lie outside the task or comment, and index lines without a folder', s => { s.positional(...ADDRESSES).option('--all', 'Every tracker') })
        .command('dead', 'Tasks, comments and files nobody is led to, what is missing, and a status that does not fit', s => { s.positional(...ADDRESSES).option('--all', 'Every tracker') })
    })
    .command('comment', 'What was said about a task: results, questions, things found', c => {
      c.command('list', 'The last open comments on a task or on all open tasks of a tracker, or the answers to one comment', s => {
        s.positional('<address...>', '<tracker>, <tracker>/<task>, or <tracker>/<task>/<comment> for its answers').option('--for <name>', 'Only comments with @<name>, answers included').option('--archive', 'Archived comments instead').option('--last <number>', 'How many (default: 20)')
      })
        .command('read', 'One comment in full, with a list of its answers', s => { s.positional('<address...>', '<tracker>/<task>/<comment>, or .../<answer>') })
        .command('new', "Comment on a task, or answer a comment. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
          files(s.positional('<address>', '<tracker>/<task>, or <tracker>/<task>/<comment> to answer').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it says').option('--from <name>', 'Who writes it, in small letters'))
        })
        .command('archive', 'Put a comment away with its answers, because it is settled', s => { s.positional('<address>', '<tracker>/<task>/<comment>') })
        .command('restore', 'Take a comment out of the archive', s => { s.positional('<address>', '<tracker>/<task>/<comment>') })
    })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  const [first, second] = parsed.$commands
  const group = commandGroups[first]
  if (!group) return tracker[first](parsed)
  return second ? group[second](parsed) : rune.helpSection(first)
}
