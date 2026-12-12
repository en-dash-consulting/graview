---
id: "998973d6-7950-499f-baa7-a3d03a900d44"
type: "change"
title: "A slash typed in a field stays in the field, wherever the field is drawn"
slug: "f-slash-stays-in-the-field"
intent: "From HQ feature:f-slash-stays-in-the-field: pressing / while typing in a field sent the person to Find instead of typing a slash. The page shell's and the Find box's guards asked document.activeElement whether the keys were writing, and that is the shadow host when the field is in a worker view's shadow root and the iframe when it is in a frame. Decide it from the event's composed path, with a frame holding the keyboard counted as writing, in one helper both guards use."
acceptanceCriteria:
  - "A / keydown whose composed path holds an input inside an open shadow root does not open Find, on the page shell and in the Find box (unit tests)"
  - "A / with an iframe as the active element does not open Find (unit tests)"
  - "/ on nothing still opens Find, and ⌘K or Ctrl+K from inside a field still opens Find (unit tests)"
  - "The quiet harness's findIsReachedByTheKeyboardAndItsShortcutInEveryForm holds a / typed in a field inside a shadow root staying in the field"
priority: "high"
tags:
  - "pages"
  - "primitives"
  - "hq:feature:f-slash-stays-in-the-field"
source: "Graview HQ feature:f-slash-stays-in-the-field"
---
