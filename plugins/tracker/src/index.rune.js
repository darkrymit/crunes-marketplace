import { rune } from '@utils'
import { commands } from './commands.js'
import { templates } from './templates.js'
import { groups, detail } from './tracker.js'
import { writing } from './write.js'

const TRACKER = ['[tracker]', 'Name of a tracker, or its folder (default: all trackers)']
const kind = { key: 'tracker', main: 'TASK.md', items: 'tasks', one: 'task', note: 'A task is no permission to start: offer the work first.', groups, detail, templates }
const reading = commands(kind)
const tracker = { ...reading, ...writing(kind, reading) }

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Tasks that wait, are active or open', c => { c.positional(...TRACKER).option('--tag <tag>', 'Only tasks with this tag').option('--archive', 'Closed tasks instead') })
    .command('read', 'One task in full, and the names of its files', c => { c.positional('<task>', 'Folder name, or a part of it') })
    .command('search', 'Tasks that hold all the words, closed ones and text files in references/ included', c => { c.positional('<words...>', 'Words') })
    .command('new', "Write a task. Its text comes on standard input, best from <<'END' with a word the text does not have", c => {
      c.positional('[title]', 'A few words').option('--description <text>', 'One sentence on how things are when it is done').option('--tags <tags>', 'Separated by commas')
        .option('--status <status>', 'open (default), active or waiting').option('--in <tracker>', 'Which tracker, when there are several')
    })
    .command('archive', 'Close a task as done. Text on standard input, such as what came of it, is added at its end', c => { c.positional('<task>', 'Folder name, or a part of it').option('--dropped', 'Dropped instead of done') })
    .command('restore', 'Open a closed task again', c => { c.positional('<task>', 'Folder name, or a part of it') })
    .command('init', 'Make a tracker', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for trackers (default: where the others are, or trackers)') })
    .command('broken', 'Named files that are missing or lie outside the task, and index lines without a folder', c => { c.positional(...TRACKER) })
    .command('dead', 'Tasks and files nobody is led to, what is missing, and a status that does not fit', c => { c.positional(...TRACKER) })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  return tracker[parsed.$command](parsed)
}
