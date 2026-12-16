---
id: "5e172896-b6ae-4b03-abd8-b494abb4aff9"
type: "change"
title: "One flaky test no longer turns main red; a flake is named on HQ and fixed"
slug: "f-factory-main-stays-green"
intent: "From HQ feature:f-factory-main-stays-green: CI on main failed 5 of its last 8 runs, so red stopped meaning anything there. Fix the ship hook test that asserted the order of hooks sent by separate writes, which the sender does not promise; give the import CPU budgets and the whole-app sweeps headroom against a reference rather than raised numbers; rerun a failed unit test file once in CI and report a pass on rerun as a flake (an annotation, a line in the job summary, a machine-readable list), never silently green; fail a file that flaked twice in a week until it is fixed or excused with a reason; no automatic retry for browser harnesses. The dev-sync pass files each flake on HQ as a lesson."
acceptanceCriteria:
  - "The hook test holds a receiver to the set of hooks it was sent, and passes when the first delivery arrives last (test)"
  - "Each worker entry's import CPU is measured against the reference loaded beside it, and the test says what tolerance it holds and why (test)"
  - "Whole-app sweep tests take their timeout from one shared helper (the helper alone enforces it; no test holds it)"
  - "A unit test file that fails and then passes on its one rerun is reported as an annotation, a job summary line and an entry in a flake list artifact (script test, and a throwaway flaky commit's CI run)"
  - "A file with two flakes on record in the last seven days fails outright unless the record excuses it with a reason (script test)"
  - "verify (the browser harnesses) is unchanged: no automatic retry"
  - "The dev-sync skill files flakes from main's CI as HQ lessons, and carries the who-answers and asks-of-Nick conventions"
priority: "high"
tags:
  - "graview"
  - "ci"
  - "tests"
  - "factory"
  - "hq:feature:f-factory-main-stays-green"
source: "Graview HQ feature:f-factory-main-stays-green"
---
