---
type: recipe
title: Begin a knowledge base
description: From an empty folder to a first page that the tool finds.
tags: [create, new, start, setup, roots]
knowledge_base_template: mustache
---
# Begin a knowledge base

`crunes run knowledge-base` looks in these folders of this project: {{#rune.knowledge-base.vars.roots}}`{{.}}` {{/rune.knowledge-base.vars.roots}}

With the tool one command does the first and the last step below, and writes a `README.md` and an `AGENTS.md` as well:

```bash
crunes run knowledge-base init shop "Shop" --description "What the shop is and how it works."
```

## 1. Make it known

A knowledge base is a folder whose `index.md` gives it a name. Every reference starts with that name.

`docs/knowledge-bases/shop/index.md`:

```md
---
okf_version: "0.2"
knowledge_base: shop
knowledge_base_version: "0.1"
---
# Shop

What the shop is and how it works.

* [Specifications](/specs/index.md) - What others rely on.
```

## 2. Write a page

One page answers one question. Its description is one sentence, because it is what a reader sees before deciding to open it.

`docs/knowledge-bases/shop/specs/orders.md`:

```md
---
type: spec
title: Orders
description: What an order holds and which states it goes through.
---
# Orders

An order is open, paid or cancelled.
```

`docs/knowledge-bases/shop/specs/index.md`:

```md
# Specifications

What others rely on.

* [Orders](/specs/orders.md) - What an order holds and which states it goes through.
```

With the tool, one command each does the same, and the second also writes the line into the index:

```bash
crunes run knowledge-base folder new shop/specs "Specifications" --description "What others rely on."
crunes run knowledge-base page new shop/specs "Orders" --description "What an order holds and which states it goes through." <<'END'
An order is open, paid or cancelled.
END
```

## 3. Look at it

```bash
crunes run knowledge-base list
crunes run knowledge-base page read shop/specs/orders
```

## 4. Bring the rules along

A project keeps its own copy of the [layout](/specs/layout.md), so that whoever changes a page has all the rules, also without crunes. `docs/knowledge-bases/shop/specs/knowledge-base.md` begins with

```md
---
type: spec
title: Knowledge base layout
description: How this knowledge base is laid out.
---
```

and below that comes the text of `crunes docs read knowledge-base/specs/layout`, without its comments. What the project does beyond it goes to the end, under `## Registered extensions`, and never into the copied text. So the copy can be taken again when the layout changes.

The layout also has a `README.md` and an `AGENTS.md` as templates, for people and AIs who do not know this format.

## Somewhere else than here

The folders are a setting of the project, and the permissions of the rune follow it:

```bash
crunes config set 'runes.crunes@knowledge-base:knowledge-base.vars.roots' '["docs/knowledge-bases", "engine/docs"]'
```

Which folder a page belongs in, and what the other fields mean, is in the [layout](/specs/layout.md) too.
