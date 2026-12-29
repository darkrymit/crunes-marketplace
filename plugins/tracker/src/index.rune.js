import { rune } from '@utils'
import { commands } from './commands.js'
import { templates } from './templates.js'
import { groups } from './tracker.js'
import { writing } from './write.js'

const ADDRESSES = ['[address...]', '<tracker> or <tracker>/<task>']
const kind = { key: 'tracker', main: 'TASK.md', items: 'tasks', one: 'task', note: 'A task is no permission to start: offer the work first.', groups, templates }
const reading = commands(kind)
const tracker = { ...reading, ...writing(kind, reading) }
const files = c => c.option('--asset <file>', 'A file or folder to look at or use: [<new path>=]<file>[: <description>]; can be repeated')
  .option('--reference <file>', 'The same for something to read')

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Every tracker: its name, what it is about and how many tasks are open')
    .command('read', 'The open tasks of a tracker, or one task in full', c => {
      c.positional('<address...>', '<tracker>, or <tracker>/<task> with its folder name or a part of it').option('--tag <tag>', 'Only tasks with this tag')
        .option('--archive', 'Closed tasks instead').option('--sort <order>', 'new or old first (default: the order of the index)')
    })
    .command('search', 'Tasks that hold all the words, closed ones and text files in references/ included', c => {
      c.positional('[tracker]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every tracker')
    })
    .command('new', "Write a task. Its text comes on standard input, best from <<'END' with a word the text does not have", c => {
      c.positional('[title]', 'A few words').option('--description <text>', 'One sentence on how things are when it is done').option('--tags <tags>', 'Separated by commas')
        .option('--status <status>', 'open (default), active or waiting').option('--in <tracker>', 'Which tracker, when there are several')
      files(c)
    })
    .command('add', 'Put files into a task and list them in its index.md', c => { files(c.positional('<address>', '<tracker>/<task>')) })
    .command('archive', 'Close a task as done. Text on standard input, such as what came of it, is added at its end', c => { c.positional('<task>', 'Folder name, or a part of it').option('--dropped', 'Dropped instead of done') })
    .command('restore', 'Open a closed task again', c => { c.positional('<task>', 'Folder name, or a part of it') })
    .command('init', 'Make a tracker', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for trackers (default: where the others are, or trackers)') })
    .command('broken', 'Named files that are missing or lie outside the task, and index lines without a folder', c => { c.positional(...ADDRESSES).option('--all', 'Every tracker') })
    .command('dead', 'Tasks and files nobody is led to, what is missing, and a status that does not fit', c => { c.positional(...ADDRESSES).option('--all', 'Every tracker') })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  return tracker[parsed.$command](parsed)
}
