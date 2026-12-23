---
id: "50b9f9ce-9d7a-4dec-8453-90c4bc8a0070"
type: "change"
title: "In an app that declares no permissions, people who came by its link can read and not act"
slug: "f-link-visitors-read-only-without-a-policy"
intent: "In an app that declares no permissions, people who came by its link can read and not act; members may do everything as before. The shared signed-out seat, a person signed in who is not a member, and an agent acting for either are offered no act and refused each one with words that say why; an app lets them act with a policy whose grant says visitors: true. graview check notes such an app where its link lets people in, with the edit that adds that grant. Security and reliability fixes."
acceptanceCriteria:
  - "In an app with no policy a member and the host act; the shared seat and a person on the link are refused every act, undo included, with words that say why, and still read (unit test)"
  - "An app with a grant that says visitors: true lets them act (unit test)"
  - "Talk still posts for a visitor in an app with no policy (unit test)"
  - "The tool surface offers a person on the link no act in an app with no policy, as the store does (unit test)"
  - "graview check notes an app with no policy whose link lets people in (no-policy-visitors-read), with the edit that adds the grant"
  - "The permissions and host-page skills say it; docs/stability.md records it"
priority: "critical"
tags:
  - "core"
  - "permissions"
  - "hq:feature:f-link-visitors-read-only-without-a-policy"
source: "Graview HQ feature:f-link-visitors-read-only-without-a-policy"
---
