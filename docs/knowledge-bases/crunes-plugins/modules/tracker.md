---
type: module
title: tracker
description: Writes, finds and checks folders of tasks, work that has been agreed to.
tags: [plugin, tracker]
resource: plugins/tracker/
---

# tracker

A tracker is a folder whose `index.md` says `tracker: <name>`, and a task is a folder with a `TASK.md`. What is only true for tasks, the order of the list and what is shown of a waiting one, is in `src/tracker.js`.

## Two copies on purpose

`src/items.js`, `src/commands.js` and `src/write.js` are the same in `notepad` and `tracker`, because each plugin is installed alone. Change them in one and copy them to the other; a test compares them. A third plugin of this kind would be the reason to make a library of them.

## Front matter by hand

The header of an item is read by a few lines of code and not by a YAML parser. That one refuses the whole block over a title like `Time: 9:30`, and people write these headers by hand.

## Hooks

`vars.hooks` is a plain list, because a permission can follow a var only when that is text or a list of text. So there are no filters in the settings as in Claude Code: every hook gets every event and decides itself. They run one after another, because they may write files, and any failure of a `before_` hook stops the command, because a rune that throws ends with 1.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list tracker`.

## Boundary

There is no command that edits, and a file changed by hand tells no hook. `dead` finds what no longer fits.
