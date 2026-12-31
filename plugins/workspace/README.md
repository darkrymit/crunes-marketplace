# Crunes Plugin: workspace

Makes, lists and checks workspaces. A workspace is where work on a project happens. It holds git worktrees, copies of the code that each have a branch of their own, and sessions, folders with everything else that belongs to a piece of work.

```text
workspaces/                                  the place
  index.md  README.md  AGENTS.md
  shop/                                      a workspace
    index.md  README.md  AGENTS.md
    worktrees/                               index.md, and a folder for each worktree
      fix-timers/
    worktrees-archive/                       those put aside, still working worktrees
    sessions/
      2026-12-28-191230125-slow-refresh/     a session
        SESSION.md                           title, description, status, tags, then what it is about
        index.md  references/  assets/       what came with it; any other folder is free
    sessions-archive/
```

## Install

```bash
crunes marketplace add darkrymit/crunes-marketplace
crunes plugin install -g crunes@workspace
```

What a workspace is for and how its files look, with templates to copy, comes with the plugin: `crunes docs list workspace`.

## Commands

```bash
crunes run workspace init shop
crunes run workspace worktree new shop fix-timers --description "Timers stop too early."
crunes run workspace session new shop "Slow refresh" --description "The list takes minutes to come up." <<'END'
Nine minutes on Monday. It should be seconds again.
END
```

Each kind of thing has its own group of commands.

| Command | Does |
|---|---|
| `init <name>` | makes a workspace with its indexes, README and AGENTS, in the folder where the others are or in `workspaces/`; `--at` names another |
| `list` | every workspace with what its index says about it and what is open in it |

### Worktrees

| Command | Does |
|---|---|
| `worktree list <workspace...>` | the open ones with repository, branch and unsaved files; `--archive` those put aside |
| `worktree read <address...>` | one with its last commit and the unsaved files by name |
| `worktree search <workspace> <words...>` | by name, description, repository or branch, not in the code; `--all <words...>` looks into every workspace |
| `worktree new <workspace> <name>` | makes one, with `--description`. The branch is called like it, or as `--branch` says. A branch that is there already, or that `origin` has, is continued. A new one begins at `--from`, else at the main branch of `origin`, else at `main` or `master`. `--repo api` takes the repository in the folder `api` instead of that of the project |
| `worktree archive <address>` | puts it aside with everything unsaved in it |
| `worktree restore <address>` | takes it back |
| `worktree remove <address>` | deletes it; the branch stays. Stops when a file is unsaved or a commit is on no branch. Files git ignores, such as `node_modules` or `.env`, go without a word |
| `worktree broken <address...>` | lines without a folder, and folders git cannot read; `--all` for every workspace |
| `worktree dead <address...>` | worktrees without a line, or whose line does not say what they are for; `--all` for every workspace |

### Sessions

| Command | Does |
|---|---|
| `session list <workspace...>` | the open ones, those with the tag `pin` first. `--tag`, `--archive`, `--sort new\|old` |
| `session read <address...>` | one in full with the names of its files |
| `session search <workspace> <words...>` | those that hold all the words, closed ones and text files in `references/` up to 500 kB included; `--all <words...>` looks into every workspace |
| `session new <workspace> <title>` | opens one, with `--description` and its text on standard input. `--tags a,b`, `--status open\|active\|waiting`, `--asset`, `--reference`. Lists everything that is missing and then writes nothing |
| `session add <address>` | puts files into one that is there already |
| `session archive <address>` | closes it as `done`, or with `--dropped` as `dropped` |
| `session restore <address>` | opens it again |
| `session broken <address...>` | a named file that is missing or lies outside the session; a line without a folder; `--all` for every workspace |
| `session dead <address...>` | what nobody is led to, with the line to paste; whatever is missing; a status that does not fit the folder; `--all` for every workspace |

An address is `<workspace>/<name>` with the whole name of the folder, as `list` prints it, or a path. It stays the same in the archive. `broken` and `dead` also take a whole workspace. They end with exit code 1 when they find something. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

`--asset` and `--reference` can be given several times, each as `[<new path>=]<file>[: <description>]`. A folder comes in whole, up to 200 files, and `icons/=: The icons we tried` makes an empty one. Nothing is overwritten, and hidden files are not taken. In a session only these two folders are checked; whatever else lies in it is free.

## Settings

Every folder called `workspaces` is found, however deep it lies below the one you are in. `node_modules`, hidden folders and the insides of worktrees are left out. To name the places yourself, set `roots`; a `*` may stand in them:

```json
{ "runes": { "crunes@workspace:workspace": { "vars": { "roots": ["notes/workspaces"] } } } }
```

This goes into the project's `.crunes/config.json` and replaces the default; `roots+` adds to it. The permissions follow it. `sources` in the same place names the folders `--asset` and `--reference` may take files from: the project, the desktop, the downloads and the temporary folder.

## Hooks

`hooks` in the same place names runes that are told when a worktree or a session is made, one after another. A project that has to install something or copy an ignored file into each new worktree does it there. Each gets one JSON object on its standard input and leaves alone what it does not know:

```json
{ "event": "after_create_worktree", "dir": "workspaces/shop/worktrees/fix-timers",
  "item": { "title": "fix-timers", "description": "Timers stop too early.", "branch": "fix-timers", "repo": "." } }
```

The events are `before_create_worktree`, `after_create_worktree`, `before_create_session` and `after_create_session`. The `item` of a session has `title`, `description`, `status` and `tags`. A hook answers nothing, or `{ "decision": "deny", "reason": "…" }`. Before, that stops the command, and so does a hook that fails. After, both are only reported, and what was made stays. A program in another language works too: give it an entry in the project's config whose `run.command` is that program.

## Permissions

`fs.glob`, `fs.read` and `fs.write` for the folders in `roots`, `fs.glob` and `fs.read` for those in `sources`, `rune.run` for the runes in `hooks`, and these parts of git: `worktree add`, `move` and `remove`, `status`, `log`, and lookups. Nothing that pushes, fetches or resets.
