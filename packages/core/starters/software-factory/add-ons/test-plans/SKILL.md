---
name: factory-test-plans
description: Give every release in this Software Factory app a test plan — the steps, what should happen and where to test it — and publish only once a plan has passed, as the app's own rule holds.
---

# A plan per release

This app has a `test-plan` kind: steps, expected results, a test address and
a status (draft, ready, in progress, passed, failed), each plan for one
release (`tests-release`). The rule **Published means tested** says a
published release has at least one plan that passed.

## Do this

1. **Write the plan with the release.** `add-test-plan` when you draft a
   release: the steps in order, what should happen if it is good, and the
   address to test at. `tests-release` to tie it to its release, then
   `set-test-plan-status` to `ready`.
2. **Run it.** `in-progress` while you work through it, then `passed` or
   `failed`. A failed plan names what failed in its steps, and the feature
   goes back to `building`.
3. **Publish only after a pass.** The rule repairs a published release with
   no passed plan by taking it back to draft (`unpublish`).

## Check

- `graview check` passes after adding the add-on.
- The release page counts its plans passed; a published release with none is
  named by the rule until a plan passes.
