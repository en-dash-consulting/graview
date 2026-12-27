---
"@graview/core": patch
"@graview/guest": patch
"@graview/pages": patch
"@graview/react": patch
"@graview/tools": patch
---

Security and reliability fixes for signed-out visitors' earlier conversations. A request to the owners or a conversation with the AI that a visitor began before visitors were named by names of their own is served, on every surface, and read as whose it is, under the name `visitorAskerOf` gives that visitor now (`servedAsker` on `@graview/core`), so each visitor keeps their own conversations and nothing kept is rewritten.

Compatibility: a host needs no migration. A message's `asker` is served as `servedAsker` says, whatever form it was kept in, and a conversation a visitor kept before this version is theirs again.
