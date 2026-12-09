---
id: "25865675-3450-4fb4-95a5-9c8c0b8ddf1c"
type: "change"
title: "A view's select starts on the record's current link or choice, and a tighter press check never blocks an edit over controls it didn't touch"
slug: "f-view-select-prefill"
intent: "From HQ feature:f-view-select-prefill (Nick, 2026-12-08, Homeflow via Graview Public; request a-view-can-t-keep-a-picker-that-starts-on-the-record-s-current-linked-value...). A Homeflow view drew, per run, a <select name=\"to\"> of the adults with the run's current driver selected and a Reassign button (act reassign-run), and the same for the car (set-run-car). On Dec 8 an unrelated edit to the view was refused: \"22 controls it drew do not work when pressed... 'to' was filled in by the view, not typed by you, so it was not sent.\" An empty-placeholder select failed with \"'to' expects text\"; an <input inputmode=\"numeric\"> for a number argument and a select defaulting to its first option were refused the same way. data-prefill covers only an input or textarea bound to a field, so a view cannot show 'current value, change it here' from data. Asks: (1) a data-bound way to fill a select from a relation or an enum, options and current choice both from records; (2) a tightened press check never blocks an edit to a kept view over controls the edit did not touch, or at least list_views/get_view say up front that the kept version no longer passes."
acceptanceCriteria:
  - "A <select data-prefill> bound to a relation argument is filled by the host with the records the act may link and selects the record's current link; pressing the act with it unchanged sends that id and applies (guest unit test and the view-forms harness)"
  - "A <select data-prefill> bound to an enum argument is filled with the field's choices and selects the current value; a press applies"
  - "A number argument typed in <input inputmode=\"numeric\"> is sent as a number, not refused"
  - "A revision of a kept view is judged on the controls it adds or changes; a control that failed in the kept version is reported as a problem, not a refusal, and graview view check says which"
  - "The graview-view-forms skill teaches the select prefill"
priority: "high"
tags:
  - "guest"
  - "views"
  - "forms"
  - "hq:feature:f-view-select-prefill"
source: "Graview HQ feature:f-view-select-prefill"
---
