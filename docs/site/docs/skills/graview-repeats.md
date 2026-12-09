# graview-repeats

`graview-repeats` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a Graview record's date repeat — a weekly practice, a monthly bill, a yearly birthday kept as one record with its rule rather than a record each time — skipped, changed just this once or from here on, read by rules, sorts, calendars and rows as its next occurrence; verified with graview check and by reading the calendar.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A date that repeats

A weekly practice entered as fifty records is fifty records to change when the time moves. A date that repeats keeps one record and the rule beside its date, and every surface reads the occurrence it needs. Making dated records from a pattern on a clock is a workflow's `generate` step (`graview-workflows`); a Google calendar's repeating event is `graview-google-calendar`.

### Do this

1. **Let a weekly practice be one record, not fifty.** A date that repeats is `{ "type": "date", "repeats": true }` (or `"datetime"`) in a document, `startsAtRepeat: repeatField()` beside `startsAt` in TypeScript. The record keeps its first occurrence in the date and the rule beside it: `"startsAtRepeat": { "every": "week", "on": ["tue"], "until": "2026-12-15" }` (`every` day, week, month or year; `interval`; `on` weekdays or days of the month, `-1` the last; `until`; `count`; `except`). Nothing is stored per occurrence: a rule, a sort, `today()` and "due in the next 7 days" read the next one, a calendar draws each, marked, and a row says "Every Tuesday, next Oct 27". `skip-<kind>`, `detach-<kind>` ("Change just this one") and `split-<kind>` ("Change from here") take `{ id, on }`; the record's page changes the rule with a picker beside the date.

1. **Say it in words where people read it.** A row and a describe line say "Every Tuesday, next Oct 27"; a calendar draws each occurrence, marked. Leave the rule to the field's picker on the record's page rather than a field of your own.

### Then find out whether it worked

```sh
npx graview check --document app.json
```

It refuses a repeating field where the kind already has the name its rule is kept under (`repeat-clash`: `startsAt` keeps its rule in `startsAtRepeat`). Report what it said.

Then make one record that repeats weekly, and read it three ways: the calendar draws each week, marked; a rule on "due in the next 7 days" holds for it every week; and `skip-<kind>` on one date leaves the rest. Change one occurrence with `detach-<kind>` and read that the others kept their time.

### What the check cannot see

- Whether a rule should count each occurrence or the record once: a rule reads the next occurrence, so a total of practices this month is one record, not four.
- Time zones: a repeat is kept as a wall time in the app's `timeZone`, and an app with none is on UTC. Say the zone.
- Whether a person meant "every 4 weeks" or "monthly": the picker offers both, and only they know which.

---

Let a Graview record's date repeat — a weekly practice, a monthly bill, a yearly birthday kept as one record with its rule rather than a record each time — skipped, changed just this once or from here on, read by rules, sorts, calendars and rows as its next occurrence; verified with graview check and by reading the calendar.

The page: https://graview.dev/docs/skills/graview-repeats.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
