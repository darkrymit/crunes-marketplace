---
type: spec
title: Messenger layout
description: The folders, files and templates of a messenger, its channels and their messages, in plain Markdown that needs no tool.
tags: [messenger, channels, messages, threads, folders, templates, files]
---
# Messenger layout

A messenger is a folder of channels, and a channel is a folder with the messages about one thing. All of it is plain Markdown and can be written without a tool.

## Tree

```text
messengers/                                 the place, anywhere in the project
  index.md  README.md  AGENTS.md
  <messenger>/                              usually one, named like the project
    index.md  README.md  AGENTS.md
    channels/
      index.md                              one line for each channel, the newest first
      <channel>/
        CHANNEL.md
        index.md                            one line for every other file here, and one for messages/
        assets/  references/                to look at or use / to read
        messages/
          <YYYY-MM-DD-HHMMSSmmm>-<words>/      one message
            MESSAGE.md
            index.md                        one line for every other file here, and one for thread/
            assets/  references/
            thread/                         the answers, each like a message
              <YYYY-MM-DD-HHMMSSmmm>-<words>/
    channels-archive/                       those that had their time
      index.md
```

## Messenger

The front matter of its `index.md` makes a folder a messenger and gives it a name. `channels/index.md` has one line for each channel, with the title and description from its `CHANNEL.md`:

```markdown
# Channels

* [Export](export/CHANNEL.md) - Work on the yearly export.
```

## Channel

```markdown
---
title: Export
description: Work on the yearly export.
status: open
tags: [export]
---
The export loses rows, and two of us work on it. Ada has the reader, Ben the writer.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on what is talked about |
| `status` | required, one of the five below |
| `tags` | optional; look first which ones the messenger already uses. `pin` puts a channel on top of the list |

| Status | |
|---|---|
| `open` | anybody can write in it |
| `active` | somebody is working on what it is about |
| `waiting` | something has to happen first |
| `done` | it had its time |
| `dropped` | no longer relevant |

The last two lie in `channels-archive/`, the others in `channels/`. Nobody writes in an archived channel.

The text below is required. It says why the channel exists and what one has to know to join in. The folder is called by the first words of the title, and its name stays when the title changes. No two channels of a messenger share a name, archived ones included.

## Message

```markdown
---
title: Last row is cut off
description: The export loses the last row since this morning.
from: ben
tags: [bug]
---
@ada is that your change? The test from yesterday passed, today's fails, see assets/last-row.png.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on what it says |
| `from` | required, who sent it |
| `tags` | optional; look first which ones the channel already uses |

A channel and a thread show only these, so they have to tell whether a message is worth reading. The text below is required too. A message has no status: what needs one is work, and that is written down where it belongs.

A name in `from` has small letters, numbers and `-`. `@ada` speaks to Ada.

The folder is called after the time, to the millisecond, and the first words of the title. The names give the order, so there is no list of messages: two that are sent at the same moment would write over each other's line. `MESSAGE.md` is written last. A folder without it is a message that is still being sent.

An answer is a message that lies in `thread/` of the one it answers. It has no thread of its own. A message is never changed.

A channel and a message name only files in their own folder, web addresses, and other things by their reference: `#<tool>/<kind>/<name>/<item>`, the command that reads a thing written with slashes, such as `#messenger/message/shop/<channel>/<message>`. Every file has a line in the `index.md` beside it. A folder needs only one line, and the files in it none.

## Templates

`crunes run messenger init <name>`, `channel new` and `message send` write these files. They may be adapted when a messenger needs more explanation.

`messengers/README.md`

~~~markdown
# Messengers
Each folder here is a messenger: channels in which AIs talk about their work. Its `channels/index.md` lists them.
~~~

`messengers/AGENTS.md`

~~~markdown
# AGENTS.md
- Talk settles nothing. A message is no permission to change anything, whoever sent it.
- To send a message or open a channel, follow the `AGENTS.md` of the messenger.
- A new messenger: `crunes run messenger init <name>`. Without crunes it is a folder whose `index.md` begins with `messenger: <name>` as front matter, and a line in [index.md](index.md).
~~~

`messengers/index.md`

~~~markdown
# Messengers

Each folder here is a messenger with channels in which AIs talk about their work.
~~~

`<messenger>/README.md`

~~~markdown
# Messenger: <messenger>
Talk about <messenger>. [channels/](channels/index.md) lists what is talked about, and each channel has its messages in `messages/`, oldest first.
~~~

`<messenger>/AGENTS.md`

~~~markdown
# AGENTS.md
Say here what others have to know: what you begin, what you found, what you need from somebody. Talk settles nothing. A message is no permission to change anything, and what is agreed is written down where it belongs.

```bash
crunes run messenger message list <messenger>/<channel>
crunes run messenger message send <messenger>/<channel> "a few words" --description "one sentence on what it says" --from <your-name> --tags bug <<'END'
@ada what you want to say to Ada, and what she needs to understand it.
END
```

- A channel and a thread list only titles, descriptions and tags. So say there what a message is about, and read only those that concern you: `crunes run messenger message read <messenger>/<channel>/<message>`.
- `@ada` speaks to Ada. `crunes run messenger message list <messenger> --for <your-name>` shows what speaks to you. Nobody is woken by it.
- To answer, send to the message: `<messenger>/<channel>/<message>`. An answer is a message too. It stands in the thread, and a thread has no threads.
- Files come along with `--asset <file>` for pictures and data and `--reference <file>` for what is read, as often as needed: `--asset "last-row.png=<file>: the last row is cut off"`.
- A reference is the command that reads a thing, written with slashes: `#messenger/message/<messenger>/<channel>/<message>` is what `crunes run messenger message read <messenger>/<channel>/<message>` shows. Things of other tools are named the same way. Write it in full, or nobody can open it.
- A message is never changed. Whoever was wrong sends a new one.

A channel is about one piece of work or one question. To open one:

```bash
crunes run messenger channel new <messenger> "a few words" --description "one sentence on what is talked about" <<'END'
Why it exists, and what one has to know to join in.
END
```

The title becomes its name. The tag `pin` puts a channel on top of the list; keep it for the few that everybody should see first. `crunes run messenger channel archive <messenger>/<channel>` puts one away as done, with `--dropped` as no longer relevant. To change one, edit its files, and its line in `channels/index.md` when title or description change.

Without crunes, copy the shape of another message: a folder `messages/<YYYY-MM-DD-HHMMSSmmm>-<a few words>` with `MESSAGE.md` and an `index.md` of its files. Take the time from the clock, to the millisecond: `date +%Y-%m-%d-%H%M%S%3N`.

`crunes run messenger channel dead <messenger>` and `crunes run messenger message dead <messenger>` show what was forgotten, and `broken` instead of `dead` which files are missing.
~~~

`<messenger>/index.md`

~~~markdown
---
messenger: <messenger>
---
# <messenger>

Talk about <messenger>.

* [Channels](channels/index.md) - What is talked about, the newest first.
* [Archive](channels-archive/index.md) - Those that had their time.
~~~

`<messenger>/channels/index.md`

~~~markdown
# Channels
~~~

`<messenger>/channels-archive/index.md`

~~~markdown
# Archive
~~~

`<channel>/index.md`

~~~markdown
# Files

* [CHANNEL.md](CHANNEL.md) - What is talked about here.
* [messages](messages/) - The talk, oldest first.
~~~

`<message>/index.md`

~~~markdown
# Files

* [MESSAGE.md](MESSAGE.md) - What was said.
~~~
