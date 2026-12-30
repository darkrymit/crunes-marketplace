import { rune } from '@utils'
import { commands } from './commands.js'
import { templates } from './templates.js'
import { writing } from './write.js'

const ADDRESSES = ['[address...]', '<notepad> or <notepad>/<sticky>']
const kind = { key: 'notepad', main: 'STICKY.md', items: 'stickies', one: 'sticky', note: 'A thought, not an order.', templates }
const reading = commands(kind)
const { init, items } = writing(kind, reading)
const notepad = { init, list: reading.list }
const groups = { sticky: { ...reading.items, ...items } }
const files = c => c.option('--asset <file>', 'A file or folder to look at or use: [<new path>=]<file>[: <description>]; can be repeated')
  .option('--reference <file>', 'The same for something to read')

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('init', 'Make a notepad', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for notepads (default: where the others are, or notepads)') })
    .command('list', 'Every notepad: its name, what it is about and how many stickies are open')
    .command('sticky', 'The stickies of a notepad', c => {
      c.command('list', 'The open stickies of a notepad', s => {
        s.positional('<address...>', '<notepad>').option('--tag <tag>', 'Only stickies with this tag')
          .option('--archive', 'Archived stickies instead').option('--sort <order>', 'new or old first (default: the order of the index)')
      })
        .command('read', 'One sticky in full', s => { s.positional('<address...>', '<notepad>/<sticky>') })
        .command('search', 'Stickies that hold all the words, archived ones and text files in references/ included', s => {
          s.positional('[notepad]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every notepad')
        })
        .command('new', "Write a sticky. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
          s.positional('[notepad]', 'Where it goes').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it is about').option('--tags <tags>', 'Separated by commas')
            .option('--status <status>', 'open (default), active or waiting')
          files(s)
        })
        .command('add', 'Put files into a sticky and list them in its index.md', s => { files(s.positional('<address>', '<notepad>/<sticky>')) })
        .command('archive', 'Put a sticky away as done', s => { s.positional('<address>', '<notepad>/<sticky>').option('--dropped', 'No longer relevant, instead of done') })
        .command('restore', 'Take a sticky out of the archive', s => { s.positional('<address>', '<notepad>/<sticky>') })
        .command('broken', 'Named files that are missing or lie outside the sticky, and index lines without a folder', s => { s.positional(...ADDRESSES).option('--all', 'Every notepad') })
        .command('dead', 'Stickies and files nobody is led to, and what is missing', s => { s.positional(...ADDRESSES).option('--all', 'Every notepad') })
    })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  const [first, second] = parsed.$commands
  const group = groups[first]
  if (!group) return notepad[first](parsed)
  return second ? group[second](parsed) : rune.helpSection(first)
}
