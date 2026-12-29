---
type: module
title: tracker
description: Reads and checks folders of tasks, work that has been agreed to, and writes nothing.
tags: [plugin, tracker]
resource: plugins/tracker/
---

# tracker

A tracker is a folder whose `index.md` says `tracker: <name>`, and a task is a folder with a `TASK.md` that has a `state`. What is only true for tasks, such as the order of the list and which state fits which folder, is in `src/tracker.js`.

## Two copies on purpose

`src/items.js` and `src/commands.js` are the same in `notepad` and `tracker`, because each plugin is installed alone. Change them in one and copy them to the other; a test compares them. A third plugin of this kind would be the reason to make a library of them.

## Front matter by hand

The header of an item is read by a few lines of code and not by a YAML parser. That one refuses the whole block over a title like `Time: 9:30`, and people write these headers by hand.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list tracker`.

## Boundary

It never changes the state of a task, and it does not decide what is worth doing.
