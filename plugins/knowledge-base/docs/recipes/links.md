---
type: recipe
title: Link and check
description: Link pages so that links last, and find broken ones, pages nobody links to and indexes that no longer fit.
tags: [broken, dead, orphan, audit, ci]
knowledge_base_template: mustache
---
# Link and check

## Write links that last

- In the same knowledge base, from its top: `[Orders](/specs/orders.md)`. It still works after the linking page has moved.
- To another one, by its name: `[Orders](knowledge-base:core/specs/orders.md)`. A path into another repository breaks where that repository is not there.
- To source code: name the file in `resource:` in the front matter.

{{#rune.knowledge-base.commands.page.commands.broken}}
## Find broken links

```bash
crunes run knowledge-base page broken --all
crunes run knowledge-base page broken core/specs
```

The first looks at everything, the second at one folder and all below it. A link to nothing is an error. A warning is a link that cannot be decided here, such as one to a knowledge base that is not in this project.

{{/rune.knowledge-base.commands.page.commands.broken}}
{{#rune.knowledge-base.commands.page.commands.dead}}
## Find what a reader would miss

```bash
crunes run knowledge-base page dead --all
```

A reader comes by way of indexes and links, so a page without either is not found. Add its line to the index of its folder, or remove it.

The same command names pages without a title or a description, and lines of an index that no longer say what the page says about itself. It prints the line as it should be.

{{/rune.knowledge-base.commands.page.commands.dead}}
## After a move

Search for the old path, change the links and the line in the index together with the move, then check again.
