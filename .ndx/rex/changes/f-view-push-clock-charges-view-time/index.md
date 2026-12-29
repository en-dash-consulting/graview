---
id: "dcab9359-b428-47c0-ac20-ed27c57fe4f4"
type: "change"
title: "A worker view's push clock counts only the view's time"
slug: "f-view-push-clock-charges-view-time"
intent: "A worker view is stopped as slow for its own time, never for the time its page sat hidden or frozen, while a view stuck in a loop is still stopped; and a stop says what it measured."
acceptanceCriteria:
  - "A view whose page is hidden for 30 s while a push waits is not stopped, and its push is timed afresh once the page is shown (unit)"
  - "A freeze partway through a push its runtime then says took that long is not charged to the view (unit)"
  - "A view that loops forever is still stopped, on a page that was hidden once it is shown, and on a page that stays hidden by the minute a hidden page allows (unit)"
  - "onFailure is handed what the stop measured: the push's wait, the view's own time, whether the page was hidden, the time away, the budget as fitted and how long the page had been open (unit)"
priority: "high"
tags:
  - "guest"
  - "worker-view"
  - "hq:feature:f-view-push-clock-charges-view-time"
source: "Graview HQ feature:f-view-push-clock-charges-view-time"
---
