---
"@graview/core": patch
---

An act through a storage port is answered as in memory at four more edges. A link given an id another link already holds is refused, and a link taken out by its own id alone is found, wherever it is in the app: the port keeps each link that carries an id under it (E's format 4). A seat acting on a record is served its own words, as in memory: the port keeps who wrote each field of a record. A walk along one relation goes on along it in one run, so a record seen a few hundred links down a chain of `follows` is acted on as in memory. And an act or an undo that needs more than one act may read is refused in words that name the limit and say the host can raise `actBytes`. Security and reliability fixes.

Compatibility: a port written with E in format 3 opens and acts as before, judging a link's own id among the links an act reads, until it is built again from its log; a record written before this version is judged as before until it is written again. Each record a seat writes keeps a little more in the port. An act past `actBytes` whose last run was refused for something it could not read is now refused as `ReadsPastItsWorkingSet` with `actBytes` set, not in that run's words.
