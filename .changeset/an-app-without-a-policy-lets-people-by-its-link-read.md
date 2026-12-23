---
"@graview/core": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/skills": patch
"@graview/tools": patch
---

In an app that declares no permissions, people who came by its link can read and not act; members may do everything as before. The seat a host serves signed-out visitors as, a person signed in who is not a member, and an agent acting for either are offered no act, by the store or by an agent's tools (which are then the tools that read and vote), and an act, an undo or an import is refused in the words "sign in to do it" or "only the app's members may". Talk and a visitor's form keep their own doors. An app lets them act with a policy whose grant says `visitors: true`. `graview check` notes an app with no policy that its host serves by its link (`no-policy-visitors-read`), with the edit that adds that grant to a document, and the permissions and host-page skills say so. Security and reliability fixes.

Compatibility: breaking for a host that serves an app with no policy by its link — signed out, as one shared seat (`Principal.shared`), or signed in without being a member (`Principal.linkVisitor`). Those seats now read and run no act there, undo and import included; and in any app an agent acting for one that may run and propose no act is handed only the tools that read and vote; an app whose link visitors should act declares `{ grants: [{ roles: "*", mutations: "*", visitors: true }] }`. Members, the host's system and agents acting for a member are unchanged. The check code `no-policy-visitors-read` is new on `@graview/core`.
