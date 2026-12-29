---
"@graview/guest": patch
---

A worker view is no longer stopped as slow because its page sat in a background tab. The push clock pauses while the page is hidden (`document.visibilityState`) or frozen (the `freeze` and `resume` events, where the browser has them), and each push still waiting is timed afresh once the page is shown again; the view's own time over a push, as its runtime measured it, is no longer charged the time its page was hidden or frozen partway through. The host keeps a clock of its own all the same: a view stuck in a loop never answers, so on a hidden page a push may wait at most a minute, and once the page is shown again it is held to `pushMs` as fitted. `onFailure` is handed what the stop measured beside the reason and the sentence (`WorkerViewFailureFacts`): how long the page had been open, whether it was hidden, and for a stop by the push clock how long the push waited, the view's own time over it, how much of the wait the page was away and the budget it was held to.

Compatibility: additive. `onFailure` on `mountWorkerView` and on `workerView` and `workerHome` takes a third argument, `WorkerViewFailureFacts`, exported beside `WorkerViewFailure`; a handler that reads two is unchanged. A view whose push waits while its page is hidden is stopped at a minute, not at `pushMs`, and the sentence says so.
