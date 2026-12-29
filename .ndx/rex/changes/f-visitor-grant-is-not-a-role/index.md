---
id: "6b5ca5c2-38af-4e53-8050-ef22770780e0"
type: "change"
title: "A grant to visitors adds no role"
slug: "f-visitor-grant-is-not-a-role"
intent: "A visitor is whoever never joined the app, not a role: a grant or a sight to visitors leaves the declared roles alone and is said as a grant to visitors, so a host listing the roles never offers a member \"visitor\"."
acceptanceCriteria:
  - "add-grant and add-sight to [\"visitor\"] leave the app's declared roles as they were, and add any other role named beside it (unit)"
  - "The edit and the diff say it as 'Visitors (people who never joined) may …', and its removal so too (unit)"
  - "A document that declares its roles compiles a grant to visitors, and an act granted to visitors alone is not called unreachable by any role (unit)"
  - "graview check warns where \"visitor\" is declared among the roles (role-visitor-declared), and the site starter no longer declares it (unit)"
priority: "medium"
tags:
  - "core"
  - "permissions"
  - "hq:feature:f-visitor-grant-is-not-a-role"
source: "Graview HQ feature:f-visitor-grant-is-not-a-role"
---
