---
type: spec
title: Tracker layout
description: The folders, files, status words and templates of a tracker and its tasks, in plain Markdown that needs no tool.
tags: [tracker, tasks, states, folders, templates, files]
---
# Tracker layout

A tracker is a folder of tasks, and a task is work somebody has agreed to do. Both are plain Markdown and can be written without a tool.

## Tree

```text
trackers/                                   the place, anywhere in the project
  index.md  README.md  AGENTS.md
  <tracker>/                                usually one, named like the project
    index.md  README.md  AGENTS.md
    tasks/
      index.md                              open tasks: active, open, waiting
      <YYYY-MM-DD-HHMM>-<words>/            one task
        TASK.md
        index.md                            one line for every other file here
        references/                         to read: a log, an article, a longer text
        assets/                             to look at or use: a picture, data, a sample
    tasks-archive/
      index.md                              closed tasks, the last one closed on top
      <YYYY-MM-DD-HHMM>-<words>/
```

## Tracker

The front matter of its `index.md` makes a folder a tracker and gives it a name.

```markdown
---
tracker: shop
---
# shop

Work on shop that has been agreed to.

* [Tasks](tasks/index.md) - What is open, in the order it will be done.
* [Archive](tasks-archive/index.md) - What was done or dropped, and why.
```

`tasks/index.md` has one line for each open task, under the heading of its status. The order under Open is the order of work.

```markdown
# Tasks

## Active
* [Import from the new carrier](2026-12-27-0910-new-carrier/TASK.md) - Parcels of the new carrier show up in the list.

## Open
* [Export keeps the last row](2026-12-28-1912-export-last-row/TASK.md) - The yearly export has every booking.

## Waiting
* [Dark colours](2026-12-28-2005-dark-colours/TASK.md) - The list can be read at night.
```

## Task

```markdown
---
title: Dark colours
description: The list can be read at night.
status: waiting
tags: [look]
---
Should it follow the system setting, or have a switch?

"it blinds me in the evening." Only the list, the settings page is hardly opened.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on how things are when it is done |
| `status` | required, one of the five below |
| `tags` | optional; look first which ones the tracker already uses |

| Status | |
|---|---|
| `open` | agreed to, not begun |
| `active` | somebody is at it |
| `waiting` | something has to happen first; the text begins with what, or with the question the owner has to answer |
| `done` | how things are now is what the description says |
| `dropped` | nobody will do it |

The last two lie in `tasks-archive/`, the others in `tasks/`.

The text is plain Markdown without a heading at the top, because the title is one. `##` sections are free. Whatever else matters, such as who asked for it, what came of it or what was tried, is said in the text.

The folder is named once, after the time and a few words of the title. The time comes from the clock (`date`), because AIs guess it wrong. `new` takes care of both. The name is the task's id: it stays when the title or the status changes, so that links to it keep working.

A task names only files in its own folder, web addresses, and the code it is about. Every file has a line in the task's `index.md`. A folder needs only one line, `* [icons](assets/icons/) - The icons as they are today.`, and the files in it none.

## Changing and closing

A task is changed by editing its files. When title, description or status change, so does its line in `tasks/index.md`, which stands under the heading of the status.

A closed task moves to `tasks-archive/` with its line, on top of the index there, and its status becomes `done` or `dropped`: `crunes run tracker archive <task>`. What came of it is added to its text.

## Templates

`crunes run tracker init <name>` and `crunes run tracker new` write these files. They may be adapted when a tracker or a task needs more explanation.

`trackers/README.md`

~~~markdown
# Trackers
Each folder here is a tracker: work that has been agreed to, and where it stands. Start with its `tasks/index.md`.
~~~

`trackers/AGENTS.md`

~~~markdown
# AGENTS.md
- A task is no permission. Before changing anything, offer the work and wait for the yes.
- To write or change a task, follow the `AGENTS.md` of its tracker.
- A new tracker: `crunes run tracker init <name>`. Without crunes it is a folder whose `index.md` begins with `tracker: <name>` as front matter, and a line in [index.md](index.md).
~~~

`trackers/index.md`

~~~markdown
# Trackers

Each folder here is a tracker with work that has been agreed to.
~~~

`<tracker>/README.md`

~~~markdown
# Tracker: <tracker>
Work on <tracker> that has been agreed to. Open tasks are in [tasks/](tasks/index.md), closed ones in [tasks-archive/](tasks-archive/index.md).
~~~

`<tracker>/AGENTS.md`

~~~markdown
# AGENTS.md
A task is work the owner has agreed to do. What you only noticed is no task: tell the owner. A task is no permission: offer the work and wait for the yes.

To write one, with crunes:

```bash
crunes run tracker new "a few words" --description "one sentence on how things are when it is done" --tags look <<'END'
What one has to know to do it, with the words it was asked for in.
END
```

It prints the new folder. Files that matter go in with it, as often as needed: `--asset <file>` for pictures and data, `--reference <file>` for what is read. `--asset "icons/moon.svg=<file>: the new moon"` gives a file another name and says what it is. `crunes run tracker add <tracker>/<task> --asset <file>` adds one later. Every file has a line in the task's `index.md`; a folder needs only one. A task names nothing outside its folder except web addresses and the code it is about.

Without crunes, copy the shape of another task: a folder `tasks/<YYYY-MM-DD-HHMM>-<a few words>` with `TASK.md` and an `index.md` of its files, and its line in `tasks/index.md`. Take the time from `date`.

The `status` of a task is one of these, and its line in `tasks/index.md` stands under the same word:
- `open`: agreed to, not begun. The order there is the order of work.
- `active`: somebody is at it.
- `waiting`: something has to happen first. The text begins with what, or with the question the owner has to answer.
- `done` or `dropped`: closed, in the archive.

To change a task, edit its files, and its line when title, description or status change. A folder is never renamed. `crunes run tracker archive <task>` closes one as done, with `--dropped` as dropped. What came of it can be given on standard input.

`crunes run tracker broken <tracker>` and `crunes run tracker dead <tracker>` show what was forgotten.
~~~

`<tracker>/index.md`

~~~markdown
---
tracker: <tracker>
---
# <tracker>

Work on <tracker> that has been agreed to.

* [Tasks](tasks/index.md) - What is open, in the order it will be done.
* [Archive](tasks-archive/index.md) - What was done or dropped, and why.
~~~

`<tracker>/tasks/index.md`

~~~markdown
# Tasks

## Active

## Open

## Waiting
~~~

`<tracker>/tasks-archive/index.md`

~~~markdown
# Archive
~~~

`<task>/index.md`

~~~markdown
# Files

* [TASK.md](TASK.md) - What it is and where it stands.
~~~
