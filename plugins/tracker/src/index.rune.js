import { rune } from '@utils'
import { commands } from './commands.js'
import { groups, detail, stateFaults } from './tracker.js'

const TRACKER = ['[tracker]', 'Name of a tracker, or its folder (default: all trackers)']
const tracker = commands({
  key: 'tracker', main: 'TASK.md', items: 'tasks', one: 'task',
  note: 'A task is no permission to start: offer the work first.',
  groups, detail, faults: stateFaults,
})

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Open tasks: questions for the owner, doing, next, waiting', c => { c.positional(...TRACKER).option('--tag <tag>', 'Only tasks with this tag').option('--archive', 'Closed tasks with their result instead') })
    .command('read', 'One task in full, and the names of its files', c => { c.positional('<task>', 'Folder name, or a part of it') })
    .command('search', 'Tasks that hold all the words, closed ones and text files in references/ included', c => { c.positional('<words...>', 'Words') })
    .command('broken', 'Named files that are missing or lie outside the task, and index lines without a folder', c => { c.positional(...TRACKER) })
    .command('dead', 'Tasks and files nobody is led to, missing fields, and states that do not fit', c => { c.positional(...TRACKER) })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  return tracker[parsed.$command](parsed)
}
