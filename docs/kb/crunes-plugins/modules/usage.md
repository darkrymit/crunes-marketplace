---
type: module
title: usage
description: Global AI subscription usage checker querying Claude Code, Codex, and Antigravity CLI usage endpoints to show remaining quota and reset times.
tags: [plugin, global, usage]
resource: plugins/usage/
---

# usage

Locates installed `claude`, `codex`, and `agy` binaries across standard PATH and IDE extension directories, runs their read-only usage commands (`claude -p /usage --no-session-persistence`, `codex app-server`, `agy usage --json`), and summarizes remaining quota and reset windows.
