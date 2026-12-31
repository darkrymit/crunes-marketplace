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
      index.md                              open tasks: active, open, waiting, review
      <YYYY-MM-DD-HHMMSSmmm>-<words>/            one task
        TASK.md
        index.md                            one line for every other file here
        references/                         to read: a log, an article, a longer text
        assets/                             to look at or use: a picture, data, a sample
        comments/                           what was said about it, once somebody said something
          <YYYY-MM-DD-HHMMSSmmm>-<words>/        one comment
            COMMENT.md  index.md  references/  assets/
            thread/                         its answers, each a folder like that of a comment
        comments-archive/                   comments that are settled, with their threads
    tasks-archive/
      index.md                              closed tasks, the last one closed on top
      <YYYY-MM-DD-HHMMSSmmm>-<words>/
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

`tasks/index.md` has one line for each open task, in the order of work. What status a task has is said only in its `TASK.md`.

```markdown
# Tasks

* [Import from the new carrier](2026-12-27-091030125-new-carrier/TASK.md) - Parcels of the new carrier show up in the list.
* [Export keeps the last row](2026-12-28-191230125-export-last-row/TASK.md) - The yearly export has every booking.
* [Dark colours](2026-12-28-200530125-dark-colours/TASK.md) - The list can be read at night.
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
| `status` | required, one of the six below |
| `tags` | optional; look first which ones the tracker already uses. `pin` puts a task on top of the list, `bug` and `idea` say what kind of thing it is |

| Status | |
|---|---|
| `open` | agreed to, not begun |
| `active` | somebody is at it |
| `waiting` | something has to happen first |
| `review` | finished, and somebody who did not make it has to look |
| `done` | how things are now is what the description says |
| `dropped` | nobody will do it |

The last two lie in `tasks-archive/`, the others in `tasks/`.

The text is plain Markdown without a heading at the top, because the title is one. `##` sections are free. Whatever else matters, such as who asked for it, is said in the text. What came of it and what was tried is said in comments.

The folder is named once, after the time, to the millisecond, and a few words of the title. The time comes from the clock (`date`), because AIs guess it wrong. `task new` takes care of both. The name is the task's id: it stays when the title or the status changes, so that links to it keep working.

A task names only files in its own folder, web addresses, the code it is about, and other things by their reference. Every file has a line in the task's `index.md`. A folder needs only one line, `* [icons](assets/icons/) - The icons as they are today.`, and the files in it none.

## Reference

`#<tool>/<kind>/<name>/<item>` names a thing in a text. It is the command that reads the thing, written with slashes, and what follows the kind is the address that command takes:

| In a text | Read with |
|---|---|
| `#tracker/task/shop/<task>` | `crunes run tracker task read shop/<task>` |
| `#tracker/comment/shop/<task>/<comment>` | `crunes run tracker comment read shop/<task>/<comment>` |

A thing of any other tool that has such a command is named the same way. A reference is written in full. It never says whether the task is archived, so it stays right when that changes.

## Comment

```markdown
---
title: The list works
description: Late parcels are marked in red, please try it.
from: ada
---
@owner it is as you described it, see assets/list.png. Parcels from before 2020 load slowly, which is not part of this. Shall that be a task?
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on what it says |
| `from` | required, the name of who writes it, in small letters |

`@ada` in the title, the description or the text speaks to Ada. A comment has the same `index.md` as a task, for `COMMENT.md` and the files that came with it. The first comment adds the line `* [comments](comments/) - What was said about it, oldest first.` to the `index.md` of the task, and the others need none.

A comment is never changed. An answer is a comment too and lies in the `thread/` of the one it answers, whose `index.md` gets the line `* [thread](thread/) - The answers.` A thread has no threads.

A settled comment moves with its thread to `comments-archive/`, and its text stays as it is: a question that was answered, a result somebody has seen. With the first one the `index.md` of the task gets the line `* [comments-archive](comments-archive/) - What was said and is settled.` A closed task keeps its comments and takes no new ones.

The folder of a comment has only a few words of the title, because some programs on Windows stop at paths of 260 characters.

## Changing and closing

A task is changed by editing its files. When title or description change, so does its line in `tasks/index.md`.

A closed task moves to `tasks-archive/` with its line, on top of the index there, and its status becomes `done` or `dropped`: `crunes run tracker task archive <tracker>/<task>`.

## Templates

`crunes run tracker init <name>` and `crunes run tracker task new` write these files. They may be adapted when a tracker or a task needs more explanation.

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
crunes run tracker task new <tracker> "a few words" --description "one sentence on how things are when it is done" --tags look <<'END'
What one has to know to do it, with the words it was asked for in.
END
```

It prints the new folder. Files that matter go in with it, as often as needed: `--asset <file>` for pictures and data, `--reference <file>` for what is read. `--asset "icons/moon.svg=<file>: the new moon"` gives a file another name and says what it is. `crunes run tracker task add <tracker>/<task> --asset <file>` adds one later. Every file has a line in the task's `index.md`; a folder needs only one. A task names nothing outside its folder except web addresses, the code it is about, and other things by their reference.

A reference is the command that reads a thing, written with slashes: `#tracker/task/<tracker>/<task>` is what `crunes run tracker task read <tracker>/<task>` shows, and `#tracker/comment/<tracker>/<task>/<comment>` is a comment. Write it in full, or nobody can open it.

`TASK.md` says what was agreed. What happens on the way is said in a comment: a result with its picture, a question, something found beside the work.

```bash
crunes run tracker comment new <tracker>/<task> "a few words" --description "one sentence on what it says" --from <your-name> <<'END'
@owner what you want to say, and what one needs to understand it.
END
```

`@owner` speaks to the owner and `@ada` to Ada. Nobody is woken by it: `crunes run tracker comment list <tracker> --for <your-name>` shows what speaks to you. To answer, comment on the comment: `<tracker>/<task>/<comment>`. When it is settled, whoever asked puts it away with `crunes run tracker comment archive <tracker>/<task>/<comment>`, so that only what is open is left in the lists. A comment is no permission. It is never changed; whoever was wrong writes a new one. What was found beside the work becomes a task of its own only when the owner agrees.

Without crunes, copy the shape of another task: a folder `tasks/<YYYY-MM-DD-HHMMSSmmm>-<a few words>` with `TASK.md` and an `index.md` of its files, and its line in `tasks/index.md`. Take the time from the clock, to the millisecond: `date +%Y-%m-%d-%H%M%S%3N`.

The `status` of a task is one of these:
- `open`: agreed to, not begun.
- `active`: somebody is at it.
- `waiting`: something has to happen first.
- `review`: finished, and somebody else has to look at it. Say in a comment what there is to see, with `@` and the name. Whoever accepts it closes the task; whoever doesn't makes it `active` again and says why in a comment.
- `done` or `dropped`: closed, in the archive.

The order in `tasks/index.md` is the order of work. The tag `pin` puts a task on top of the list; keep it for the few that everybody should see first. `bug` and `idea` say what kind of thing it is. To change a task, edit its files, and its line there when title or description change. A folder is never renamed. `crunes run tracker task archive <tracker>/<task>` closes one as done, with `--dropped` as dropped.

`crunes run tracker task broken <tracker>` and `crunes run tracker task dead <tracker>` show what was forgotten.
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
