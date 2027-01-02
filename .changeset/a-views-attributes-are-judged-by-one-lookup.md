---
"@graview/guest": patch
---

A worker view's attributes on the open kit are judged by one lookup each, not a walk of the element's table and the global one. Every attribute a view sets is looked up, and a refused one twice; each lookup lowered every name in both tables and compared them, so a batch that brings many names it may not use spent twice as long reaching the most a batch may visit. Now each table's names are lowered once, the first time it is read. The runtime a worker view runs in carries 155 bytes more.

Compatibility: no shape changes; what a view may draw, and what it is refused, are as they were.
