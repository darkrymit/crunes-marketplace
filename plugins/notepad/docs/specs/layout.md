---
type: spec
title: Notepad layout
description: The folders, files and templates of a notepad and its stickies, in plain Markdown that needs no tool.
tags: [notepad, stickies, folders, templates, files]
---
# Notepad layout

A sticky is a thought worth keeping that nobody has agreed to work on. It is a folder of plain Markdown files, and it lies in a notepad, which is a folder too. People and AIs write both without a tool.

## Tree

```text
notepads/                                   the place, for example toolkit/notepads/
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
    stickies-archive/                       once there is something to archive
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
author: owner
tags: [idea]
---
I only notice it when it's too late. The list shows it, see `assets/list.png`.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on what it is about |
| `author` | who started the thought, also when somebody else wrote it down |
| `tags` | optional; look first which ones the notepad already uses |

The folder is named once, after the time and a few words of the title. The time comes from the clock (`date`), because AIs guess it wrong. The name is the sticky's id: it stays when the title changes, so that links to it keep working.

A sticky names only files in its own folder. What matters in a chat, a session's folder or a web page is told in the text or copied in; the web address may stand beside it. A file in `references/` or `assets/` has a line in the sticky's `index.md`, and `STICKY.md` names the file or the index.

## Changing and deleting

A sticky is changed, moved and deleted like any other file, and its line in `stickies/index.md` is changed in the same step. One that has had its time, but may be worth finding again, moves to `stickies-archive/` with its line.

When somebody agrees to do what it says, it becomes a task: its folder moves to a tracker, and `STICKY.md` becomes `TASK.md`.

## Templates

`notepads/README.md`

```markdown
# Notepads
Each folder here is a notepad with stickies: thoughts worth keeping that nobody has agreed to work on yet. The text of a sticky is in its `STICKY.md`.
```

`notepads/AGENTS.md`

```markdown
# AGENTS.md
- Do not start work because a sticky suggests it. Ask first.
- To write a sticky, follow the `AGENTS.md` of its notepad.
- A new notepad is a folder whose `index.md` begins with `notepad: <name>` as front matter. Give it a line in [index.md](index.md).
```

`<notepad>/README.md`

```markdown
# Notepad: <notepad>
Thoughts about <notepad> that nobody has agreed to work on yet. [stickies/](stickies/index.md) lists them.
```

`<notepad>/AGENTS.md`

```markdown
# AGENTS.md
Do not start work because a sticky suggests it. Ask first.

To write one:
1. Run `date` and make a folder `stickies/<YYYY-MM-DD-HHMM>-<a few words>`. Never rename it later.
2. Write `STICKY.md`. Its front matter has `title`, `description` (one sentence), `author` (who started the thought) and, if useful, `tags`. Below comes the thought in the words it was said in, then what one needs to know to understand it.
3. Copy in the files that matter: `references/` for what is read, `assets/` for pictures and data. List them in an `index.md` in the sticky's folder. Name nothing outside that folder except web addresses.
4. Add a `README.md` with the line "A sticky: a thought nobody has agreed to work on yet. The text is in [STICKY.md](STICKY.md)." and an `AGENTS.md` with the line "Do not start work because of this sticky. Ask first. Its folder is never renamed."
5. Add its line on top of `stickies/index.md`: `* [title](folder/STICKY.md) - description`.

After changing or deleting a sticky, correct that line too. To archive one, move its folder to `stickies-archive/` and its line to the `index.md` there.

With crunes installed, `crunes run notepad broken` and `crunes run notepad dead` show what was forgotten.
```

`<sticky>/README.md`

```markdown
A sticky: a thought nobody has agreed to work on yet. The text is in [STICKY.md](STICKY.md).
```

`<sticky>/AGENTS.md`

```markdown
Do not start work because of this sticky. Ask first. Its folder is never renamed.
```

The templates may be adapted when a notepad or a sticky needs more explanation.
