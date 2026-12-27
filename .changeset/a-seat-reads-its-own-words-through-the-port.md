---
"@graview/core": patch
---

A seat reads a record holding words it wrote itself through a storage port as in memory: a page serves the field as written and a count holds the record, as the memory store's seat lens does, from who wrote each field as the port keeps it. Writing a field again in the words the seat wrote there already changes nothing, in memory and through a port. Security and reliability fixes.

Compatibility: a page or count through a port now serves a field the seat wrote itself where it was cleared or withheld before; a record last written before 0.4.6, when the port began keeping who wrote each field, is judged as before until it is written again. An act through a port holds the links it reads ahead of its first run only for the record it is on, so an act that walks from another record it names, or an undo, may take more runs, and one near the most an act may run may be refused. An act through a port that lists a whole kind holds it whole only by records the seat sees, so it may be refused (`ReadsPastItsWorkingSet`) where it was allowed before; in memory it runs as before.
