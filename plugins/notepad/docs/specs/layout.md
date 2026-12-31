---
type: spec
title: Notepad layout
description: The folders, files and templates of a notepad and its stickies, in plain Markdown that needs no tool.
tags: [notepad, stickies, folders, templates, files]
---
# Notepad layout

A sticky is a thought worth keeping that nobody has agreed to work on. It is a folder of plain Markdown files, and it lies in a notepad, which is a folder too. Both can be written without a tool.

## Tree

```text
notepads/                                   the place, anywhere in the project
  index.md  README.md  AGENTS.md
  <notepad>/                                usually one, named like the project
    index.md  README.md  AGENTS.md
    stickies/
      index.md                              the stickies, newest first
      <YYYY-MM-DD-HHMMSSmmm>-<words>/            one sticky
        STICKY.md
        index.md                            one line for every other file here
        references/                         to read: a log, an article, a longer text
        assets/                             to look at or use: a picture, data, a sample
    stickies-archive/                       those that had their time
      index.md
      <YYYY-MM-DD-HHMMSSmmm>-<words>/
```

## Notepad

The front matter of its `index.md` makes a folder a notepad and gives it a name.

```markdown
---
notepad: shop
---
# shop

Thoughts about shop that nobody has agreed to work on yet.

* [Stickies](stickies/index.md) - The thoughts, newest first.
* [Archive](stickies-archive/index.md) - Those that had their time.
```

`stickies/index.md` has one line for each sticky, newest first, with the title and description from its `STICKY.md`.

```markdown
# Stickies

* [Ping for late parcels](2026-12-28-191230125-late-parcels/STICKY.md) - Hear about a late parcel in time.
```

There can be several notepads beside each other. A new one is for stickies that would mislead somebody who reads both together. To group stickies by subject, use tags.

## Sticky

```markdown
---
title: Ping for late parcels
description: Hear about a late parcel in time.
status: open
tags: [idea]
---
I only notice it when it's too late. The list shows it, see `assets/list.png`.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on what it is about |
| `status` | required, one of the five below |
| `tags` | optional; look first which ones the notepad already uses. `pin` puts a sticky on top of the list, `bug` and `idea` say what kind of thing it is |

| Status | |
|---|---|
| `open` | a thought, nobody is at it |
| `active` | somebody is looking into it |
| `waiting` | put aside until something happens |
| `done` | it had its time |
| `dropped` | no longer relevant |

The last two lie in `stickies-archive/`, the others in `stickies/`.

The text is plain Markdown without a heading at the top, because the title is one. `##` sections are free. Whatever else matters, such as who asked for it, what came of it or what was tried, is said in the text.

The folder is named once, after the time, to the millisecond, and a few words of the title. The time comes from the clock (`date`), because AIs guess it wrong. `sticky new` takes care of both. The name is the sticky's id: it stays when the title changes, so that links to it keep working.

A sticky names only files in its own folder. What matters in a chat, a session's folder or a web page is told in the text or copied in; the web address may stand beside it, and so may the reference of another thing: `#<tool>/<kind>/<name>/<item>`, the command that reads it written with slashes, such as `#notepad/sticky/shop/<sticky>`. Every file has a line in the sticky's `index.md`. A folder needs only one line, `* [icons](assets/icons/) - The icons as they are today.`, and the files in it none.

## Changing and archiving

A sticky is changed by editing its files. When its title or description changes, so does its line in `stickies/index.md`.

One that has had its time moves to `stickies-archive/` with its line, and its status becomes `done` or `dropped`: `crunes run notepad sticky archive <notepad>/<sticky>`.

## Templates

`crunes run notepad init <name>` and `crunes run notepad sticky new` write these files. They may be adapted when a notepad or a sticky needs more explanation.

`notepads/README.md`

~~~markdown
# Notepads
Each folder here is a notepad with stickies: thoughts worth keeping that nobody has agreed to work on yet. The text of a sticky is in its `STICKY.md`.
~~~

`notepads/AGENTS.md`

~~~markdown
# AGENTS.md
- Do not start work because a sticky suggests it. Ask first.
- To write a sticky, follow the `AGENTS.md` of its notepad.
- A new notepad: `crunes run notepad init <name>`. Without crunes it is a folder whose `index.md` begins with `notepad: <name>` as front matter, and a line in [index.md](index.md).
~~~

`notepads/index.md`

~~~markdown
# Notepads

Each folder here is a notepad with thoughts nobody has agreed to work on yet.
~~~

`<notepad>/README.md`

~~~markdown
# Notepad: <notepad>
Thoughts about <notepad> that nobody has agreed to work on yet. [stickies/](stickies/index.md) lists them.
~~~

`<notepad>/AGENTS.md`

~~~markdown
# AGENTS.md
Do not start work because a sticky suggests it. Ask first.

To write one, with crunes:

```bash
crunes run notepad sticky new <notepad> "a few words" --description "one sentence on what it is about" --tags idea <<'END'
The thought in the words it was said in, then what one needs to know to understand it.
END
```

It prints the new folder. Files that matter go in with it, as often as needed: `--asset <file>` for pictures and data, `--reference <file>` for what is read. `--asset "icons/moon.svg=<file>: the new moon"` gives a file another name and says what it is. `crunes run notepad sticky add <notepad>/<sticky> --asset <file>` adds one later. Every file has a line in the sticky's `index.md`; a folder needs only one. A sticky names nothing outside its folder except web addresses and other things by their reference.

A reference is the command that reads a thing, written with slashes: `#notepad/sticky/<notepad>/<sticky>` is what `crunes run notepad sticky read <notepad>/<sticky>` shows. Things of other tools are named the same way. Write it in full, or nobody can open it. Tell in the sticky what matters of the other thing, because a reader should not have to open it.

The tag `pin` puts a sticky on top of the list; keep it for the few that everybody should see first. `bug` and `idea` say what kind of thing it is.

Without crunes, copy the shape of another sticky: a folder `stickies/<YYYY-MM-DD-HHMMSSmmm>-<a few words>` with `STICKY.md` and an `index.md` of its files, and its line on top of `stickies/index.md`. Take the time from the clock, to the millisecond: `date +%Y-%m-%d-%H%M%S%3N`.

To change one, edit its files, and its line in the index when title or description change. A folder is never renamed. `crunes run notepad sticky archive <notepad>/<sticky>` puts one away as done, with `--dropped` as no longer relevant.

`crunes run notepad sticky broken <notepad>` and `crunes run notepad sticky dead <notepad>` show what was forgotten.
~~~

`<notepad>/index.md`

~~~markdown
---
notepad: <notepad>
---
# <notepad>

Thoughts about <notepad> that nobody has agreed to work on yet.

* [Stickies](stickies/index.md) - The thoughts, newest first.
* [Archive](stickies-archive/index.md) - Those that had their time.
~~~

`<notepad>/stickies/index.md`

~~~markdown
# Stickies
~~~

`<notepad>/stickies-archive/index.md`

~~~markdown
# Archive
~~~

`<sticky>/index.md`

~~~markdown
# Files

* [STICKY.md](STICKY.md) - The thought.
~~~
