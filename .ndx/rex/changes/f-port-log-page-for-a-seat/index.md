---
id: "e3d11bf5-fbd3-4934-83e4-95bf335923df"
type: "change"
title: "Through a storage port, a page of the log judged for one seat"
slug: "f-port-log-page-for-a-seat"
intent: "A host serving a large app through its storage port hands a seat who sees part of it its History, its archived changes and its export a bounded page at a time, at any depth, each page what the memory store serves that seat."
acceptanceCriteria:
  - "A reader who sees 10 of 100,000 tasks pages the whole history through the port, more than eleven thousand changes, each page the memory store's logSeenBy for that reader and for the keeper, whole and with a field its sight keeps (unit)"
  - "A task the reader saw once and sees no more, one it did not see and does now, one that pointed for a while at a task it may not see, links made and broken and a task taken out with its links, and an undo of a change eleven thousand changes back are each judged as the memory store judges them (unit)"
  - "A page deep in the history reads fewer than 400 rows for ten changes, with more than eleven thousand changes between it and the head (unit)"
  - "Paged forward from the first change (from, later) the history is the same as paged back from the head, each page the length asked (unit)"
  - "Once the log is trimmed the port keeps no moment of a change behind the horizon; in front of it the pages are the memory store's, and behind it they come only from the host's archive, as far back as the walk reads (unit, conformance)"
  - "A keystroke into a 100 KB text keeps under a kilobyte of history, and the text's history pages as the memory store serves it (unit)"
  - "A page is held to the app's historyPage, its positions are seqs alone, and reading it writes nothing (unit)"
  - "The conformance suite pages a seat's history back and forward as the memory store serves it, a page of the first changes reading fewer rows than the changes after it (conformance)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "sight"
  - "hq:feature:f-port-log-page-for-a-seat"
source: "Graview HQ feature:f-port-log-page-for-a-seat"
---
