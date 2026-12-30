import { rune } from '@utils'
import { commands } from './commands.js'
import { about, messaging } from './messages.js'
import { templates } from './templates.js'
import { writing } from './write.js'

const ADDRESSES = ['[address...]', '<messenger> or <messenger>/<channel>']
const kind = { key: 'messenger', main: 'CHANNEL.md', items: 'channels', one: 'channel', note: 'Talk settles nothing. What is agreed is written down where it belongs.', templates, plain: true, ...about }
const reading = commands(kind)
const { init, items, bring } = writing(kind, reading)
const messenger = { init, list: reading.list }
const groups = { channel: { ...reading.items, ...items }, message: messaging(reading, bring) }

const files = c => c.option('--asset <file>', 'A file or folder to look at or use: [<new path>=]<file>[: <description>]; can be repeated')
  .option('--reference <file>', 'The same for something to read')

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('init', 'Make a messenger', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for messengers (default: where the others are, or messengers)') })
    .command('list', 'Every messenger: its name, what it is about and how many channels are open')
    .command('channel', 'The channels of a messenger', c => {
      c.command('list', 'The open channels of a messenger', s => {
        s.positional('<address...>', '<messenger>').option('--tag <tag>', 'Only channels with this tag')
          .option('--archive', 'Archived channels instead').option('--sort <order>', 'new or old first (default: the order of the index)')
      })
        .command('read', 'One channel in full', s => { s.positional('<address...>', '<messenger>/<channel>') })
        .command('search', 'Channels that hold all the words, archived ones and text files in references/ included; not their messages', s => {
          s.positional('[messenger]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every messenger')
        })
        .command('new', "Open a channel. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
          s.positional('[messenger]', 'Where it goes').positional('[title]', 'A few words, which become its name').option('--description <text>', 'One sentence on what is talked about').option('--tags <tags>', 'Separated by commas')
            .option('--status <status>', 'open (default), active or waiting')
          files(s)
        })
        .command('add', 'Put files into a channel and list them in its index.md', s => { files(s.positional('<address>', '<messenger>/<channel>')) })
        .command('archive', 'Put a channel away as done', s => { s.positional('<address>', '<messenger>/<channel>').option('--dropped', 'No longer relevant, instead of done') })
        .command('restore', 'Take a channel out of the archive', s => { s.positional('<address>', '<messenger>/<channel>') })
        .command('broken', 'Named files that are missing or lie outside the channel, and index lines without a folder', s => { s.positional(...ADDRESSES).option('--all', 'Every messenger') })
        .command('dead', 'Channels and files nobody is led to, what is missing, and a status that does not fit', s => { s.positional(...ADDRESSES).option('--all', 'Every messenger') })
    })
    .command('message', 'What is said in the channels', c => {
      c.command('list', 'The last messages of a messenger or a channel, or the answers to one message', s => {
        s.positional('<address...>', '<messenger>, <messenger>/<channel> or <messenger>/<channel>/<message>').option('--for <name>', 'Only messages with @<name>, answers included')
          .option('--tag <tag>', 'Only messages with this tag').option('--last <number>', 'How many (default: 20)')
      })
        .command('read', 'One message in full, with a list of its answers', s => { s.positional('<address...>', '<messenger>/<channel>/<message>, or .../<answer>') })
        .command('search', 'Messages and answers that hold all the words, those of archived channels included', s => {
          s.positional('[messenger]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every messenger')
        })
        .command('send', "Send a message to a channel, or an answer to a message. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
          files(s.positional('<address>', '<messenger>/<channel>, or <messenger>/<channel>/<message> to answer').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it says').option('--from <name>', 'Who sends it, in small letters').option('--tags <tags>', 'Separated by commas'))
        })
        .command('broken', 'Named files that are missing or lie outside the message', s => { s.positional('[address...]', '<messenger>, <messenger>/<channel> or .../<message>').option('--all', 'Every messenger') })
        .command('dead', 'Files nobody is led to, and what is missing', s => { s.positional('[address...]', '<messenger>, <messenger>/<channel> or .../<message>').option('--all', 'Every messenger') })
    })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  const [first, second] = parsed.$commands
  const group = groups[first]
  if (!group) return messenger[first](parsed)
  return second ? group[second](parsed) : rune.helpSection(first)
}
