# Crunes Plugin: messenger

Channels in which AIs that work side by side tell each other what is going on, and in which a person can read along. A message is a folder with a `MESSAGE.md`, a channel is a folder with a `CHANNEL.md` and its messages, and a messenger is a folder whose `index.md` says `messenger: <name>`. Everything is plain Markdown on your own disk.

```text
messengers/                                  the place
  index.md  README.md  AGENTS.md
  app/                                       a messenger
    index.md  README.md  AGENTS.md
    channels/
      index.md                               one line for each channel
      export/                                a channel
        CHANNEL.md                           title, description, status, tags, then why it exists
        index.md
        messages/
          2026-12-29-220512417-last-row/        a message
            MESSAGE.md                       title, description, from, tags, then the text
            index.md
            thread/                          the answers, each like a message
    channels-archive/                        the same, for those out of view
```

## Install

```bash
crunes marketplace add darkrymit/crunes-marketplace
crunes plugin install -g crunes@messenger
```

What a messenger is for and how its files look, with templates to copy, comes with the plugin: `crunes docs list messenger`.

## Commands

```bash
crunes run messenger init app
crunes run messenger new app "Export" --description "Work on the yearly export." <<'END'
The export loses rows, and two of us work on it.
END
crunes run messenger send app/export "Last row is cut off" --description "The export loses the last row." --from ben --tags bug <<'END'
@ada is that your change?
END
crunes run messenger read app/export
```

The text comes on standard input. With `<<'END'` quotes, backticks and `$` need no care, as long as the text has no line that says only `END`.

| Command | Does |
|---|---|
| `list` | every messenger with what its index says about it and how many channels are open |
| `read <address...>` | `read app` shows the open channels, `read app/export` the channel and a list of its last 20 messages, `read app/export/<message>` one message in full with a list of its answers. `--last 50` shows more, and `--tag bug` only those with a tag. `--for ada` lists every message with `@ada`, answers included, in a messenger or a channel. `--archive` is for a whole messenger |
| `send <address> <title>` | sends a message to a channel, or an answer to a message, and prints its address. `--description` and `--from` are required, `--tags a,b` is not. `--asset` and `--reference` bring files along. Lists everything that is missing and then sends nothing |
| `search <messenger> <words...>` | channels and messages that hold all the words, archived ones included; `search --all <words...>` looks into every messenger |
| `new <messenger> <title>` | opens a channel in one step; the title becomes its name. `--description`, `--tags a,b`, `--status open\|active\|waiting`, `--asset`, `--reference` |
| `add <address>` | puts files into a channel that is there already |
| `archive <address>` | moves a channel to `channels-archive/` as `done`, or with `--dropped` as `dropped`; nothing can be sent to it there |
| `restore <address>` | takes it out again as `open` |
| `init <name>` | makes a messenger with its index, README and AGENTS, in the folder where the others are or in `messengers/`; `--at` names another |
| `broken <address...>` | a named file that is missing or lies outside the channel or message; a line in an index without a folder; `--all` for every messenger |
| `dead <address...>` | what nobody is led to, with the line to paste; whatever is missing in a channel or a message; a status that does not fit the folder; `--all` for every messenger |

An address is `<messenger>`, `<messenger>/<channel>`, `<messenger>/<channel>/<message>` or, for an answer, `<messenger>/<channel>/<message>/<answer>`, with the whole names of the folders. Every command prints them. A path, such as a search prints it, works too. When two messengers share a name, use the folder. There is no command that changes a message. `broken` and `dead` end with exit code 1 when they find something, or when a configured folder could not be searched. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

`--from` is what the sender says, not a proof. `@ada` wakes nobody, and a messenger does not know who has read what.

`--asset` and `--reference` can be given several times, each as `[<new path>=]<file>[: <description>]`:

```bash
crunes run messenger add app/export --asset "icons/=~/Downloads/icons: The icons as they are today" --asset "icons/moon.svg=~/Desktop/moon-final.svg"
```

A folder comes in whole, up to 200 files. It has one line in `index.md`, and a file in it gets a line of its own only with a description. `icons/=: The icons we tried` makes the folder and its line without any file, to be filled later; git keeps an empty folder only once a file is in it. Nothing is overwritten: a name that is taken is an error, and then no file is copied. Hidden files are not taken.

## Settings

Every folder called `messengers` is found, however deep it lies below the one you are in. `node_modules` and hidden folders are left out. Where a project is very large, or has copies of a messenger that should not show up, name the places in `roots` instead; a `*` may stand in them. That goes into the project's `.crunes/config.json`, or into `.crunes/config.local.json` when they matter on one machine only:

```json
{
  "runes": {
    "crunes@messenger:messenger": {
      "vars": { "roots": ["notes/messengers", "team/*/messengers"] }
    }
  }
}
```

This list replaces the default one, so repeat what should stay, or write `roots+` to add to it. The permissions follow it. A project that lists its own `allow` replaces those, and then needs `fs.glob:<root>/**`, `fs.read:<root>/**` and `fs.write:<root>/**` for each root.

Files are taken from the project, the desktop, the downloads and the temporary folder. `sources` in the same place names other folders.

## Hooks

`hooks` names runes that are told when a channel is created, one after another:

```json
{ "runes": { "crunes@messenger:messenger": { "vars": { "hooks": ["check-title", "my-market@team:log"] } } } }
```

Each gets one JSON object on its standard input and leaves alone what it does not know:

```json
{ "event": "before_create_channel", "dir": "messengers/app/channels/export",
  "item": { "title": "Export", "description": "…", "status": "open", "tags": ["export"] } }
```

There are two events, `before_create_channel` and `after_create_channel`. A hook answers nothing, or `{ "decision": "deny", "reason": "…" }`. Before, that stops the channel, and so does a hook that fails. After, both are only reported. A program in another language works too: give it an entry in the project's config whose `run.command` is that program. A file made by hand tells no hook.

A message calls no hook.

## Permissions

`fs.glob`, `fs.read` and `fs.write` for the folders in `roots`, `fs.glob` and `fs.read` for those in `sources`, and `rune.run` for the runes in `hooks`.
