---
id: "82a80c45-0aab-40ae-bd07-5a9417378097"
type: "change"
title: "A workflow step that nudges the person a record names, with a host hook to deliver it"
slug: "f-workflow-nudge-step"
intent: "From HQ feature:f-workflow-nudge-step, for Cloud's nudges: no workflow step could tell a person anything, the step kinds were a closed set and runWorkflow had no seam for a host to deliver. Add a nudge step to core (shape, words, touches, check findings) and a tell hook to tools' runWorkflow, reading records as the workflow's seat sees them and telling only a person who may see the record. Cloud builds delivery."
acceptanceCriteria:
  - "A nudge step is a step kind: its shape, its line and its touches; graview check refuses a kind the app lacks, a to that reaches no people record, and says that are empty or too long (core unit test)"
  - "runWorkflow asks the host's tell once per person with the workflow, step, record, person and bound seat, says, today and a key stable for the day, and counts told, already and refused on the run (tools unit test)"
  - "A dry run tells nobody; with no tell hook the step is skipped and says so; a record that stopped matching is not picked; a person who may not see the record, or whom the run's seat may not see, is never told (tools unit test)"
  - "The graview-workflows skill says how to declare a nudge and how a host delivers it; says is plain text a host escapes"
priority: "high"
tags:
  - "graview"
  - "core"
  - "tools"
  - "workflows"
  - "hq:feature:f-workflow-nudge-step"
source: "Graview HQ feature:f-workflow-nudge-step"
---
