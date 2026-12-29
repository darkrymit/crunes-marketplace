---
type: recipe
title: Link and check
description: Link pages so that links last, and find broken ones and pages nobody links to.
tags: [broken, dead, orphan, audit, ci]
knowledge_base_template: mustache
---
# Link and check

## Write links that last

- In the same knowledge base, from its top: `[Orders](/specs/orders.md)`. It still works after the linking page has moved.
- To another one, by its name: `[Orders](knowledge-base:core/specs/orders.md)`. A path into another repository breaks where that repository is not there.
- To source code: name the file in `resource:` in the front matter.

{{#rune.knowledge-base.commands.broken}}
## Find broken links

```bash
crunes run knowledge-base broken --all
crunes run knowledge-base broken -r core/specs/orders
```

The first looks at everything, the second follows the links from one page. ✗ is a link to nothing. ! is one that cannot be decided here, such as a link to a knowledge base that is not in this project.

{{/rune.knowledge-base.commands.broken}}
{{#rune.knowledge-base.commands.dead}}
## Find pages nobody links to

```bash
crunes run knowledge-base dead --all
```

A reader comes by way of indexes and links, so a page without either is not found. Add its line to the index of its folder, or remove it.

{{/rune.knowledge-base.commands.dead}}
## After a move

Search for the old path, change the links and the line in the index together with the move, then check again.
