---
id: "d91b54d7-a413-4b9b-a92b-e0301855d4fc"
type: "change"
title: "The catalog, find everywhere and route: every app a person keeps, read as one, each asked as their seat there"
slug: "f-universe-catalog-and-find"
intent: "FR-244, PR 3 of the Graverse first pass. @graview/hub/runtime holds the universe: an app's seat-free shape (a superset of Cloud's route summary) trimmed to a seat before it is said, the in-app end that answers one question as one seat inside its own budget, and the fan-out (describe_universe, find_everywhere, route) over a UniverseHost that supplies only reach, seats, kept shapes, transport, per-seat limits and an optional tie-break. Cloud's route moves in with its plain matching unchanged. Every Find box takes =, >, <, >= and <=. Amended by Cloud's answer (brief b-cloud-2026-11-30-universehost-answer): the seat carries the host's own context, the host's address is the only one routed by, shapes are trimmed per seat, limits come with admission, the tie-break gets the seat and each candidate's address, and every question carries its budget."
acceptanceCriteria:
  - "hub/runtime reaches no node builtin, and the in-app end reaches none of the fan-out (test)"
  - "an app shape is a RouteSummary, and route's plain matching ranks Cloud's fixtures as route.ts did (test: Cloud's route tests, ported)"
  - "the kept shape holds no word of any record (test: canary text)"
  - "find everywhere names every field that matched and the words around it (test)"
  - "a record or field a sight keeps from the seat is in no hit, count, repeat, most-linked row, point or sketch, for every question (test: two worlds)"
  - "apps are asked a few at a time, a slow app is named slow, and the cursor asks it again before the rest (test)"
  - "a refused app is named with its sentence and never silently dropped (test)"
  - "an app outside reach is never named or counted (test)"
  - "a query naming a kind no app keeps asks no app (test)"
  - "status=open and price>10 narrow the hits in one app and across apps (test)"
  - "overlap ignores framework kinds and never calls one shared name a match (test)"
  - "a relation to another app resolves through the universe as the viewer (test)"
  - "a serving app answers a universe question as the asking seat at POST /graview/universe (test)"
priority: "high"
tags:
  - "graview"
  - "graverse"
  - "hq:feature:f-universe-catalog-and-find"
source: "Graview HQ feature:f-universe-catalog-and-find"
---

Design: the Graverse first pass, sections 1, 2 and 6 (PR 3), amended by Cloud's answer. The local hub's own UniverseHost, its /universe endpoints and the three tools on its /mcp land with the local hub (PR 2, build/the-local-hub), and a workflow step in another local app (FarApps over the universe) with them.
