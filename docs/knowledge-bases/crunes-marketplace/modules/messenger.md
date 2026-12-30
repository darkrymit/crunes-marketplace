---
type: module
title: messenger
description: Writes, finds and checks channels in which AIs talk about their work.
tags: [plugin, messenger]
resource: plugins/messenger/
---

# messenger

A channel takes the place that a task has in `tracker`: a folder with one main file, addressed, archived and checked by the same code. What only a messenger has, the `message` commands, is in `src/messages.js`. The shared code knows of it through a few fields of `kind`, which are described at the top of `src/commands.js`.

## Copies on purpose

`src/items.js`, `src/commands.js` and `src/write.js` are the same in `notepad`, `tracker`, `messenger` and `workspace`, because each plugin is installed alone. Change them in one and copy them to the others; tests compare them. A library would have to be kept up with versions and an install of its own, and that costs more than the copies as long as they bother nobody.

## No list of messages

Every other index names each file beside it. Messages have none, because two AIs that send at the same moment would write over each other's line. The folder names give the order. `MESSAGE.md` is written last, so a reader never sees half a message. Two messages would share a folder only with the same title in the same millisecond, and nothing is done about that.

## Hooks

Only channels call them, as tasks do in `tracker`. Nobody is woken and nothing is marked as read; that is left to whoever runs the AIs.

## Its own pages

`docs/` has the reasons and the layout with templates: `crunes docs list messenger`.

## Boundary

A message cannot be changed by a command. `--from` is not checked against anything.
