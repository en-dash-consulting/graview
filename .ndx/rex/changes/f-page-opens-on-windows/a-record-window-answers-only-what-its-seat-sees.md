---
id: "bc816d37-d2a8-4374-aa8f-d0c39b9b36ba"
type: "task"
title: "A record window answers only what its seat sees"
slug: "a-record-window-answers-only-what-its-seat-sees"
description: "Piece 2 of feature:f-page-opens-on-windows: core record windows. PortStore.openRecordWindow reads a record and the first neighbors of each relation's links each way whose far end the seat sees, each relation counted as the seat sees it, and matches the window on every change. windowAskOf opens and catches up record windows through the one door, held to the window limits and the new recordNeighbors limit."
acceptanceCriteria:
  - "A record window serves the record and the first neighbors of each relation's links in link rank, counting only links whose far end the seat sees (unit, memory and SQLite ports)"
  - "A record the seat may not see is answered exactly as one that does not exist, through the store and through the door (unit)"
  - "A record that leaves the seat's sight while its window is open leaves it with its neighbors, and comes back when it returns; a neighbor that leaves is taken out and counted out (unit)"
  - "A link to a record the seat may not see, coming or going, and a change to a record it may not see tell its window nothing (unit)"
  - "A field naming a record the seat stops seeing is served again without it (unit)"
  - "Record windows count against the socket's, the seat's and the app's window limits and the asks a second; neighbors are held to recordNeighbors, 24 by default, lower where the host says (unit)"
  - "A record window is caught up against what the page held, a held id the seat may not see answered as one that does not exist (unit)"
priority: "high"
tags:
  - "core"
  - "sight"
  - "hq:feature:f-page-opens-on-windows"
source: "Graview HQ feature:f-page-opens-on-windows"
---
