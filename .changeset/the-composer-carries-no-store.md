---
"@graview/core": patch
---

`@graview/core/composer` no longer carries the store. 0.2.31 judged the views a change to who may do and see what breaks by making a store for each side of the change, which brought the store, the seat's judging, the graph and the op log into the composer: bundled alone for the browser it grew from 483,721 bytes minified to 636,239. The views are judged from the policy and the sight alone now, held by a test to a store's own answers for every role of every fixture, so it is 492,428 bytes again (162,906 gzipped, from 212,318), and the change's preview still names each view a change breaks. A test bundles the composer alone and holds it within 2% of 0.2.30's size, carrying no `store.ts`, `seen.ts` or `ops/log.ts` (`the-composer-alone-carries-no-store`).

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API: unchanged; `viewsPolicyBreaks`, `viewsRefusedByPolicy` and the checker's `view-act-refused` and `view-kind-unseen` say what they said.
