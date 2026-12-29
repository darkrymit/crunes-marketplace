# Crunes Plugin: notepad

Reads and checks notepads. A notepad holds stickies: thoughts worth keeping that nobody has agreed to work on. A sticky is a folder with a `STICKY.md`, and a notepad is a folder whose `index.md` says `notepad: <name>`. Everything is plain Markdown: a person or an AI writes it as normal files, and this plugin never writes.

```text
notepads/                                    the place
  index.md  README.md  AGENTS.md
  shop/                                      a notepad
    index.md  README.md  AGENTS.md
    stickies/
      index.md                               one line for each sticky
      2026-12-28-1912-late-parcels/          a sticky
        STICKY.md                            title, description, author, tags, then the thought
        README.md  AGENTS.md
        index.md                             once there are files in references/ or assets/
        references/  assets/                 to read / to look at or use
    stickies-archive/                        the same, for those out of view
```

## Install

```bash
crunes marketplace add darkrymit/crunes-marketplace
crunes plugin install -g crunes@notepad
```

What a notepad is for and how its files look, with templates to copy, comes with the plugin: `crunes docs list notepad`.

## Commands

```text
crunes run notepad
├── list [notepad] [--tag <tag>] [--archive]
├── read <sticky>
├── search <words...>
├── broken [notepad]
└── dead [notepad]
```

| Command | Shows |
|---|---|
| `list` | each notepad with its folder, then title, description, folder name, tags and the number of files, newest first; with `--archive` the archived ones |
| `read` | `STICKY.md` and the names of its files. `<sticky>` is the folder name or a part of it; when several fit, their names |
| `search` | stickies that hold all the words, archived ones and text files in `references/` up to 500 kB included |
| `broken` | a named file that is missing or lies outside the sticky; a line in an index without a folder |
| `dead` | a sticky without a line in the `index.md` beside it, with the line to paste; a line that no longer says the same; an extra file nobody names; a sticky without title, description or text, or without README.md or AGENTS.md |

`[notepad]` is the notepad's name, or its folder when two share a name. `broken` and `dead` end with exit code 1 when they find something, or when a configured folder could not be searched. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

`broken` looks at links, at `references/…` and `assets/…`, and at paths in backticks that start with `../`, `~/` or a drive letter. Any other path, such as `src/report.js`, counts as part of the thought. Code blocks are left out.

## Settings

Every folder called `notepads` is found, however deep it lies below the one you are in. `node_modules` and hidden folders are left out. Where a project is very large, or has copies of a notepad that should not show up, name the places in `roots` instead; a `*` may stand in them. That goes into the project's `.crunes/config.json`, or into `.crunes/config.local.json` when they matter on one machine only:

```json
{
  "runes": {
    "crunes@notepad:notepad": {
      "vars": { "roots": ["notes/notepads", "team/*/notepads"] }
    }
  }
}
```

This list replaces the default one, so repeat what should stay, or write `roots+` to add to it. The permissions follow it. A project that lists its own `allow` replaces those, and then needs `fs.glob:<root>/**` and `fs.read:<root>/**` for each root.

## Permissions

`fs.glob` and `fs.read` for the folders in `roots`, nothing else.
