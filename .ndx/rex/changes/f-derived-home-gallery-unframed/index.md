---
id: "521ff265-e63e-4344-a73c-b0270aa9bde7"
type: "change"
title: "The built-in home sets each kind as a section of the page, its records as rows, not a framed thumbnail"
slug: "f-derived-home-gallery-unframed"
intent: "From HQ feature:f-derived-home-gallery-unframed, left from #1077. Nick: \"make these apps super cool looking.. none of that bootstrappy AI slop shit. and not as many little boxes everywhere. think holistically and as a master designer and typographist.\" The built-in home drew each kind as a bordered, fixed-height frame of tiny scaled-down text with empty space inside. Each kind becomes a section: its name as a heading with a count, its first records as the rows #1077 made (shared columns, mono values, dates at the edge), and '+n more · all <kind>' as a link; no border, no fixed height, no scaled-down text; two across on a wide desk where it reads well, one on a phone. A lens keeps a picture at real size. Also: a row list's name column is sized to its content where words follow it; the level control on a phone stops covering rows; a coverage on its page draws no tinted panel behind its matrix."
acceptanceCriteria:
  - "The built-in home draws no place-card or kind-card, no border and no transform: scale on a section; each kind is a section with an h2 linking its list and its count (unit test)"
  - "A kind's first records are the rows a home of blocks draws, and '+n more · all <kind>' links its list (unit test)"
  - "A lens on the home is drawn unframed at its own size, inert, the picture a link with no Tab stop (unit test)"
  - "A name column followed by words is fit-content to a share of the line; followed only by figures it takes the room (unit test)"
  - "On a phone a finger's scroll toward the end puts the level control below the window; scrolling back, the end, or focus brings it back; a program's scroll does not (unit test)"
  - "A coverage's sticky names are painted in the page's ground on its own page (unit test)"
  - "pages harness reads the landing's sections: pictures span the measure, kinds pair on a desk, nothing framed"
priority: "high"
tags:
  - "graview"
  - "pages"
  - "design"
  - "hq:feature:f-derived-home-gallery-unframed"
source: "Graview HQ feature:f-derived-home-gallery-unframed"
---
