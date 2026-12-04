---
id: "13bd4b46-2b8d-4884-8a67-43522595aa18"
type: "change"
title: "An embed keeps its route in the fragment for a page that is one file"
slug: "f-embed-hash-routing"
intent: "From HQ feature:f-embed-hash-routing. Graview Cloud ships an app as one HTML file that mounts @graview/embed offline from a seed with routing: \"memory\". Ask: routing: \"hash\": the page is the app (stands against the window like address routing) with the path in the fragment. Memory routing boxes the one face, so the file's page margin is 40 px where the hosted page has 60 at 1280. The page stands against the window exactly like address routing, the route lives in location.hash, Back, forward and reload work, so does a file:// page, and links inside the app produce #/... hrefs."
acceptanceCriteria:
  - "Under routing: \"hash\" the one face is not held to a box, as it is under memory routing (unit test, and embed-one-face aFileWithTheRouteInTheFragmentStandsAsTheHostedPageAt1280: opened from file:, the page's title stands where the hosted page's does at 1280)"
  - "The host's first path is written into the fragment when it names none, and nothing outside the fragment is touched (unit test, and embed-one-face aFileWritesItsFirstPageIntoTheFragment)"
  - "Every link in the app, a record's and the bar's, is #/... (unit test, and embed-one-face aFilesLinksCarryTheFragment)"
  - "A link pushes its fragment, Back returns and Forward goes again (unit test, and embed-one-face aFilesPagesAreStepsBackAndForwardUndo)"
  - "With the scene a face of its own, a page asked for while the scene was drawn is the one drawn and written into the fragment (unit test)"
  - "A reload opens where the fragment says (unit test, and embed-one-face aFileReloadedOpensWhereTheReaderWas)"
  - "@graview/embed/pages takes routing: \"hash\" too (unit test)"
priority: "high"
tags:
  - "embed"
  - "pages"
  - "skills"
  - "cloud"
  - "hq:feature:f-embed-hash-routing"
source: "Graview HQ feature:f-embed-hash-routing"
---
