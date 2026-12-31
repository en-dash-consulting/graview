---
"@graview/core": patch
---

A small change through a storage port keeps two fewer rows of its history. Where a port's history is whole, and where the order its fingerprint reads is, are now read from the trail each change already keeps, so a change no longer moves a mark of either, and a store does not read them again for a change that follows its own. A relabel through the SQLite port costs about 1.08 times what it did before the port kept history, down from about 1.2. Each seat's history pages, where the history begins and the fingerprint are what they were, right after a trim too, and the port conformance suite gains three claims that hold a host's port to it.

Compatibility: behavior unchanged; faster. A port 0.4.15 wrote opens and reads as it did, and nothing is migrated. Going back to 0.4.15 still opens the port and serves every change, but 0.4.15 reads the history as beginning where it went back: it pages further back only as far as its walk from the head reaches, and builds the fingerprint's order again before it takes a fingerprint.
