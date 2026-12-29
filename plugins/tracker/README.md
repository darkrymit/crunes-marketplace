# Crunes Plugin: tracker

Reads and checks trackers. A tracker holds tasks: work that has been agreed to, and where each piece stands. A task is a folder with a `TASK.md`, and a tracker is a folder whose `index.md` says `tracker: <name>`. Everything is plain Markdown: a person or an AI writes it as normal files, and this plugin never writes.

```text
trackers/                                    the place
  index.md  README.md  AGENTS.md
  shop/                                      a tracker
    index.md  README.md  AGENTS.md
    tasks/
      index.md                               one line for each task, under Doing, Next or Waiting
      2026-12-28-1912-late-parcels/          a task
        TASK.md                              title, description, author, state, then what to do
        README.md  AGENTS.md
        index.md                             once there are files in references/ or assets/
        references/  assets/                 to read / to look at or use
    tasks-archive/                           the same, for closed ones
```

## Install

```bash
crunes marketplace add darkrymit/crunes-marketplace
crunes plugin install -g crunes@tracker
```

What a tracker is for and how its files look, with templates to copy, comes with the plugin: `crunes docs list tracker`.

## Commands

```text
crunes run tracker
├── list [tracker] [--tag <tag>] [--archive]
├── read <task>
├── search <words...>
├── broken [tracker]
└── dead [tracker]
```

| Command | Shows |
|---|---|
| `list` | open tasks: questions for the owner, doing, next, waiting, each in the order of `tasks/index.md`; with `--archive` the closed ones with their result |
| `read` | `TASK.md` and the names of its files. `<task>` is the folder name or a part of it; when several fit, their names |
| `search` | tasks that hold all the words, archived ones and text files in `references/` up to 500 kB included |
| `broken` | a named file that is missing or lies outside the task; a line in an index without a folder |
| `dead` | a task without a line in the `index.md` beside it, with the line to paste; a line that no longer says the same; an extra file nobody names; a task without title, description or text, or without README.md or AGENTS.md; a state that does not fit the folder or the heading; a waiting task without `question` or `waiting_for`; a closed one without `result` |

`[tracker]` is the tracker's name, or its folder when two share a name. `broken` and `dead` end with exit code 1 when they find something, or when a configured folder could not be searched. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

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

This list replaces the default one, so repeat what should stay, or write `roots+` to add to it. The permissions follow it. A project that lists its own `allow` replaces those, and then needs `fs.glob:<root>/**` and `fs.read:<root>/**` for each root.

## Permissions

`fs.glob` and `fs.read` for the folders in `roots`, nothing else.
