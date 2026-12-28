---
type: module
title: worker
description: Global registry and runner for named local-model CLI worker profiles stored in ~/.worker/workers/<name>/worker.mjs.
tags: [plugin, global, workers]
resource: plugins/worker/
---

# worker

Manages named helper worker profiles under `~/.worker/workers/` (one folder per worker with `worker.mjs`) and executes them through `src/runner.mjs` so repetitive local-model tasks run under one uniform interface.
