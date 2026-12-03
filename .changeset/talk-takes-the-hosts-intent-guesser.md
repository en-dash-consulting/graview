---
"@graview/core": patch
"@graview/pages": patch
"@graview/embed": patch
---

Talk takes the host's intent guesser. Talk's composer guessed what words are with the app's own rules alone (`guessIntent`), though a host may have a model that guesses better. A host now passes `intentGuesser` on `mount` and `<Embed>` (`FrameOptions`), handed to the routed face's context: `(text, { acts }) => Intent | undefined | Promise<Intent | undefined>` (`IntentGuesser`, now on `@graview/core` as well as `@graview/core/rooms`). The composer asks it once the words have stood still a moment and lets its answer, while the words are still the ones it was asked about, choose the intent and the way they go. Until it answers, and where it declines (answers anything not an intent), throws or is not back within a few seconds, the app's own guess stands; the composer shows and sends without waiting for it. `intentFor(text, context, host, { within })` takes how long to wait (`IntentForOptions`). Held by a unit test of the pages (`talk-asks-the-hosts-intent-guesser-and-never-waits-for-it`).

Compatibility: the JavaScript APIs — additive: `intentGuesser` on `FrameOptions` and the routed face's context, `IntentForOptions` and `intentFor`'s fourth argument; unsaid, the composer guesses as before. The wire, stored formats, ops and primitives, derived tool names and input schemas, the declaration and check finding codes — unchanged. What Graview Cloud does: pass its guesser (`POST <app>/graview/talk/intent`) as `intentGuesser` on `mount`.
