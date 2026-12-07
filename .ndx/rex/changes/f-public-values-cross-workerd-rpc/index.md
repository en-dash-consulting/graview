---
id: "ae985f66-9e63-47a8-ba63-fbca27e60910"
type: "change"
title: "What core and the hub hand a host is plain data that crosses a Workers RPC call"
slug: "f-public-values-cross-workerd-rpc"
intent: "From HQ feature:f-public-values-cross-workerd-rpc (Cloud, 2026-12-06, on taking 0.2.30). 0.2.30's name tables are null-prototype objects (nameTable, Object.create(null)), and they reach values core and the hub return to a host; a Workers Durable Object RPC call cannot copy such an object (DataCloneError: Could not serialize object of type Object). It broke the hub's answerFacts counts coming back from an app room, and documents from editDocument and compile passed to room.reload; Cloud copies them plain at the call meanwhile. Asked: every value a public API returns (a document, a compiled app's data, answerFacts, a shape) is plain data with Object.prototype, own-property reads kept inside; a test that round-trips each through v8 serialize with kinds named constructor and toString; a changelog line for 0.2.30's hosts."
acceptanceCriteria:
  - "editDocument's document, compileDocument's output, a compiled app's data, answerFacts and shapeSeenBy each survive v8.serialize/deserialize unchanged for an app with kinds, fields and roles named constructor, toString and hasOwnProperty (unit test)"
  - "No value a public API returns carries an object whose prototype is null (unit test walks each)"
  - "Lookups by name stay own-property only: the 0.2.30 tests names-like-object-members-are-ordinary-names and kinds-named-like-object-members-work-in-the-hub still pass"
priority: "high"
tags:
  - "core"
  - "hub"
  - "cloud"
  - "hq:feature:f-public-values-cross-workerd-rpc"
source: "Graview HQ feature:f-public-values-cross-workerd-rpc"
---
