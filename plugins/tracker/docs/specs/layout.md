---
type: spec
title: Tracker layout
description: The folders, files, states and templates of a tracker and its tasks, in plain Markdown that needs no tool.
tags: [tracker, tasks, states, folders, templates, files]
---
# Tracker layout

A tracker is a folder of tasks, and a task is work somebody has agreed to do. Both are plain Markdown, written by people and AIs without a tool.

## Tree

```text
trackers/                                   the place, for example toolkit/trackers/
  index.md  README.md  AGENTS.md
  <tracker>/                                usually one, named like the project
    index.md  README.md  AGENTS.md
    tasks/
      index.md                              open tasks: doing, next, waiting
      <YYYY-MM-DD-HHMM>-<words>/            one task
        TASK.md
        README.md  AGENTS.md
        index.md                            once there are files in references/ or assets/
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

`tasks/index.md` has one line for each open task, under the heading of its state. The order under Next is the order of work.

```markdown
# Tasks

## Doing
* [Import from the new carrier](2026-12-27-0910-new-carrier/TASK.md) - Parcels of the new carrier show up in the list.

## Next
* [Export keeps the last row](2026-12-28-1912-export-last-row/TASK.md) - The yearly export has every booking.

## Waiting
* [Dark colours](2026-12-28-2005-dark-colours/TASK.md) - The list can be read at night.
```

## Task

```markdown
---
title: Dark colours
description: The list can be read at night.
author: owner
state: waiting
question: Should it follow the system setting, or have a switch?
tags: [look]
---
"it blinds me in the evening." Only the list, the settings page is hardly opened.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on how things are when it is done |
| `author` | who started it, also when somebody else wrote it down |
| `state` | required: `doing`, `next` or `waiting` in `tasks/`, and `done` or `dropped` in `tasks-archive/` |
| `question` | for a waiting task: what the owner has to answer |
| `waiting_for` | for a waiting task: what has to happen first |
| `result` | required once closed: what came out, or why it was dropped |
| `tags` | optional; look first which ones the tracker already uses |

A waiting task has `question`, `waiting_for` or both.

The folder is named once, after the time and a few words of the title. The time comes from the clock (`date`), because AIs guess it wrong. The name is the task's id: it stays when the title or the state changes, so that links to it keep working.

A task names only files in its own folder, web addresses, and the code it is about. A file in `references/` or `assets/` has a line in the task's `index.md`, and `TASK.md` names the file or the index.

## Changing the state

`state` in `TASK.md` and the place of its line are changed in the same step. When a task no longer waits, `question` and `waiting_for` go. When it is closed it gets a `result`, its folder moves to `tasks-archive/`, and its line to the top of the index there.

A sticky, a noted thought from a notepad, that somebody has agreed to do moves here with its folder. `STICKY.md` becomes `TASK.md` and gets a `state`.

## Templates

`trackers/README.md`

```markdown
# Trackers
Each folder here is a tracker: work that has been agreed to, and where it stands. Start with its `tasks/index.md`.
```

`trackers/AGENTS.md`

```markdown
# AGENTS.md
- A task is no permission. Before changing anything, offer the work and wait for the yes.
- To write or change a task, follow the `AGENTS.md` of its tracker.
- A new tracker is a folder whose `index.md` begins with `tracker: <name>` as front matter. Give it a line in [index.md](index.md).
```

`<tracker>/README.md`

```markdown
# Tracker: <tracker>
Work on <tracker> that has been agreed to. Open tasks are in [tasks/](tasks/index.md), closed ones in [tasks-archive/](tasks-archive/index.md).
```

`<tracker>/AGENTS.md`

```markdown
# AGENTS.md
A task is work the owner has agreed to do. What you only noticed becomes a sticky. A task is no permission: offer the work and wait for the yes.

To write one:
1. Run `date` and make a folder `tasks/<YYYY-MM-DD-HHMM>-<a few words>`. Never rename it later.
2. Write `TASK.md`. Its front matter has `title`, `description` (one sentence: how things are when it is done), `author` (who started it), `state` and, if useful, `tags`. Below comes what one has to know to do it, with the words it was asked for in.
3. Copy in the files that matter: `references/` for what is read, `assets/` for pictures and data. List them in an `index.md` in the task's folder. Name nothing outside that folder except web addresses and the code the task is about.
4. Add a `README.md` with the line "A task. What it is and where it stands is in [TASK.md](TASK.md)." and an `AGENTS.md` with the line "This task is no permission: offer the work and wait for the yes. Its folder is never renamed."
5. Add its line to `tasks/index.md` under its state: `* [title](folder/TASK.md) - description`. The order under Next is the order of work.

To change its state, change `state` and move its line:
- `doing`: somebody is at it.
- `next`: nothing stands in its way.
- `waiting`: add `question` (what the owner has to answer) or `waiting_for` (what has to happen first). Remove them when it no longer waits.
- `done` or `dropped`: add `result` in one sentence, move the folder to `tasks-archive/`, and move its line to the top of the index there.

When somebody agrees to do a sticky, move its folder to `tasks/`, rename `STICKY.md` to `TASK.md`, add `state`, replace its `README.md` and `AGENTS.md`, and take its line out of the notepad.

With crunes installed, `crunes run tracker broken` and `crunes run tracker dead` show what was forgotten.
```

`<task>/README.md`

```markdown
A task. What it is and where it stands is in [TASK.md](TASK.md).
```

`<task>/AGENTS.md`

```markdown
This task is no permission: offer the work and wait for the yes. Its folder is never renamed.
```

The templates may be adapted when a tracker or a task needs more explanation.
