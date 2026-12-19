---
"@graview/core": patch
"@graview/primitives": patch
---

Three fixes from a host taking 0.3.8. `describePlace` and `placesTouched` pass over a view of the home that is `hidden`, as the page does: 0.3.8 named it as what draws the home. A file field that takes bytes of no said kind (`application/octet-stream`, MacBinary) says "BIN files", once, where it said "OCTET files and MACBINARY files". On a phone, an app's name too long for the bar's pill is cut short on one line, where it stood on two against the pill's edges; on a wider bar it still takes two lines before it is cut.

Compatibility: a host that took a hidden home view out of the views it hands `describePlace` need not. With one left in, the home answers the view before it, or `"blocks"` or `"derived"`, where 0.3.8 answered `view:<name>`. The declaration, ops, stored formats and the wire are unchanged.
