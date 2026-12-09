---
"@graview/core": patch
"@graview/skills": patch
---

In the Software Factory starter, folding a request into a feature that has shipped puts that feature back to building, in the same act. A request about something already out used to leave the feature at shipped and the request flagged as still waiting, so people filed a duplicate feature to answer it. `fold-into` now sets the feature's stage with `setsOther` and `if(stage == 'shipped', 'building', stage)`; a feature that has not shipped keeps its stage. The rule that a published release's notes are true now flags a listed feature nobody has built yet (considering or planned), so the release that shipped a reopened feature is not called untrue. The starter's readme, the software factory skill and the dev-sync add-on say so.

Compatibility: unchanged for the five surfaces. A factory made from the starter before this keeps its own declaration; one made after it folds into a shipped feature as above.
