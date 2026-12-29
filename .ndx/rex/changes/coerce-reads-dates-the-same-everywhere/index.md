---
id: "40836117-79b5-487f-aadb-667926391a30"
type: "change"
title: "A value retyped into a date reads the same in every zone"
slug: "coerce-reads-dates-the-same-everywhere"
intent: "A change to the app planned on a server on UTC and previewed on a laptop elsewhere gives the same plan: coerce reads a date and a date and time by their letters, on the app's declared zone or UTC, never on the machine's clock, and a number alone is no date."
acceptanceCriteria:
  - "A date field reads a calendar day written in any form an import takes as that day, never moved, in UTC, Pacific/Auckland and America/Los_Angeles alike (unit)"
  - "A date and time with no zone is read in the app's brand.timeZone where it declares one, and in UTC otherwise; an instant keeps its instant (unit)"
  - "A number alone, or a word Date.parse happens to take ('36', 'word 0'), coerces to no date and is cleared as any unreadable value (unit)"
  - "A migration plan over a date retype is the same plan in all three zones (unit)"
  - "The rule language's date functions read a stored value the same in all three zones, measure a day against a wall time as their letters say, and refuse a number alone (unit)"
  - "A month or a year alone stays a date, and a day followed by words that are not a time read is cleared (unit)"
  - "The test proves the zones really differ: Date.parse reads a zoneless time three ways in the same run, and the claims on coerce and the rule language failed when run against the code before this change (unit)"
priority: "medium"
tags:
  - "core"
  - "migration"
  - "dates"
source: "Found while splitting the migration planner (#1167)"
---
