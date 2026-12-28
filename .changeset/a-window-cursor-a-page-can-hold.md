---
"@graview/core": patch
---

Security and reliability fixes to the windows a host opens through `windowAskOf` (`@graview/core/storage`): a window answers only what its seat sees. Every page that may go on now ends with a cursor, a page whose read stopped under its budget too, and the page hands it back as it is: `WindowPage.cursor` and an ask's `after` are text the host seals, not a `Cursor` object. A host passes the secret it seals with as `cursorKey` (at least 32 characters) with the store it seals for as `cursorScope`, so a cursor stays good on any door opened with the same key and scope, after a restart too, and on no other app's; where none is passed, the door draws its own. A cursor that is not one the door would hand this seat for this list is refused in the words a malformed ask is. `asOf`, on every answer, count and change a socket is told, is the socket's own count of the changes it was told, starting at 0.

Compatibility: changes a surface no host has shipped on yet. A host that handed a page `Cursor` objects hands back the sealed text instead, and reads `asOf` as the socket's count.
