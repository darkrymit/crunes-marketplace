import { rune } from '@utils'
import { commands } from './commands.js'
import { inside, messaging } from './messages.js'
import { templates } from './templates.js'
import { writing } from './write.js'

const ADDRESSES = ['[address...]', '<messenger> or <messenger>/<channel>']
const kind = { key: 'messenger', main: 'CHANNEL.md', items: 'channels', one: 'channel', note: 'Talk settles nothing. What is agreed is written down where it belongs.', templates, plain: true, ...inside }
const reading = commands(kind)
const { bring, ...writes } = writing(kind, reading)
const messenger = { ...reading, ...writes, ...messaging(reading, { bring }) }

const files = c => c.option('--asset <file>', 'A file or folder to look at or use: [<new path>=]<file>[: <description>]; can be repeated')
  .option('--reference <file>', 'The same for something to read')

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'Every messenger: its name, what it is about and how many channels are open')
    .command('read', 'The channels of a messenger, the messages of a channel, or one message in full with its answers', c => {
      c.positional('<address...>', '<messenger>, <messenger>/<channel>, <messenger>/<channel>/<message> or .../<answer>').option('--for <name>', 'Only messages with @<name>, answers included')
        .option('--last <number>', 'How many messages or answers (default: 20)').option('--tag <tag>', 'Only what is listed with this tag').option('--archive', 'Archived channels instead')
    })
    .command('search', 'Channels and messages that hold all the words, archived ones and text files in references/ of a channel included', c => {
      c.positional('[messenger]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every messenger')
    })
    .command('send', "Send a message to a channel, or an answer to a message. Its text comes on standard input, best from <<'END' with a word the text does not have", c => {
      files(c.positional('<address>', '<messenger>/<channel>, or <messenger>/<channel>/<message> to answer').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it says').option('--from <name>', 'Who sends it, in small letters').option('--tags <tags>', 'Separated by commas'))
    })
    .command('new', "Open a channel. Its text, why it exists, comes on standard input, best from <<'END' with a word the text does not have", c => {
      files(c.positional('[messenger]', 'Where it goes').positional('[title]', 'A few words, which become its name').option('--description <text>', 'One sentence on what is talked about').option('--tags <tags>', 'Separated by commas')
        .option('--status <status>', 'open (default), active or waiting'))
    })
    .command('add', 'Put files into a channel and list them in its index.md', c => { files(c.positional('<address>', '<messenger>/<channel>')) })
    .command('archive', 'Put a channel away as done', c => { c.positional('<address>', '<messenger>/<channel>').option('--dropped', 'No longer relevant, instead of done') })
    .command('restore', 'Take a channel out of the archive', c => { c.positional('<address>', '<messenger>/<channel>') })
    .command('init', 'Make a messenger', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for messengers (default: where the others are, or messengers)') })
    .command('broken', 'Named files that are missing or lie outside the channel or message, and index lines without a folder', c => { c.positional(...ADDRESSES).option('--all', 'Every messenger') })
    .command('dead', 'Channels, messages and files nobody is led to, what is missing, and a status that does not fit', c => { c.positional(...ADDRESSES).option('--all', 'Every messenger') })
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  return messenger[parsed.$command](parsed)
}
