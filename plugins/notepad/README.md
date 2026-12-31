# Crunes Plugin: notepad

Writes, reads and checks notepads. A notepad holds stickies: thoughts worth keeping that nobody has agreed to work on. A sticky is a folder with a `STICKY.md`, and a notepad is a folder whose `index.md` says `notepad: <name>`. Everything is plain Markdown that can also be written and changed by hand.

```text
notepads/                                    the place
  index.md  README.md  AGENTS.md
  shop/                                      a notepad
    index.md  README.md  AGENTS.md
    stickies/
      index.md                               one line for each sticky
      2026-12-28-191230125-late-parcels/          a sticky
        STICKY.md                            title, description, status, tags, then the thought
        index.md                             one line for every other file here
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

```bash
crunes run notepad init shop
crunes run notepad sticky new shop "Late parcels" --description "Hear about a late parcel in time." --tags idea <<'END'
I only notice it when it's too late.
END
```

The text comes on standard input. With `<<'END'` quotes, backticks and `$` need no care, as long as the text has no line that says only `END`.

| Command | Does |
|---|---|
| `init <name>` | makes a notepad with its index, README and AGENTS, in the folder where the others are or in `notepads/`; `--at` names another |
| `list` | every notepad with what its index says about it and how many stickies are open |
| `sticky new <notepad> <title>` | makes a sticky in one step: the folder with the time, `STICKY.md`, `index.md` and the line in `stickies/index.md`. `--description`, `--tags a,b`, `--status open\|active\|waiting`. `--asset` and `--reference` bring files along. Lists everything that is missing and then writes nothing |
| `sticky add <address>` | puts files into a sticky that is there already, with `--asset` and `--reference`, and lists them in its `index.md` |
| `sticky archive <address>` | moves it to `stickies-archive/` as `done`, or with `--dropped` as `dropped` |
| `sticky restore <address>` | takes it out again as `open` |
| `sticky list <notepad...>` | the open stickies, those with the tag `pin` first. `--tag`, `--archive`, `--sort new\|old` |
| `sticky read <address...>` | one sticky in full with the names of its files: `sticky read shop/2026-12-28-191230125-late-parcels` |
| `sticky search <notepad> <words...>` | those that hold all the words, archived ones and text files in `references/` up to 500 kB included; `sticky search --all <words...>` looks into every notepad |
| `sticky broken <address...>` | a named file that is missing or lies outside the sticky; a line in an index without a folder; `--all` for every notepad |
| `sticky dead <address...>` | what nobody is led to, with the line to paste; a missing title, description, status or text; a missing index.md; a missing README.md or AGENTS.md on the levels above the sticky; a status that does not fit the folder; `--all` for every notepad |

The name of a notepad alone means all of it, `<notepad>/<sticky>` one sticky, with the whole name of its folder as `new`, `list` and `search` print it. `broken` and `dead` take both. An address stays the same when the sticky is archived. A path, such as a search prints it, works too. When two notepads share a name, use the folder. There is no command for editing: change the files, and `dead` says when a line no longer fits. `broken` and `dead` end with exit code 1 when they find something, or when a configured folder could not be searched. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

`--asset` and `--reference` can be given several times, each as `[<new path>=]<file>[: <description>]`:

```bash
crunes run notepad sticky add shop/2026-12-28-191230125-late-parcels --asset "icons/=~/Downloads/icons: The icons as they are today" --asset "icons/moon.svg=~/Desktop/moon-final.svg"
```

A folder comes in whole, up to 200 files. It has one line in `index.md`, and a file in it gets a line of its own only with a description. `icons/=: The icons we tried` makes the folder and its line without any file, to be filled later; git keeps an empty folder only once a file is in it. Nothing is overwritten: a name that is taken is an error, and then no file is copied. Hidden files are not taken.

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

This list replaces the default one, so repeat what should stay, or write `roots+` to add to it. The permissions follow it. A project that lists its own `allow` replaces those, and then needs `fs.glob:<root>/**`, `fs.read:<root>/**` and `fs.write:<root>/**` for each root.

Files are taken from the project, the desktop, the downloads and the temporary folder. `sources` in the same place names other folders.

## Hooks

`hooks` names runes that are told when a sticky is created, one after another:

```json
{ "runes": { "crunes@notepad:notepad": { "vars": { "hooks": ["check-title", "my-market@team:log"] } } } }
```

Each gets one JSON object on its standard input and leaves alone what it does not know:

```json
{ "event": "before_create_sticky", "dir": "notepads/shop/stickies/2026-12-28-191230125-late-parcels",
  "item": { "title": "Late parcels", "description": "…", "status": "open", "tags": ["idea"] } }
```

There are two events, `before_create_sticky` and `after_create_sticky`. A hook answers nothing, or `{ "decision": "deny", "reason": "…" }`. Before, that stops the sticky, and so does a hook that fails. After, both are only reported. A program in another language works too: give it an entry in the project's config whose `run.command` is that program. A file made by hand tells no hook.

## Permissions

`fs.glob`, `fs.read` and `fs.write` for the folders in `roots`, `fs.glob` and `fs.read` for those in `sources`, and `rune.run` for the runes in `hooks`.
