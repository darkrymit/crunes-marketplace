---
type: module
title: tla
description: Global TLA+ / TLC model checker runner that downloads or locates tla2tools.jar and renders counterexample traces as Mermaid statecharts.
tags: [plugin, global, formal-methods]
resource: plugins/tla/
---

# tla

Runs `tlc` or `java -cp ... tlc2.TLC` on TLA+ specifications (caching `tla2tools.jar` under `~/.tla/` via GitHub releases when not already installed) and converts TLC counterexample state traces into Mermaid statecharts for readable review.
