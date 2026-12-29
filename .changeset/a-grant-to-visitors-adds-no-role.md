---
"@graview/core": patch
---

A grant to visitors adds no role. A visitor is whoever never joined the app, not a role a member holds, but `add-grant` (and `add-sight`) to `["visitor"]` put "visitor" among the app's declared roles and said "A visitor is a new role.", so a host that lists the declared roles to offer a member offered "visitor" too. Now the roles are left as they were, and the grant is said as a grant to visitors: `Visitors (people who never joined) may "RSVP".`, in the edit and in the change's preview alike, and so is its removal. A document that declares its roles may name "visitor" in a grant or a sight without declaring it, an act granted to visitors alone is no longer called unreachable by any role, and `graview check` warns where "visitor" is declared among the roles (`role-visitor-declared`). The site starter no longer declares it.

Compatibility: a host listing an app's declared roles no longer sees "visitor" added by a visitor grant. A grant or a sight naming "visitor" in a document that declares its roles now compiles where it was refused (`grant-role`, `sight-role`), and the check code `role-visitor-declared` is new: a warning, never a failure. `VISITOR_SEAT` is exported as before.
