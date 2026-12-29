---
id: "8895accf-23c9-4850-bbaf-2aa9639d4749"
type: "change"
title: "Security and reliability fixes in the storage port"
slug: "port-far-ends-kept-for-every-link"
intent: "Security and reliability fixes: a port keeps what a seat's sight reads from alike whatever order its records and links were written in, and a port written before is brought up to date in steps."
acceptanceCriteria:
  - "A port keeps every index a seat's sight reads alike, byte for byte, whatever order its records and links were written in, on the memory and SQLite ports (unit)"
  - "Random orders of a seeded app serve each seat as the memory store does (unit)"
  - "rebuildFarEnds brings a port written with E in format 4 to format 5 in steps, each seat served as the memory store serves it before, between and after; it refuses E in format 3 and a step whose head moved (unit)"
  - "A writer in another process that read before one step, or every step, of rebuildFarEnds and commits after leaves a port that ends as one built in order, each seat served as the memory store serves it (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "sight"
source: "Found while building #1176"
---
