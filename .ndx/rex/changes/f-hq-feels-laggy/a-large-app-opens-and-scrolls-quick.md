---
id: "476ecd04-f4e4-4dc6-915e-97912227105d"
type: "task"
title: "A large app opens its pages and redraws a live change quickly"
slug: "a-large-app-opens-and-scrolls-quick"
description: "From HQ feature:f-hq-feels-laggy and feature:f-large-app-lists-and-views-quick: a large app (about 2,100 records, leases renewed every few minutes) was slowest opening a page and scrolling, most on a place drawn by a worker view of every feature and on a home view that reads eight kinds. Measured on a local copy of its shape with its two views' own source, desk and phone (CPU slowed four times): what each page costs to first draw, a move between them, scrolling them through their length, and a lease renewed by another seat while each is open. The slowest that is the framework's: every record's computed values worked out again, and every record copied and labeled again, each time a view is handed what it reads, a list sorts, or a row draws, whatever the change. A record's computed values are kept with what they read and worked out again only once that has moved; a record's plain copy and label are kept until the record is written. What is the host's to serve (every record up front, long text included) is measured and said for the host."
acceptanceCriteria:
  - "Asked again with nothing they read changed, a record's computed values are handed back without being worked out again (unit test)"
  - "A record they read, a link along what they read, the record itself, a change put back, or a kind swept moving has them worked out again, and the answer is what holds after it (unit test)"
  - "A computed value that reads the time of day is worked out fresh every time (unit test)"
  - "A kind swept by many records is swept once for each state of the graph, and a seat's reading is worked out again whenever the store moves (unit test)"
  - "A status board asks which acts reach which column once for its acts and columns, and again for others (unit test)"
  - "A lease renewed by another seat and a move between the two pages cost an open page less main-thread time, desk and phone (measured, numbers in the pull request)"
priority: "high"
tags:
  - "core"
  - "guest"
  - "hq:feature:f-hq-feels-laggy"
  - "hq:feature:f-large-app-lists-and-views-quick"
source: "Graview HQ feature:f-hq-feels-laggy"
---
