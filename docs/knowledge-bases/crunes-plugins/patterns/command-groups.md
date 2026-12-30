---
type: pattern
title: Command groups
description: A command names the thing it is about, unless the plugin is called like that thing.
tags: [cli, commands, subcommands, naming]
---

# Command groups

A plugin whose name is not the thing its commands are about has a group for each thing: `tracker task new`, `messenger message send`, `workspace worktree archive`. On top stand only the commands about what the plugin is called after, mostly `init` and `list`.

A plugin that is called like its thing needs no group: `session list`, `bucket new`, `secret read`.

## Why

`tracker new` does not say what it makes. As long as there is one thing one can guess it. With the second thing come names like `new-folder`, or the old command has to be renamed. A group for the first thing, from the start, leaves room for all that follow.

`crunes` does the same: `crunes plugin install`, `crunes config set`.

## No command over several groups

Reading, searching and checking belong to a group too. A search over everything would have to know every thing there is and explain what it found where. Whoever looks for something mostly knows what kind of thing it is, and otherwise makes two calls.

## Inside a group

The same word does the same everywhere: `list` shows many, `read` one in full, `new`, `add`, `archive` and `restore` change it, `broken` and `dead` check. The group alone shows its help.
