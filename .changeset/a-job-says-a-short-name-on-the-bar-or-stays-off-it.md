---
"@graview/core": patch
"@graview/primitives": patch
"@graview/skills": patch
---

A job says a short name on the bar, or stays off it. While an app's home is its own, each job's question stands on the bar as a place, and three long questions made the bar long and wordy, so an app took its jobs away though the home and the design check read them. A job's `bar` is now the short name the bar says in place of its question (`bar: "Easy carols"`, 1 to 40 characters), or `false` to keep the job off the bar, where it takes no place on the row either; its page at `/~jobs/<name>` still asks the question, and the home, the seat and the checks read the job as before. The `edit-job` edit sets it, `false` keeps it off, and `null` gives the bar the question again. `graview check` says `job-bar` of a `defineApp` job whose bar is neither, and a document's shape refuses one. An app that sets neither looks as it did. A device's strip of jobs still says each question.

Compatibility: new optional `JobDeclaration.bar` (`string | false`), and `JOB_BAR_MOST` on `@graview/core/jobs`; `OfferedJob` carries `bar` where the job says one; new finding code `job-bar`; `edit-job` takes `bar`. The document format gains `purpose.jobs[].bar`, so a document that says it is refused by a Graview older than this one.
