# Crunes Plugin: notepad

Writes, reads and checks notepads. A notepad holds stickies: thoughts worth keeping that nobody has agreed to work on. A sticky is a folder with a `STICKY.md`, and a notepad is a folder whose `index.md` says `notepad: <name>`. Everything is plain Markdown that can also be written and changed by hand.

```text
notepads/                                    the place
  index.md  README.md  AGENTS.md
  shop/                                      a notepad
    index.md  README.md  AGENTS.md
    stickies/
      index.md                               one line for each sticky
      2026-12-28-1912-late-parcels/          a sticky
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
crunes run notepad new "Late parcels" --description "Hear about a late parcel in time." --tags idea <<'END'
I only notice it when it's too late.
END
```

The text comes on standard input. With `<<'END'` quotes, backticks and `$` need no care, as long as the text has no line that says only `END`.

| Command | Does |
|---|---|
| `init <name>` | makes a notepad with its index, README and AGENTS, in the folder where the others are or in `notepads/`; `--at` names another |
| `new [title]` | makes a sticky in one step: the folder with the time, `STICKY.md`, `index.md` and the line in `stickies/index.md`. `--description`, `--tags a,b`, `--status open\|active\|waiting`, and `--in <notepad>` when there are several. `--asset` and `--reference` bring files along. Lists everything that is missing and then writes nothing |
| `add <address>` | puts files into a sticky that is there already, with `--asset` and `--reference`, and lists them in its `index.md` |
| `archive <sticky>` | moves it to `stickies-archive/` as `done`, or with `--dropped` as `dropped`; a text on standard input is added at its end |
| `restore <sticky>` | takes it out again as `open` |
| `list` | every notepad with what its index says about it and how many stickies are open |
| `read <address...>` | `read shop` shows the open stickies of shop, `read shop/late-parcels` one sticky in full with the names of its files. For a whole notepad: `--tag`, `--archive`, `--sort new\|old` |
| `search <notepad> <words...>` | those that hold all the words, archived ones and text files in `references/` up to 500 kB included; `search --all <words...>` looks into every notepad |
| `broken <address...>` | a named file that is missing or lies outside the sticky; a line in an index without a folder; `--all` for every notepad |
| `dead <address...>` | what nobody is led to, with the line to paste; a missing title, description, status or text; a missing index.md; a missing README.md or AGENTS.md on the levels above the sticky; a status that does not fit the folder; `--all` for every notepad |

An address is `<notepad>` or `<notepad>/<sticky>`, where `<sticky>` is the folder name or a part of it. It stays the same when the sticky is archived. Without `<notepad>/` it works as long as only one fits, and a path, such as a search prints it, works too. When two notepads share a name, use the folder. There is no command for editing: change the files, and `dead` says when a line no longer fits. `broken` and `dead` end with exit code 1 when they find something, or when a configured folder could not be searched. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

`--asset` and `--reference` can be given several times, each as `[<new path>=]<file>[: <description>]`:

```bash
crunes run notepad add shop/late-parcels --asset "icons/=~/Downloads/icons: The icons as they are today" --asset "icons/moon.svg=~/Desktop/moon-final.svg"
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

`hooks` names runes that are told what happens, one after another:

```json
{ "runes": { "crunes@notepad:notepad": { "vars": { "hooks": ["check-titles", "my-market@team:log"] } } } }
```

Each gets one JSON object on its standard input and leaves alone what it does not care about:

```json
{ "event": "before_create", "kind": "sticky", "plugin": "crunes@notepad:notepad", "in": "shop", "dir": "notepads/shop/stickies/2026-12-28-1912-late-parcels",
  "item": { "id": "2026-12-28-1912-late-parcels", "title": "Late parcels", "description": "…", "status": "open", "tags": ["idea"] } }
```

| Event | When a hook fails |
|---|---|
| `before_create`, `before_archive` | nothing happens, and its message is shown |
| `after_create` | what was just made is taken back |
| `after_archive`, `after_restore` | it is reported, and nothing is undone |

`kind` is `sticky`, or `notepad` for `init`. What a hook prints is shown below the result. A program in another language works too: give it an entry in the project's config whose `run.command` is that program. A file changed by hand tells no hook.

## Permissions

`fs.glob`, `fs.read` and `fs.write` for the folders in `roots`, `fs.glob` and `fs.read` for those in `sources`, and `rune.run` for the runes in `hooks`.
