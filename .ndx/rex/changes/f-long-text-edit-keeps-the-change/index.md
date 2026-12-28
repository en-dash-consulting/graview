---
id: "39734357-a97c-43d7-a188-0fb6a7269d61"
type: "change"
title: "A long text edit keeps only the change"
slug: "f-long-text-edit-keeps-the-change"
intent: "An act that sets a long text field to a long text keeps the splice that makes the change, not the value before, the value after and its own argument whole, so a log of agents rewriting long summaries grows by what they changed."
acceptanceCriteria:
  - "An 18,000-character field edited in the middle by an ordinary act keeps one splice-text, its serialized op under twice the changed text and 600 bytes (unit)"
  - "The act's argument holding the text is kept as the field it wrote, and the store that made the op remembers the call it was given (unit)"
  - "Its undo restores the text exactly, and is as small (unit)"
  - "A short field, a first text, a cleared field and a text written over with another are kept whole as before (unit)"
  - "A log written before, whose ops wrote long text whole, folds, replays and undoes as it did (unit)"
  - "A later write of the field, read or not, blocks the undo of a long text rewrite; with typing loaded only text typed together stands aside (unit)"
  - "A person's decline of a long text rewrite is found in memory and through the port, and the app's own actor does not make it again (unit)"
  - "A record that follows a long text takes the rewrite, and its own rewrite goes back (unit)"
  - "Readers of op format 2 or less are sent the change whole; the file and sqlite adapters keep it, reopen it and undo it (unit)"
  - "Through the port the op is kept as in memory; another store receives it to the same text; a client's pending rewrite is made again from its call over what lands under it (unit)"
priority: "high"
tags:
  - "core"
  - "ops"
  - "hq:feature:f-long-text-edit-keeps-the-change"
source: "Graview HQ feature:f-long-text-edit-keeps-the-change"
---
