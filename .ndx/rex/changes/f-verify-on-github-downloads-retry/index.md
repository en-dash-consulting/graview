---
id: "1e66390e-ca2a-4d5b-adec-3321a187a5c2"
type: "change"
title: "verify:github retries a verdict it could not download and says so, never FAIL"
slug: "f-verify-on-github-downloads-retry"
intent: "scripts/verify-on-github.mjs stopped after one artifact's connection reset and printed some thirty harnesses as FAIL though every job succeeded. Download each artifact on its own, try it again after a wait, say a harness whose verdict never came as not downloaded, and fail the run only on a job or a verdict that failed. Give the several bar's timing test honest room on a loaded runner."
acceptanceCriteria:
  - "Each artifact is downloaded on its own and tried again after a growing wait; one that fails every try does not stop the rest (unit test)"
  - "A harness whose verdict could not be downloaded is said as not downloaded, never FAIL, and fails the run only when its job failed (unit test)"
  - "the-several-bar-weighs-two-thousand-chosen-quickly holds on a loaded runner and still fails the 3.4 s rehearsal"
priority: "high"
tags:
  - "scripts"
  - "harness"
  - "hq:feature:f-verify-on-github-downloads-retry"
source: "#1037 and 0.3.13's batch"
---
