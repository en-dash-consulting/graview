---
id: "b58c304d-af33-4acb-8a30-2da2dd87da65"
type: "change"
title: "The Graverse page is legible: calmer labels, lines that say what they join and why, and a first draw that does not wait"
slug: "f-graverse-legible"
intent: "From HQ feature:f-graverse-legible, Nick on the 0.3.12 Graverse: the labels overwhelm on hover, a dashed line does not say what it connects or why, and the page is slow to load. Labels: pointing at an app names it with its count and age and at most two nearest by name alone, never a column; a space chosen or come into names its apps by name where there is room; counts and ages are the focused app's; a space's name is placed last, where no app's label stands and whole inside what the panels leave, or not at all. Lines: one is drawn only for a reason the universe's description gives under the seat's sight (records that look the same, a relation from one app's kind to the other's, two or more kinds both keep), said by the apps' names and only kinds the seat's shape of each app shows (packages/graverse/src/lines.ts); a shown line's ends are ringed and named (an end off the screen is named where the line leaves it), its reason is written at its middle, pointing at it says every reason, and choosing it (in the drawing, or from an app's Connected to list, from the keyboard) says it whole with each app to open and a find that compares their records of a kind both keep. A place to start lights its lines while pointed at or focused; the hub's near-identical start names the apps, not their addresses. Faster first sight: every space and app is drawn from the first describe answer and counts, recency and what changed lately fill in, no row moving (its order fixed when first listed), the drawing sliding to each new layout; clouds are still asked only for apps approached or chosen; the universe last drawn is kept in the browser for the seat (the local hub's page as `hub`, a host's only under `remember`), drawn first and reconciled, and forgotten when the host refuses the seat. No record is kept. Supersedes the settle-in-once rule of feature:f-graverse-page-arrives-alive."
acceptanceCriteria:
  - "Pointing at any app names it with its count and age and at most two other apps by name alone, at a desk and on a phone (unit: the-graverse-labels-stay-calm; harness graverse: aHoverNamesTheAppWithItsCountAndAtMostTwoOthersByName)"
  - "Counts and ages show only on the focused app; a space chosen or come into names its apps by name (unit; harness graverse: countsAndAgesShowOnlyOnTheFocusedApp)"
  - "A space's name never stands over an app's label, wherever the camera is, at the harness's widths (unit sweep; harness graverse: aSpaceNameNeverStandsOverAnAppLabel)"
  - "Every drawn line has a reason said by the apps' names and kinds the seat sees, and a line without one is not drawn (unit: the-graverse-says-what-its-lines-join; harness graverse: everyDrawnLineHasAReasonAndALineWithoutOneIsNotDrawn)"
  - "A shown line's ends are marked and named and its reason is written on it (harness graverse: aShownLineHasItsEndsMarkedAndNamedAndSaysWhy)"
  - "A line chosen from the keyboard says why and offers each app to open (harness graverse: aLineChosenFromTheKeyboardSaysWhyAndOffersEachApp)"
  - "A place to start lights its lines while pointed at (harness graverse: aPlaceToStartLightsItsLinesWhilePointedAt)"
  - "The first draw happens on the first describe answer, before the counts of the rest arrive, and no row moves as they do (unit: the-graverse-page-draws-at-once; harness graverse: answersArrivingApartDrawAtOnceAndFillIn)"
  - "A kept universe is drawn first and reconciled with the host's answer; it is kept only under the seat a host names, holds no record, and is forgotten when the host refuses the seat (unit; harness graverse: aKeptUniverseIsDrawnFirstThenReconciled)"
  - "The hub's near-identical starting point names the apps, not their addresses (hub unit: describe-universe)"
priority: "high"
tags:
  - "graverse"
  - "hub"
  - "hq:feature:f-graverse-legible"
source: "Graview HQ feature:f-graverse-legible"
---

# The Graverse page is legible

Before and after, from a synthetic universe of four spaces and nineteen apps
whose describe answers come in four pages 600 ms apart: the first draw went
from about 2.95 s to about 0.64 s on a first visit, and to about 0.02 s for
the index on a visit with a kept universe.
