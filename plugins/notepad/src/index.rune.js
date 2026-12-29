import { rune } from '@utils'
import { commands } from './commands.js'

const NOTEPAD = ['[notepad]', 'Name of a notepad, or its folder (default: all notepads)']
const notepad = commands({
  key: 'notepad', main: 'STICKY.md', items: 'stickies', one: 'sticky',
  note: 'A thought, not an order.',
})

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Every notepad with its stickies, newest first', c => { c.positional(...NOTEPAD).option('--tag <tag>', 'Only stickies with this tag').option('--archive', 'Archived stickies instead') })
    .command('read', 'One sticky in full, and the names of its files', c => { c.positional('<sticky>', 'Folder name, or a part of it') })
    .command('search', 'Stickies that hold all the words, archived ones and text files in references/ included', c => { c.positional('<words...>', 'Words') })
    .command('broken', 'Named files that are missing or lie outside the sticky, and index lines without a folder', c => { c.positional(...NOTEPAD) })
    .command('dead', 'Stickies and files nobody is led to, and stickies that miss something', c => { c.positional(...NOTEPAD) })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  return notepad[parsed.$command](parsed)
}
