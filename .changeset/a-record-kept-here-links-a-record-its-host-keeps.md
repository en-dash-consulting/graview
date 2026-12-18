---
"@graview/core": patch
"@graview/ship": patch
"@graview/react": patch
"@graview/tools": patch
"@graview/primitives": patch
"@graview/guest": patch
"@graview/skills": patch
---

A record the app keeps may link a record of a kind its host keeps: a pin about an app, declared as any relation, `"edges": { "app": { "to": ["app"] } }`. The pin keeps only the far record's id (`app:a1`), never the record, so the store, its log and an export hold nothing of the host's. A server that holds the host links it only where the host answers that record for the seat linking it, read by its id as that seat and judged by the declaration's sight, and refuses it in one sentence otherwise, whether the record is another seat's or never was; taking a link off, or taking a change back, asks the host nothing. A page reads the linked record from its seat's own window: its name where the window holds it, "no access" where it does not, and not read while the host can't be reached. Another app's reader, the page's door to other apps' records and an agent's `find_linked` are never asked for one. A relation from a kind the host keeps to one kept here (`host-kind-points-at-stored`), a relation to both (`host-kind-mixed`), and a rule, a computed value, a condition, a visitor's form or a sight that reads the link (`host-kind-read-by-rule`, `host-kind-in-form`, `host-kind-followed`) stay refused.

Compatibility: a declaration its host marked as its own that relates a kind kept here to a kind its host keeps now keeps that relation as a value on the record rather than a link of the graph; a store that no server holding the host stands in front of refuses such a link, and a page's store (`hostLinksJudgedByServer`) lets its server judge it. A relation to kinds kept here and kinds the host keeps at once is refused (`host-kind-mixed`). Nothing changes for an app with no kind its host keeps.
