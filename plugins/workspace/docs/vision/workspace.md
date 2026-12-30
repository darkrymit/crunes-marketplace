---
type: vision
title: Workspace
description: Why code and notes have separate places, why things are put aside before they are deleted, and what a workspace leaves to others.
tags: [workspace, worktrees, sessions, purpose]
---
# Workspace

Two pieces of work go on in one project. Both change the same files, so one of them breaks the other's tests. And on the way notes come up: a log, a picture, what was tried and did not work. They end up in the code, or nowhere.

A workspace gives both a place. A worktree is a second copy of the code on a branch of its own. A session is a folder for one piece of work, with everything that belongs to it and not into the code.

## One for each project

A project has one workspace, also when it is made of several repositories. All its worktrees stand in one list, and it says which repository each belongs to.

## Apart, on purpose

A worktree holds code and nothing else, because git would take a note in it for a part of the project. A session does not need a worktree: some work changes no code at all.

## Put aside before deleted

A worktree that nobody needs now goes to the archive with everything unsaved in it, and comes back the same. Deleting is a second step, and it stops when something in the worktree is saved nowhere else.

## What it leaves to others

A session has a title, a sentence, a status and a text. Whatever else lies in it is free, so a team can bring its own way of working. Setting up a new worktree, such as installing what it needs, is done by a hook, because every project does it differently.

## How you would notice

In one session: a second piece of work starts, and the first one's open changes stay as they are.

Over time: the list shows what is still open and what for, and nobody has to guess whether an old copy can go.
