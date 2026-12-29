import { rune } from '@utils'
import { commands } from './commands.js'
import { templates } from './templates.js'
import { writing } from './write.js'

const NOTEPAD = ['[notepad]', 'Name of a notepad, or its folder (default: all notepads)']
const kind = { key: 'notepad', main: 'STICKY.md', items: 'stickies', one: 'sticky', note: 'A thought, not an order.', templates }
const reading = commands(kind)
const notepad = { ...reading, ...writing(kind, reading) }

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Every notepad with its stickies, newest first', c => { c.positional(...NOTEPAD).option('--tag <tag>', 'Only stickies with this tag').option('--archive', 'Archived stickies instead') })
    .command('read', 'One sticky in full, and the names of its files', c => { c.positional('<sticky>', 'Folder name, or a part of it') })
    .command('search', 'Stickies that hold all the words, archived ones and text files in references/ included', c => { c.positional('<words...>', 'Words') })
    .command('new', "Write a sticky. Its text comes on standard input, best from <<'END' with a word the text does not have", c => {
      c.positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it is about').option('--tags <tags>', 'Separated by commas')
        .option('--status <status>', 'open (default), active or waiting').option('--in <notepad>', 'Which notepad, when there are several')
    })
    .command('archive', 'Put a sticky away as done. Text on standard input is added at its end', c => { c.positional('<sticky>', 'Folder name, or a part of it').option('--dropped', 'No longer relevant, instead of done') })
    .command('restore', 'Take a sticky out of the archive', c => { c.positional('<sticky>', 'Folder name, or a part of it') })
    .command('init', 'Make a notepad', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for notepads (default: where the others are, or notepads)') })
    .command('broken', 'Named files that are missing or lie outside the sticky, and index lines without a folder', c => { c.positional(...NOTEPAD) })
    .command('dead', 'Stickies and files nobody is led to, and what is missing', c => { c.positional(...NOTEPAD) })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  return notepad[parsed.$command](parsed)
}
