---
"@graview/core": patch
---

A reader's open page draws what its app publishes as soon as everything waiting is published, with no reload. A reader kept from who made a change (a signed-out visitor, or a person on the app's link who is not a member) is served the publish withheld, and a withheld op said nothing of how far readers are served, so the reader's page held the published records and went on drawing the app as it stood before. A withheld publish now keeps `publishedThrough`, the point in the log readers are served through, and nothing else of the publish: no author, call, sentence or count of what it published. What is still a draft is served to no reader, before a publish or after one.

Compatibility: a withheld op on the wire, in `/graview/state` and `/graview/since`, and in a seat's view of the log may now carry `publishedThrough`, where the op it stands for is a publish. No other field of a withheld op changes, and no op a seat was not served before is served to it.
