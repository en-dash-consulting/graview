---
id: "c0e0c4c4-47dc-43be-bf9a-07007d5f0689"
type: "change"
title: "A Graview node for n8n: a trigger on new messages and record changes, and actions that find and act, against any Graview host"
slug: "f-n8n-node"
intent: "From HQ feature:f-n8n-node (Nick, while testing chat webhooks with n8n; Cloud's half is feature:f-n8n-one-click). An n8n community node package, n8n-nodes-graview, in integrations/: OAuth2 for Graview Cloud and a token for any host; a trigger that makes its own webhook on activation and removes it on deactivation against the hooks API, verifies each delivery's signature, drops repeats by Graview-Delivery and stale changes by at; actions that find records, run an act with its arguments from the app's act schemas, and post a message. graview serve answers the same host API (acts, records, an act run, hooks) so the node works locally."
acceptanceCriteria:
  - "The trigger makes its webhook on activation for the events its choice asks, keeps its id and secret, and removes it on deactivation; a host's 409 too_many_here and 403 insufficient_scope are said as what to do (tests)"
  - "A delivery starts the workflow only with the secret's signature, once per Graview-Delivery, and a change older than one already taken is dropped (tests)"
  - "The action node's acts and their arguments follow the app's act schemas, and it finds records, runs an act and posts a message (tests against a fake host)"
  - "graview serve answers the host API and sends its hooks a new message, a record made and a record changed, as the hook's owner sees them, signed (tests in @graview/ship)"
  - "Against a real graview serve of the example app, a trigger fires on a new message and a record change, and an act runs (integration test)"
  - "The package follows n8n's community-node conventions and its linter, with its own version outside the fixed group"
priority: "high"
tags:
  - "ship"
  - "integrations"
  - "hq:feature:f-n8n-node"
source: "Graview HQ feature:f-n8n-node"
---
