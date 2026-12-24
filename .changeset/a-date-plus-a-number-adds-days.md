---
"@graview/core": patch
---

In a rule, a date plus a number adds days. `lastChecked + 7` joined the two as words, "2026-12-217", so `checkedOn + 14 >= today()` compared letters and always held, and the job example the framework taught, `due <= today() + 30`, never meant what it said. Now:

- A day plus or minus a whole number is that many days later or earlier, across a month's end, a year's end and a leap day: `'2028-02-28' + 1` is `2028-02-29`, `today() - 1` is yesterday, and `7 + due` is `due + 7`. A wall time keeps its time of day and its seconds, and an instant keeps its time on the app's wall (`brand.timeZone`), so a week after 9:30 in New York is 9:30 again across a change of the clock, and the second 1:30 of the night the clock falls back moves as itself.
- A date joined to words still joins: `due + ' due'` reads as before.
- Part of a day (`due + 1.5`) is refused, pointing at `round(…)` and `addMinutes(…)`; one date taken from another is refused, pointing at `days(earlier, later)`; and a month or a year alone, as a date field may keep one, is refused, having no day to count from (joined, `'2026-12' + 14` read as a later day by its letters).
- `graview check` types a date plus or minus a number as a date, so `format(due + 7, 'EEE')` and a comparison with it are judged as dates. It refuses, with an `expr-type` error that points at `days(…)`, a date ordered against a number (`checkedOn > 14`), one date taken from another, two dates added, a date multiplied or divided, and a duration field added to a date (a duration is kept in minutes, and would be read as days), pointing at `addMinutes(…)`. A day written in quotes plus a number is typed as a date too. A job's `where` is now judged by the same type check, at `purpose.jobs.N.where`.

Held by a unit test of core (`a-date-plus-a-number-adds-days`).

Compatibility: the rule language — changed: a rule, computed value, act condition, list filter, sight or permission rule that adds a number to a date now gets a date that many days later instead of the two joined as text, and a month or a year alone plus a number is refused instead of joined, so such rules' answers change (no app, starter or skill in this repository had one besides the job example, which now works as written). The check finding codes — additive within `expr-type`: a declaration that orders a date against a number, takes one date from another, adds two dates, multiplies or divides a date, or adds a duration field to a date now fails `graview check` where it passed before; each was always wrong at run time. Ops and primitives, the wire, stored formats and derived tool names — unchanged.
