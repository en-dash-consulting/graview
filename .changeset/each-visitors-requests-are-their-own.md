---
"@graview/core": patch
"@graview/pages": patch
"@graview/react": patch
"@graview/tools": patch
"@graview/guest": patch
---

Security and reliability fixes for Talk's requests from signed-out visitors: each visitor's requests are kept as their own. A request a visitor sends the owners is kept under the one visitor the host names (`Principal.visitorKey`, an opaque value the host mints, such as a random cookie id), as `visitor~` and a digest of that key (`visitorAskerOf` on `@graview/core`). Each visitor is served their own conversations with the owners and the owners' answers in them, and the app's owners, the people who joined it, every one; a visitor edits, removes or answers only what they said. A shared seat that names no visitor is asked to sign in ("Sign in to send the owners a request.", `SIGN_IN_TO_ASK` on `@graview/core/rooms`). A visitor's conversations with the AI, their counts on a record and in the city, their seat turns and their entries in Activity read the same key. A page handed the whole graph reads who the reader is in talk with `talkSeatOf(principal)` and `askerSeenAs(seat)` on `@graview/core/rooms`, and `mayEdit` and `mayRemove` take that seat; `talkCountsOf` and `useTalkCounts` take the principal as an optional last argument. A store keeps what it served for a bounded number of visitors at once. Held by a unit test of the core (`each-signed-out-visitor-keeps-their-own-requests`).

Compatibility: the wire — unchanged in shape: a request to the owners from a shared seat with no `visitorKey` is refused `forbidden` in the words above. Stored formats — additive: a visitor's message keeps `asker` as `visitor~<digest>`, a value the field could already hold. Ops and primitives, derived tool names and input schemas, the declaration and check finding codes — unchanged. What Graview Cloud does: pass `visitorKey` on the shared seat for every signed-out visitor who may send the owners a request (it already does for advisory votes).
