---
id: "43473f9a-e7a3-4834-bf14-dc8a1eaa7c6b"
type: "change"
title: "Adding sights says what it changes: kept views that act from code, kinds that become unseen, an owner a sight does not bind; and set-lens-roles and set-people stop refusing or duplicating"
slug: "f-sights-sharp-edges"
intent: "From HQ feature:f-sights-sharp-edges, found while building the same En Dash HR form: the first sight silently broke kept views that call graview.act from code (press-only, guest host/writes.ts); it left every kind no sight names unseen, the owner included, said only in prose; the owner kept seeing records a via-sight kept from editors (owner is given everything unless owner: bound); set-lens-roles with on and no title is refused; set-people on a kind with records made a second record for the owner."
acceptanceCriteria:
  - "A change that adds the first sight carries a finding naming each kept view that acts from code, and the view check flags a view that does in an app with sights (unit tests)"
  - "A change that adds the first sight carries a finding naming each kind no sight names, before it is applied (unit test)"
  - "A change that adds a sight without owner: bound on a kind says the owner still sees every record of it (unit test)"
  - "set-lens-roles with on and no title either applies to that kind list or is refused with a sentence saying what to send (unit test)"
  - "set-people on a kind that already has records does not make a second record for the signed-in owner, or the framework half is fixed and the rest briefed to Cloud (unit test or brief)"
priority: "medium"
tags:
  - "core"
  - "guest"
  - "studio"
  - "hq:feature:f-sights-sharp-edges"
source: "Graview HQ feature:f-sights-sharp-edges"
---
