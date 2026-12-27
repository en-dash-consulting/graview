---
"@graview/core": patch
---

A seat reads a record holding words it wrote itself through a storage port as in memory: a page serves the field as written, and a count holds the record, as the memory store's seat lens does, from who wrote each field as the port keeps it. An act through a port reads on from the record it is on alike whatever else its strings name, and judges `ifUnchangedSince` apart from what it reads. Security and reliability fixes.

Compatibility: a page or count through a port now serves a field the seat wrote itself where it was cleared or withheld before; a record written before 0.4.6 kept who wrote it is judged as before until it is written again. An act through a port holds links read ahead of its first run only for the record it is on, so an act that walks from another record it names may take one run more.
