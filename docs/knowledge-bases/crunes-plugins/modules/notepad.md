---
type: module
title: notepad
description: Reads and checks folders of stickies, thoughts nobody has agreed to work on yet, and writes nothing.
tags: [plugin, notepad]
resource: plugins/notepad/
---

# notepad

A notepad is a folder whose `index.md` says `notepad: <name>`, and a sticky is a folder with a `STICKY.md`. People and AIs write them as normal files. The plugin lists, reads, searches and checks them.

## Two copies on purpose

`src/items.js` and `src/commands.js` are the same in `notepad` and `tracker`, because each plugin is installed alone. Change them in one and copy them to the other; a test compares them. A third plugin of this kind would be the reason to make a library of them.

## Front matter by hand

The header of an item is read by a few lines of code and not by a YAML parser. That one refuses the whole block over a title like `Time: 9:30`, and people write these headers by hand.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list notepad`.

## Boundary

It never writes, moves or archives a sticky.
