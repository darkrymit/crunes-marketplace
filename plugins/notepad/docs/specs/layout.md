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
      <YYYY-MM-DD-HHMM>-<words>/            one sticky
        STICKY.md
        README.md  AGENTS.md
        index.md                            once there are files in references/ or assets/
        references/                         to read: a log, an article, a longer text
        assets/                             to look at or use: a picture, data, a sample
    stickies-archive/                       those that had their time
      index.md
      <YYYY-MM-DD-HHMM>-<words>/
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

* [Ping for late parcels](2026-12-28-1912-late-parcels/STICKY.md) - Hear about a late parcel in time.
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
| `tags` | optional; look first which ones the notepad already uses |

| Status | |
|---|---|
| `open` | a thought, nobody is at it |
| `active` | somebody is looking into it |
| `waiting` | put aside until something happens |
| `done` | it had its time, for example because it became a task |
| `dropped` | no longer relevant |

The last two lie in `stickies-archive/`, the others in `stickies/`.

The text is plain Markdown without a heading at the top, because the title is one. `##` sections are free. Whatever else matters, such as who asked for it, what came of it or what was tried, is said in the text.

The folder is named once, after the time and a few words of the title. The time comes from the clock (`date`), because AIs guess it wrong. `new` takes care of both. The name is the sticky's id: it stays when the title changes, so that links to it keep working.

A sticky names only files in its own folder. What matters in a chat, a session's folder or a web page is told in the text or copied in; the web address may stand beside it. A file in `references/` or `assets/` has a line in the sticky's `index.md`, and `STICKY.md` names the file or the index.

## Changing and archiving

A sticky is changed by editing its files. When its title or description changes, so does its line in `stickies/index.md`.

One that has had its time moves to `stickies-archive/` with its line, and its status becomes `done` or `dropped`: `crunes run notepad archive <sticky>`. When somebody agrees to do what it says, a task is made from it in a tracker, and the sticky is archived.

## Templates

`crunes run notepad init <name>` and `crunes run notepad new` write these files. They may be adapted when a notepad or a sticky needs more explanation.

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
crunes run notepad new "a few words" --description "one sentence on what it is about" --tags idea <<'END'
The thought in the words it was said in, then what one needs to know to understand it.
END
```

It prints the new folder. Files that matter go in there: `references/` for what is read, `assets/` for pictures and data, both listed in an `index.md` beside them. A sticky names nothing outside its folder except web addresses.

Without crunes, copy the shape of another sticky: a folder `stickies/<YYYY-MM-DD-HHMM>-<a few words>` with `STICKY.md`, `README.md` and `AGENTS.md`, and its line on top of `stickies/index.md`. Take the time from `date`.

To change one, edit its files, and its line in the index when title or description change. A folder is never renamed. `crunes run notepad archive <sticky>` puts one away as done, with `--dropped` as no longer relevant.

`crunes run notepad broken` and `crunes run notepad dead` show what was forgotten.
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

`<sticky>/README.md`

~~~markdown
A sticky: a thought nobody has agreed to work on yet. The text is in [STICKY.md](STICKY.md).
~~~

`<sticky>/AGENTS.md`

~~~markdown
Do not start work because of this sticky. Ask first. Its folder is never renamed.
~~~
