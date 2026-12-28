---
"@graview/core": patch
---

A host can tell from two declarations alone, without opening a port, whether a port written under the one opens under the other. `portShapeOf(app)` says the shape a port is kept under (each kind, which are the people, each kind's required fields and their choices, and the fields the field index keeps for a `where` sight or a `unique` field), and `comparePortShapes(written, now)`, given two declarations or the shapes they say, answers whether `openPortStore` opens the port as it is, whether building the field index again alone (`rebuildFieldIndex`) is enough, or whether it is built again from the log, and which of those parts changed. A test holds it to what `openPortStore` and `rebuildFieldIndex` do for each change, through the memory and SQLite ports.

Compatibility: `@graview/core/storage` gains `portShapeOf` and `comparePortShapes`, with the types `PortShapeCompared` and `PortShapeChange`. Nothing a port keeps or refuses changes.
