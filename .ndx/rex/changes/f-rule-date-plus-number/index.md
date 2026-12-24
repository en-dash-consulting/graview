---
id: "52fbfecb-d620-4245-9596-4c4db77d97a6"
type: "change"
title: "In a rule, a date plus a number adds days"
slug: "f-rule-date-plus-number"
intent: "A date plus or minus a whole number in the rule language is that many days later or earlier, a date joined to words still joins, and the checker types the sum as a date and refuses what a date cannot be put to, pointing at days()."
acceptanceCriteria:
  - "lastChecked + 7 is seven days later across a month's end, a year's end and a leap day; a date minus a number is that many days earlier (unit)"
  - "checkedOn + 14 >= today() is false of a date fifteen days ago (unit)"
  - "A wall time keeps its time of day and an instant its time on the app's wall across a change of the clock (unit)"
  - "A date joined to words reads as before (unit)"
  - "A month or a year alone plus a number is refused, having no day to count from (unit)"
  - "graview check types date ± number as a date and refuses a date ordered against a number, one date taken from another, part of a day and a duration added to a date, pointing at days() or addMinutes() (unit)"
  - "A job's where is judged by the same type check, and the guide's due <= today() + 30 answers the records due within thirty days (unit)"
priority: "high"
tags:
  - "core"
  - "rule-language"
  - "hq:feature:f-rule-date-plus-number"
source: "Graview HQ feature:f-rule-date-plus-number"
---
