---
"@graview/primitives": patch
---

A long status board's first draw lays out a third less before anything is painted. Before it knew where the window was, a board drew the first sixty cards, as a long list draws its first sixty rows: on a phone that was eight blocks of the first column, each card a paragraph tall, of which the window held two, and the rest were drawn, laid out and taken out again before the first paint. A board now draws two blocks of cards first, and what else is near (the next block, the other columns at a desk) is drawn from the measure before anything is painted, as it was. On a copy of HQ's stage board, two thousand features, a phone four times slower shows it from the press about a third sooner, and a desk a fifth sooner. `NearRows` takes `firstRows`, how many rows it draws before the window is measured (`FIRST_SCREEN` when left out).

Compatibility: additive. `NearRows` (`@graview/primitives`) takes an optional `firstRows`; left out, it draws `FIRST_SCREEN` rows first as before. A long board puts fewer cards in the page before its first measure: a test that counted a board's cards before the window was measured finds sixteen where it found sixty-four.
