---
type: module
title: signal
description: Global named timers stored under ~/.signal/armed/ that run a command when they expire, cancellable by name or prefix from any folder.
tags: [plugin, global, timers]
resource: plugins/signal/
---

# signal

Arms named background timers via `src/sleeper.mjs` started as crunes background jobs (`shell.job.start`) and persists armed timer metadata as JSON files in `~/.signal/armed/`. Any folder can list or cancel armed timers by exact name or prefix.
