---
id: "6f4f0d2c-ee0c-4e0c-81a4-e1e3934772ee"
type: "change"
title: "A page's waiting typing is carried over what a compacted log no longer holds, or said as a conflict"
slug: "f-typing-carried-over-a-compacted-log"
intent: "From HQ feature:f-typing-carried-over-a-compacted-log, found while fixing 0.3.2's offline typing (PR #980). When the server's log begins past a page's last confirmed op, what others typed in between reaches the page only inside the snapshot, and its waiting typing was carried over just part of what others typed, with no conflict raised: a run could land inside another person's word, and the server took it there. Store.adopt now reads the gap as text (the field as the page last confirmed it against the server's text where its log begins) and carries the runs over that one splice when each lies clear of wherever the change could have been made; otherwise the runs on the field are refused as a TypingConflict naming theirs and yours, and a remote page offers it once through onConflict, useMine putting the page's text back. Code: packages/core/src/typing.ts, text/typing-hook.ts, store.ts; packages/ship/src/remote.ts, remote-typing.ts."
acceptanceCriteria:
  - "A unit test in packages/core (pending-typing-is-carried-over-what-lands-under-it) compacts the log past the page's last op and the waiting run lands whole and in place, the server reaching the same text"
  - "Several waiting runs on one field land in place when what was compacted away lies clear of them (same test file)"
  - "Where what was compacted away meets the run, or could have been made on either side of it, nothing of the run is placed and adopt says a TypingConflict naming the field, theirs and yours (same test file; each guard shown to fail without it)"
  - "A remote page that comes back past a compaction is told once, with its text as yours, and useMine puts it back on the server (ship unit test, shown to fail on main)"
priority: "high"
source: "Graview HQ feature:f-typing-carried-over-a-compacted-log"
tags:
  - "core"
  - "ship"
  - "typing"
  - "hq:feature:f-typing-carried-over-a-compacted-log"
---
