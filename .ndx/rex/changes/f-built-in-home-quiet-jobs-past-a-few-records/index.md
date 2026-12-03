---
id: "3569b060-a693-46e3-b462-a72464a636f9"
type: "change"
title: "The built-in home says a job is quiet again once the app holds more than a few records"
slug: "f-built-in-home-quiet-jobs-past-a-few-records"
intent: "From HQ feature:f-built-in-home-quiet-jobs-past-a-few-records (Nick's decision 2026-12-02). #768 (0.2.23) hid a job with nothing waiting at every size, so a busy todo app with nothing due no longer says \"What's due today? No tasks right now.\" Nick: hide quiet jobs only while the app is nearly empty; with real data, \"nothing due today\" is information."
acceptanceCriteria:
  - "The built-in home hides a quiet job only while the app holds one to three records, the same bound as #768's few-records rule (unit test)"
  - "From four records up it draws each quiet job with its quiet line (testid job-quiet), and the jobs section stays (unit test and verify-preview / first-home claim)"
  - "The composed home is unchanged (existing tests hold)"
priority: "medium"
tags:
  - "pages"
  - "home"
  - "hq:feature:f-built-in-home-quiet-jobs-past-a-few-records"
source: "Graview HQ feature:f-built-in-home-quiet-jobs-past-a-few-records"
---
