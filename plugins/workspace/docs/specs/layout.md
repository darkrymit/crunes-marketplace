---
type: spec
title: Workspace layout
description: The folders, files and templates of a workspace, its worktrees and its sessions.
tags: [workspace, worktrees, sessions, folders, templates, files]
---
# Workspace layout

A workspace is a folder with the git worktrees and the sessions of one project. Its own files are plain Markdown and can be written without a tool.

## Tree

```text
workspaces/                                 the place, anywhere in the project
  index.md  README.md  AGENTS.md
  <workspace>/                              usually one, named like the project
    index.md  README.md  AGENTS.md
    worktrees/
      index.md                              one line for each worktree: its name and what it is for
      <worktree>/                           the code, and no file of the workspace
    worktrees-archive/                      those put aside, still working worktrees
      index.md
    sessions/
      index.md                              one line for each session, the newest first
      <YYYY-MM-DD-HHMMSSmmm>-<words>/       one session
        SESSION.md
        index.md                            one line for every file in the two folders below
        assets/  references/                to look at or use / to read
        <anything>/                         free
    sessions-archive/                       closed ones
      index.md
```

## Workspace

The front matter of its `index.md` makes a folder a workspace and gives it a name.

## Worktree

```markdown
# Worktrees

* [fix-timers](fix-timers/) - Timers stop too early.
```

The line is all a workspace writes about a worktree. The repository, the branch and what is unsaved are asked from git each time, so they are never out of date.

The name has letters, numbers, `.`, `_` and `-`. It carries no time, because the code below it makes long paths already. No two worktrees of a workspace share a name, archived ones included. A worktree may belong to the repository the workspace lies in or to another one inside the project.

`worktrees/` and `worktrees-archive/` each have a `.gitignore` with `/*/`, or git would show every worktree as something new. A worktree is moved with `git worktree move` and deleted with `git worktree remove`, never by hand: git remembers where it lies.

## Session

```markdown
---
title: Slow refresh
description: The list takes minutes to come up.
status: active
tags: [speed]
---
Nine minutes on Monday, see references/log.txt. It should be seconds again.
```

| Field | |
|---|---|
| `title` | required |
| `description` | required, one sentence on what it is about |
| `status` | required, one of the five below |
| `tags` | optional; look first which ones the workspace already uses. `pin` puts a session on top of the list |

| Status | |
|---|---|
| `open` | nobody is at it right now |
| `active` | somebody is at it |
| `waiting` | something has to happen first |
| `done` | it came out as it should |
| `dropped` | nobody will go on with it |

The last two lie in `sessions-archive/`, the others in `sessions/`.

The text below is required. It says what is to come out of the session and what one has to know to go on with it. Other things are named by their reference: `#<tool>/<kind>/<name>/<item>`, the command that reads a thing written with slashes, such as `#workspace/session/shop/<session>`. The folder is called after the time, to the millisecond, and the first words of the title. Its name stays when the title or the status changes.

Files in `assets/` and `references/` have a line in the session's `index.md`. A folder needs only one line, and the files in it none. Any other file or folder in a session is free: nobody lists or checks it.

## Templates

`crunes run workspace init <name>` and `session new` write these files. They may be adapted when a workspace needs more explanation.

`workspaces/README.md`

~~~markdown
# Workspaces
Each folder here is a workspace: where work on a project happens, in git worktrees and in sessions.
~~~

`workspaces/AGENTS.md`

~~~markdown
# AGENTS.md
- To make a worktree or a session, follow the `AGENTS.md` of its workspace.
- A new workspace: `crunes run workspace init <name>`. Without crunes it is a folder whose `index.md` begins with `workspace: <name>` as front matter, and a line in [index.md](index.md).
~~~

`workspaces/index.md`

~~~markdown
# Workspaces

Each folder here is a workspace, where work on a project happens.
~~~

`<workspace>/README.md`

~~~markdown
# Workspace: <workspace>
Where work on <workspace> happens. [worktrees/](worktrees/index.md) holds copies of the code, each on a branch of its own. [sessions/](sessions/index.md) holds what belongs to a piece of work and not into the code. What had its time is in the archives beside them.
~~~

`<workspace>/AGENTS.md`

~~~markdown
# AGENTS.md
A worktree is a second copy of the code on its own branch, so that two pieces of work do not get into each other's way. Change code there and not here.

```bash
crunes run workspace worktree new <workspace> fix-timers --description "one sentence on what it is for"
crunes run workspace worktree list <workspace>
```

- The name is also that of the branch, unless `--branch` says another. A branch that is there already is continued.
- `--repo <folder>` takes a repository inside this project instead of the project itself.
- `crunes run workspace worktree archive <workspace>/<worktree>` puts one aside with everything unsaved in it. `remove` deletes it and stops when something in it is saved nowhere else.
- Put no notes into a worktree. They would become part of the code.

A session is the folder of one piece of work: what it is about, and every note and file that comes up on the way.

```bash
crunes run workspace session new <workspace> "a few words" --description "one sentence on what it is about" <<'END'
What is to come out of it, and what one has to know to go on with it.
END
```

It prints the new folder. Files come along with `--asset <file>` for pictures and data and `--reference <file>` for what is read, as often as needed; `crunes run workspace session add <workspace>/<session> --asset <file>` adds one later. These have a line in the session's `index.md`. Any other folder in a session is free.

A reference is the command that reads a thing, written with slashes: `#workspace/session/<workspace>/<session>` is what `crunes run workspace session read <workspace>/<session>` shows. Things of other tools are named the same way. Say in the session which piece of work it belongs to, with its reference in full. The tag `pin` puts a session on top of the list; keep it for the few that everybody should see first.

To change a session, edit its files, and its line in `sessions/index.md` when title or description change. A folder is never renamed. `crunes run workspace session archive <workspace>/<session>` closes one as done, with `--dropped` as dropped.

Without crunes, copy the shape of another session: a folder `sessions/<YYYY-MM-DD-HHMMSSmmm>-<a few words>` with `SESSION.md` and an `index.md` of its files, and its line on top of `sessions/index.md`. Take the time from the clock, to the millisecond: `date +%Y-%m-%d-%H%M%S%3N`.

`crunes run workspace worktree dead <workspace>` and `crunes run workspace session dead <workspace>` show what was forgotten, and `broken` instead of `dead` what is missing.
~~~

`<workspace>/index.md`

~~~markdown
---
workspace: <workspace>
---
# <workspace>

Where work on <workspace> happens.

* [Worktrees](worktrees/index.md) - Copies of the code, each on its own branch.
* [Archived worktrees](worktrees-archive/index.md) - Those put aside, with everything in them.
* [Sessions](sessions/index.md) - Pieces of work, the newest first.
* [Archived sessions](sessions-archive/index.md) - Those that are closed.
~~~

`<workspace>/worktrees/index.md`

~~~markdown
# Worktrees
~~~

`<workspace>/worktrees-archive/index.md`

~~~markdown
# Archive
~~~

`<workspace>/sessions/index.md`

~~~markdown
# Sessions
~~~

`<workspace>/sessions-archive/index.md`

~~~markdown
# Archive
~~~

`<session>/index.md`

~~~markdown
# Files

* [SESSION.md](SESSION.md) - What it is about and where it stands.
~~~
