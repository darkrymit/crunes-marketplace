---
type: recipe
title: Read a knowledge base
description: Find the one page that answers a question, without reading the rest.
tags: [find, search, navigate, context]
---
# Read a knowledge base

## From the top

```bash
crunes run knowledge-base list
crunes run knowledge-base folder read core core/specs
crunes run knowledge-base page read core/specs/orders
```

`list` shows the knowledge bases and their folders. `folder read` gives the index of a folder, one line for each page. Go down one index at a time and open only what fits the question; several references go into one call.

## What comes with a page

After the pages you named come those they link to, one step away and in brief: title, description and headings. To get one of them whole, name it too.

The first line says how far to trust it: `unverified`, `machine-confirmed` or `human-reviewed`, and `deprecated` when something replaced it. `resource` names the source file it is about. When page and code disagree, the code is right and the page needs an update.

## From a search

Plain search tools work, because these are plain files. A path from them, with a line number behind it or not, is a reference too: `crunes run knowledge-base page read docs/knowledge-bases/core/specs/orders.md:12`.

## Only one knowledge base

`crunes run -s core knowledge-base list` prints one of them. `-s` stands before `knowledge-base`, because it belongs to crunes.
