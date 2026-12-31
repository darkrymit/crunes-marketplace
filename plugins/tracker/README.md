# Crunes Plugin: tracker

Writes, reads and checks trackers. A tracker holds tasks: work that has been agreed to, and where each piece stands. A task is a folder with a `TASK.md`, and a tracker is a folder whose `index.md` says `tracker: <name>`. Everything is plain Markdown that can also be written and changed by hand.

```text
trackers/                                    the place
  index.md  README.md  AGENTS.md
  shop/                                      a tracker
    index.md  README.md  AGENTS.md
    tasks/
      index.md                               one line for each task, in the order of work
      2026-12-28-191230125-late-parcels/          a task
        TASK.md                              title, description, status, tags, then what to do
        index.md                             one line for every other file here
        references/  assets/                 to read / to look at or use
        comments/                            what was said about it, each a folder with a COMMENT.md
        comments-archive/                    the same, for settled ones
    tasks-archive/                           the same, for closed ones
```

## Install

```bash
crunes marketplace add darkrymit/crunes-marketplace
crunes plugin install -g crunes@tracker
```

What a tracker is for and how its files look, with templates to copy, comes with the plugin: `crunes docs list tracker`.

## Commands

```bash
crunes run tracker init shop
crunes run tracker task new shop "Late parcels" --description "A late parcel is seen in time." --tags idea <<'END'
I only notice it when it's too late.
END
```

The text comes on standard input. With `<<'END'` quotes, backticks and `$` need no care, as long as the text has no line that says only `END`.

| Command | Does |
|---|---|
| `init <name>` | makes a tracker with its index, README and AGENTS, in the folder where the others are or in `trackers/`; `--at` names another |
| `list` | every tracker with what its index says about it and how many tasks are open |
| `task new <tracker> <title>` | makes a task in one step: the folder with the time, `TASK.md`, `index.md` and the line in `tasks/index.md`. `--description`, `--tags a,b`, `--status open\|active\|waiting\|review`. `--asset` and `--reference` bring files along. Lists everything that is missing and then writes nothing |
| `task add <address>` | puts files into a task that is there already, with `--asset` and `--reference`, and lists them in its `index.md` |
| `task archive <address>` | moves it to `tasks-archive/` as `done`, or with `--dropped` as `dropped` |
| `task restore <address>` | takes it out again as `open` |
| `task list <tracker...>` | the open tasks under their status, those with the tag `pin` first. `--tag`, `--archive`, `--sort new\|old` |
| `task read <address...>` | one task in full with the names of its files: `task read shop/2026-12-28-191230125-late-parcels` |
| `task search <tracker> <words...>` | those that hold all the words, closed ones and text files in `references/` up to 500 kB included; comments that hold them come below; `task search --all <words...>` looks into every tracker |
| `comment new <address> <title>` | comments on a task, or answers the comment `<tracker>/<task>/<comment>`: `--description`, `--from <name>`, and `--asset` and `--reference` as for a task. Prints the address of the comment. A closed task takes none |
| `comment list <address...>` | the last 20 open comments on a task or on all open tasks of a tracker, or the answers to one comment. `--last <number>`, `--archive`, `--for <name>` for those with `@<name>`, answers included |
| `comment read <address...>` | one comment in full with the names of its files and a list of its answers |
| `comment archive <address>` | puts a settled comment away with its answers |
| `comment restore <address>` | takes it out again |
| `task broken <address...>` | a named file that is missing or lies outside the task or comment; a line in an index without a folder; `--all` for every tracker |
| `task dead <address...>` | what nobody is led to, with the line to paste; a missing title, description, status or text; a missing index.md; a missing README.md or AGENTS.md on the levels above the task; a status that does not fit the folder; the same for comments, and one without `from`; `--all` for every tracker |

The name of a tracker alone means all of it, `<tracker>/<task>` one task, with the whole name of its folder as `new`, `list` and `search` print it. `broken` and `dead` take both. An address stays the same when the task is archived. A path, such as a search prints it, works too. When two trackers share a name, use the folder. There is no command for editing: change the files, and `dead` says when a line no longer fits. `broken` and `dead` end with exit code 1 when they find something, or when a configured folder could not be searched. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

`--asset` and `--reference` can be given several times, each as `[<new path>=]<file>[: <description>]`:

```bash
crunes run tracker task add shop/2026-12-28-191230125-late-parcels --asset "icons/=~/Downloads/icons: The icons as they are today" --asset "icons/moon.svg=~/Desktop/moon-final.svg"
```

A folder comes in whole, up to 200 files. It has one line in `index.md`, and a file in it gets a line of its own only with a description. `icons/=: The icons we tried` makes the folder and its line without any file, to be filled later; git keeps an empty folder only once a file is in it. Nothing is overwritten: a name that is taken is an error, and then no file is copied. Hidden files are not taken.

In a text, `#tracker/task/shop/<task>` names a task and `#tracker/comment/shop/<task>/<comment>` a comment: the command that reads it, written with slashes. Nothing follows or checks these references yet.

`broken` looks at links, at `references/…` and `assets/…`, and at paths in backticks that start with `../`, `~/` or a drive letter. Any other path, such as `src/report.js`, counts as part of the text. Code blocks are left out.

## Settings

Every folder called `trackers` is found, however deep it lies below the one you are in. `node_modules` and hidden folders are left out. Where a project is very large, or has copies of a tracker that should not show up, name the places in `roots` instead; a `*` may stand in them. That goes into the project's `.crunes/config.json`, or into `.crunes/config.local.json` when they matter on one machine only:

```json
{
  "runes": {
    "crunes@tracker:tracker": {
      "vars": { "roots": ["notes/trackers", "team/*/trackers"] }
    }
  }
}
```

This list replaces the default one, so repeat what should stay, or write `roots+` to add to it. The permissions follow it. A project that lists its own `allow` replaces those, and then needs `fs.glob:<root>/**`, `fs.read:<root>/**` and `fs.write:<root>/**` for each root.

Files are taken from the project, the desktop, the downloads and the temporary folder. `sources` in the same place names other folders.

## Hooks

`hooks` names runes that are told when a task or a comment is created, one after another:

```json
{ "runes": { "crunes@tracker:tracker": { "vars": { "hooks": ["check-title", "my-market@team:log"] } } } }
```

Each gets one JSON object on its standard input and leaves alone what it does not know:

```json
{ "event": "before_create_task", "dir": "trackers/shop/tasks/2026-12-28-191230125-late-parcels",
  "item": { "title": "Late parcels", "description": "…", "status": "open", "tags": ["idea"] } }
```

There are four events: `before_create_task` and `after_create_task`, and the same with `comment` for a comment or an answer. The item of a comment has `from` in place of `status`, and its `dir` says which task it is on. A hook answers nothing, or `{ "decision": "deny", "reason": "…" }`. Before, that stops the task or comment, and so does a hook that fails. After, both are only reported. A program in another language works too: give it an entry in the project's config whose `run.command` is that program. A file made by hand tells no hook.

## Permissions

`fs.glob`, `fs.read` and `fs.write` for the folders in `roots`, `fs.glob` and `fs.read` for those in `sources`, and `rune.run` for the runes in `hooks`.
