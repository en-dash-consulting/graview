---
"@graview/skills": patch
---

`readSkills` names a skill directory that has no `SKILL.md` yet, instead of failing with the missing file's path.

Compatibility: nothing changes for a host; the error it throws on a half-made skill directory now says which directory and what to do.
