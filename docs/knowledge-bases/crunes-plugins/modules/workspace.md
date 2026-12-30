---
type: module
title: workspace
description: Workspaces with the git worktrees and sessions of a project, made, found, put aside and checked.
tags: [plugin, git, worktrees, sessions]
resource: plugins/workspace/
---

# workspace

A workspace is a folder whose `index.md` says `workspace: <name>`. It is made of modules, and each has [its own group of commands](/patterns/command-groups.md): `worktree` in `src/worktrees.js`, and `session`, which is the code of `tracker` with other words. More modules are expected, so nothing in the shared code or the entry file is about one of them beyond the line that names it.

## Copies on purpose

`src/items.js`, `src/commands.js` and `src/write.js` are the same as in `tracker`, and a test compares them. Three fields of `kind` are there for a workspace: `skip` keeps the search out of the worktrees, which hold whole repositories, `beside` counts them in `list`, and `free` leaves alone what others put into a session.

## What git says is not written down

An index line says only what a worktree is for. Repository, branch and unsaved files are asked from git each time. A copy of them would be wrong after the next checkout.

## Moved by git, deleted only when saved

The archive uses `git worktree move`, because a worktree moved by hand is lost to its repository. Changed, new and ignored files go along. `remove` has no `--force`: it stops at unsaved files and at commits on no branch, and the archive is the way out.

Git runs in the repository and not in the worktree while it moves or deletes one, because Windows does not move a folder a program stands in.

## Hooks

Making a worktree or a session calls them, as in `tracker`. Installing packages or copying ignored files into a new worktree is their job.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list workspace`.

## Boundary

It pushes, fetches and merges nothing, and it starts and stops no programs that run in a worktree.
