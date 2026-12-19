---
id: "fcb82f2c-dbb8-4cd6-8da9-2c863796a4a1"
type: "change"
title: "The search box is back in the bar, just left of the person's indicator"
slug: "f-search-box-beside-the-indicator"
intent: "Nick, 2026-12-18: \"search bar needs to come back, next to the profile indicator\". Since the one menu as drawn the bar held only the app, its pages and the indicator, and Find was Search in the menu. The bar draws search again on every face: a box 30px tall where it has room, a magnifier a tool's size below 900px that opens the box over the row, always just left of the indicator and never among the app's nav. Search in the one menu stays, a door to the same box."
acceptanceCriteria:
  - "Search stands just left of the person's indicator at every width, a box where the bar has room and a magnifier with a 44px hit area on a narrow bar, outside a pill with the indicator (harness chrome: theSearchBoxStandsJustLeftOfThePersonsIndicatorAtEveryWidth)"
  - "Typing in it finds a record, and Escape empties it, then gives the keyboard back (harness chrome: typingInTheBarsSearchFindsARecordAndEscapeGivesTheKeyboardBack)"
  - "The bar's tools are search then the mark, each a tool's size and named (harness quiet: theBarsToolsAreSearchThenTheMarkEachAToolsSizeAndNamed)"
  - "The indicator keeps the bar's end as the window narrows with the keyboard in search, and search folded mid-word keeps its words and the keyboard (harness quiet: theIndicatorKeepsTheBarsEndAsTheWindowNarrowsWithTheKeyboardInSearch, searchFoldedMidWordOpensOverTheRowAndKeepsItsWordsAndTheKeyboard)"
  - "Its words go as a result or another page is opened, and an app whose shell places Find or goes without has no search in the bar (harness quiet: aResultOpenedFromTheKeyboardPutsTheNarrowBarsSearchAwayEmpty, aBarWhoseAppGoesWithoutFindDrawsNoSearchAndKeepsTheRest)"
priority: "high"
tags:
  - "primitives"
  - "pages"
  - "harness"
  - "hq:feature:f-search-box-beside-the-indicator"
source: "Nick, 2026-12-18"
---
