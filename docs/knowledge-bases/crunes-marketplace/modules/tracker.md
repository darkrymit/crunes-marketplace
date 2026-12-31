---
type: module
title: tracker
description: Writes, finds and checks folders of tasks, work that has been agreed to.
tags: [plugin, tracker]
resource: plugins/tracker/
---

# tracker

A tracker is a folder whose `index.md` says `tracker: <name>`, and a task is a folder with a `TASK.md`. What is only true for tasks, the groups they are listed in, is in `src/tracker.js`. The status `review` is only for tasks too: the shared code takes it from `states`. The comments on a task are in `src/comments.js`; the shared code knows of them through `inner` and `more`, as it does of the messages of a channel.

## Copies on purpose

`src/items.js`, `src/commands.js` and `src/write.js` are the same in `notepad`, `tracker`, `messenger` and `workspace`, because each plugin is installed alone. Change them in one and copy them to the others; tests compare them. A library would have to be kept up with versions and an install of its own, and that costs more than the copies as long as they bother nobody.

## Front matter by hand

The header of an item is read by a few lines of code and not by a YAML parser. That one refuses the whole block over a title like `Time: 9:30`, and people write these headers by hand.

## Comments beside messages

`src/comments.js` is written after `src/messages.js` in `messenger` and shares no code with it. The folder of a comment has only a few words of its title: with as many as a task has, an answer in a thread would get a path longer than the 260 characters some programs on Windows stop at. Settled comments move to `comments-archive/`, so a list shows what is open and nothing has to be marked in a text that is never changed. `task broken`, `task dead` and `task search` look into the comments too, so that nobody has to know of a second command.

## Hooks

`vars.hooks` is a plain list, because a permission can follow a var only when that is text or a list of text. So there are no filters in the settings as in Claude Code: every hook gets every event and decides itself. They run one after another, because they may write files, and any failure of a `before_` hook stops the command, because a rune that throws ends with 1. Comments and answers call them too, archiving one does not.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list tracker`.

## Boundary

There is no command that edits, and a file changed by hand tells no hook. `dead` finds what no longer fits.
