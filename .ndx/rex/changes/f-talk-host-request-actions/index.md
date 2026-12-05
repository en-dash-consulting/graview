---
id: "a5aa5716-8968-490f-b409-c36be2ff4050"
type: "change"
title: "A host lends the owners its own actions on a request in Talk"
slug: "f-talk-host-request-actions"
intent: "From HQ feature:f-talk-host-request-actions. A host wants to offer an action on its owners' requests (Graview Cloud: putting a request into the owner's support thread with its staff). Ask: a way for the host to lend owners, and the host's seat, an action on an owners-room thread in Talk, e.g. requestActions: [{ id, label, run({ messageId, said, askerName, intent, … }) => Promise<{ said } | { refused }> }], drawn beside the request's status, for owners only: the same rule as ownerRolesOf in core rooms plus the host seat, never visitors, link visitors or non-owner members. The result is said in place. The option's name and shape follow how Talk's host options already work (intentGuesser: on mount, FrameOptions and the routed face's context)."
acceptanceCriteria:
  - "requestActions on mount, <Embed> (FrameOptions) and the routed face's context draws each action beside where a request to the owners stands, on the message it began with (unit test a-host-lends-the-owners-an-action-on-a-request)"
  - "It is drawn for an owner and for the host's own seat, and never for a member who is no owner, a person on a link with the owners' role or a visitor (unit test)"
  - "run is handed the request (messageId, said, askerName, intent, room) and its said or refused is said in place; a run that throws is said as refused (unit test)"
  - "answersRequests(seat, policy) on @graview/core/rooms admits the seats graview:set-request-status admits (unit test)"
priority: "high"
tags:
  - "pages"
  - "embed"
  - "talk"
  - "cloud"
  - "hq:feature:f-talk-host-request-actions"
source: "Graview HQ feature:f-talk-host-request-actions"
---
