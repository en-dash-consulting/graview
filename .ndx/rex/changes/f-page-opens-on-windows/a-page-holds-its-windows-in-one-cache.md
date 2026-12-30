---
id: "a4feb3d2-d90c-4881-b457-bc381a62ba24"
type: "task"
title: "A page opens an app served on windows and holds each record once"
slug: "a-page-holds-its-windows-in-one-cache"
description: "Piece 7 of feature:f-page-opens-on-windows: openWindowed on @graview/ship/browser opens the live socket with windows: 1 and gives the page a WindowCache that holds each open window and each record once, with the windows that hold it. A record no window holds is let go of at once and its readers told; a seat change lets go of everything and opens every window afresh; a reconnect or a resubscribe opens every window again with what it held, paced to the welcome's opens a second and the server's retryAfter. Acts run on the server under a batch the page names, so one sent again after its answer was lost is answered as it was made; the port keeps the name with its ops and records what each change came through (via). graview preview --port-store keeps an app in SQLite and serves it through its port to a page on windows. The React hooks, the too-large surfaces and mount({ windowed }) are pieces 8 to 10."
acceptanceCriteria:
  - "Three seats — a keeper, a reader who sees open tasks only, and the visitor — each hold only what they see through the cache, and a task the keeper closes leaves the reader's and the visitor's windows and caches, its readers told (unit, memory and SQLite ports)"
  - "A list pages on with more, two readers of one ask share a window, and once nothing reads it every record only it held is let go of (unit)"
  - "A seat change, or a seat the host no longer knows, lets go of every record before anything is shown again, and every window opens afresh as the seat it is now (unit)"
  - "A host that wakes knowing no windows is answered by every window opened again with what it held, and what changed while it slept is caught up (unit)"
  - "Reopens are paced to the welcome's opens a second, so the server closes none and never the socket; a window refused over the app's limits keeps what it held and is asked again after the server's wait (unit)"
  - "An act sent again after its answer was lost is made once and answered as it was made; another seat's batch, or one no page may name, is refused, and the port refuses a second gesture under a batch it holds (unit)"
  - "graview preview --port-store opens the app from its seed through the port, serves a page on windows behind the preview's door, and answers nothing of the app whole (unit)"
priority: "high"
tags:
  - "ship"
  - "core"
  - "sight"
  - "hq:feature:f-page-opens-on-windows"
source: "Graview HQ feature:f-page-opens-on-windows"
---
