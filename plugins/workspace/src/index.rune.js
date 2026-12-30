import { rune } from '@utils'
import { commands } from './commands.js'
import { templates } from './templates.js'
import { beside, FOLDERS, worktrees } from './worktrees.js'
import { writing } from './write.js'

const kind = { key: 'workspace', main: 'SESSION.md', items: 'sessions', one: 'session', note: 'What somebody works or worked on. It asks nobody to do anything.', templates, skip: FOLDERS, beside, free: true }
const reading = commands(kind)
const { init, items } = writing(kind, reading)
const workspace = { init, list: reading.list }
// Each group is a module with its own commands. A new one is a file like worktrees.js, a line here and its commands in args.
const groups = { worktree: worktrees(reading), session: { ...reading.items, ...items } }

const files = c => c.option('--asset <file>', 'A file or folder to look at or use: [<new path>=]<file>[: <description>]; can be repeated')
  .option('--reference <file>', 'The same for something to read')
const searched = s => s.positional('[workspace]', 'Where to look; left out with --all').positional('[words...]', 'Words').option('--all', 'In every workspace')

function worktreeArgs(c) {
  const one = s => { s.positional('<address>', '<workspace>/<worktree>') }
  const checked = s => { s.positional('[address...]', '<workspace> or <workspace>/<worktree>').option('--all', 'Every workspace') }
  c.command('list', 'The open worktrees of a workspace: repository, branch and what is unsaved', s => { s.positional('<address...>', '<workspace>').option('--archive', 'Archived worktrees instead') })
    .command('read', 'One worktree with its last commit and its unsaved files', s => { s.positional('<address...>', '<workspace>/<worktree>') })
    .command('search', 'Worktrees whose name, description, repository or branch hold all the words; not the code in them', s => { searched(s) })
    .command('new', 'Make a git worktree', s => {
      s.positional('[workspace]', 'Where it goes').positional('[name]', 'Its name, and that of its branch').option('--description <text>', 'One sentence on what it is for')
        .option('--branch <branch>', 'Another branch than its name; one that is there already is continued').option('--from <ref>', 'Where a new branch begins (default: the main branch)')
        .option('--repo <folder>', 'A repository inside this project instead of the project itself')
    })
    .command('archive', 'Put a worktree aside, with everything unsaved in it', one)
    .command('restore', 'Take a worktree out of the archive', one)
    .command('remove', 'Delete a worktree; stops when something in it is saved nowhere else. The branch stays', one)
    .command('broken', 'Index lines without a folder, and folders git cannot read', checked)
    .command('dead', 'Worktrees no index leads to, or nobody says what they are for', checked)
}

function sessionArgs(c) {
  const one = s => s.positional('<address>', '<workspace>/<session>')
  const checked = s => { s.positional('[address...]', '<workspace> or <workspace>/<session>').option('--all', 'Every workspace') }
  c.command('list', 'The open sessions of a workspace', s => {
    s.positional('<address...>', '<workspace>').option('--tag <tag>', 'Only sessions with this tag')
      .option('--archive', 'Closed sessions instead').option('--sort <order>', 'new or old first (default: the order of the index)')
  })
    .command('read', 'One session in full', s => { s.positional('<address...>', '<workspace>/<session>') })
    .command('search', 'Sessions that hold all the words, closed ones and text files in references/ included', s => { searched(s) })
    .command('new', "Open a session. Its text comes on standard input, best from <<'END' with a word the text does not have", s => {
      s.positional('[workspace]', 'Where it goes').positional('[title]', 'A few words').option('--description <text>', 'One sentence on what it is about').option('--tags <tags>', 'Separated by commas')
        .option('--status <status>', 'open (default), active or waiting')
      files(s)
    })
    .command('add', 'Put files into a session and list them in its index.md', s => { files(one(s)) })
    .command('archive', 'Close a session as done', s => { one(s).option('--dropped', 'Dropped instead of done') })
    .command('restore', 'Open a closed session again', s => { one(s) })
    .command('broken', 'Named files that are missing or lie outside the session, and index lines without a folder', checked)
    .command('dead', 'Sessions and files nobody is led to, what is missing, and a status that does not fit', checked)
}

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('init', 'Make a workspace', c => { c.positional('<name>', 'Its name, usually that of the project').option('--at <folder>', 'The folder for workspaces (default: where the others are, or workspaces)') })
    .command('list', 'Every workspace: its name, what it is about and what is open in it')
    .command('worktree', 'The git worktrees of a workspace', worktreeArgs)
    .command('session', 'The sessions of a workspace', sessionArgs)
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  const [first, second] = parsed.$commands
  const group = groups[first]
  if (!group) return workspace[first](parsed)
  return second ? group[second](parsed) : rune.helpSection(first)
}
