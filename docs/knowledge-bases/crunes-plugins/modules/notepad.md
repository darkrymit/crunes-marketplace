---
type: module
title: notepad
description: Writes, finds and checks folders of stickies, thoughts nobody has agreed to work on yet.
tags: [plugin, notepad]
resource: plugins/notepad/
---

# notepad

A notepad is a folder whose `index.md` says `notepad: <name>`, and a sticky is a folder with a `STICKY.md`. One command makes a sticky with everything around its text. Changing one is left to whoever edits the file.

## Copies on purpose

`src/items.js`, `src/commands.js` and `src/write.js` are the same in `notepad`, `tracker`, `messenger` and `workspace`, because each plugin is installed alone. Change them in one and copy them to the others; tests compare them. A library would have to be kept up with versions and an install of its own, and that costs more than the copies as long as they bother nobody.

## Front matter by hand

The header of an item is read by a few lines of code and not by a YAML parser. That one refuses the whole block over a title like `Time: 9:30`, and people write these headers by hand.

## Hooks

`vars.hooks` is a plain list, because a permission can follow a var only when that is text or a list of text. So there are no filters in the settings as in Claude Code: every hook gets every event and decides itself. They run one after another, because they may write files, and any failure of a `before_` hook stops the command, because a rune that throws ends with 1.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list notepad`.

## Boundary

There is no command that edits, and a file changed by hand tells no hook. `dead` finds what no longer fits.
