---
"@graview/guest": patch
---

An error a worker view throws no longer shows up as the host page's own uncaught error. The host already says it, as the view's: it stops the view as `error` before it has drawn (`onFailure`), or as `start` before it is ready. WebKit and Firefox also raised the same error again on the page, where a host's own error reporting counted a view's fault as the page's. The host now marks the error as handled once it has said it.

Compatibility: unchanged for a host, apart from a worker view's uncaught error no longer reaching the host page's own `error` listeners in WebKit and Firefox; the wire, stored formats, ops and primitives, derived tool names and input schemas, the declaration and check finding codes are unchanged.
