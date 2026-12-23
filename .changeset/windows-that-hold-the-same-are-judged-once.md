---
"@graview/core": patch
---

An app served through its storage port matches a commit against a hundred open windows in under a millisecond at a million records. Windows that hold the same state, such as one seat's windows of one list, share it: a commit judges that state once and tells each window under its own id. A commit reads each seat's person binding once, serves each written record once for each seat, and reads a page again once for each seat and list. Every window is still served as a fresh read serves it. A commit that binds a seat to a person, binds it to another or lets it go now reads every open window again. Where the app's sights read the clock, a window read at another instant is read again on the next commit, and `PortStore.followClock()` does the same between commits for a host to call on a timer.

Compatibility: additive. `PortStore` gains `followClock()`. A window's `WindowUpdate`s are the same, and the port's on-disk format does not change: a port written before opens as it is.
