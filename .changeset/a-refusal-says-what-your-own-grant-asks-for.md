---
"@graview/core": patch
---

A refusal no longer tells you that you can. Where a grant names your role, or everyone, and does not reach the act you pressed, the refusal says what it asks for instead: "only on your own record", "only on your own record, once you sign in", "only on an invitation", or where you would need to hold a role, and then who else could. A grant to everyone that asks for something never reads "no role can" any longer, and "only on what you made" no longer ends in "no role can" either. The roles a refusal names leave out the ones you hold, and for an agent the ones held by the person it acts for; an agent whose own roles do not reach the person's grant is told "not for an agent acting for you".

Compatibility: unchanged. A refusal's `message` reads differently in these cases; its `wouldNeed` is the same.
