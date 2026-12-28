---
type: module
title: workspace
description: Global git worktree manager under toolkit/workspaces/ with an optional project setupRune hook (default workspace-setup).
tags: [plugin, global, git, worktrees]
resource: plugins/workspace/
---

# workspace

Creates, lists, and retires task-isolated git worktrees under `toolkit/workspaces/` using scoped `git worktree` and `git status` grants. When a project defines `vars.setupRune` (default `workspace-setup`), invokes that rune automatically after creating a worktree.
