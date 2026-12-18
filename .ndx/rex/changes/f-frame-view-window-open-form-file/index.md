---
id: "0028a3ec-2abe-465d-ae6a-281004aea43e"
type: "change"
title: "A frame view is told the window it is seen through, and asks the host to open a record's address, send a visitor form and hand it a record's file"
slug: "f-frame-view-window-open-form-file"
intent: "From HQ feature:f-frame-view-window-open-form-file, four requests from a three.js site rebuilt on a host. (1) The window: the host frame session posts `viewport { top, height, width }` on scroll and resize, at most once a frame and only while the frame is in sight (`guest.onViewport`); a manifest `height: \"window\"` makes the frame exactly the visible area, scrolling inside itself, so native position: sticky pins. (2) `guest.open({ record, field })`: the host opens a url, email, phone or file held on a record the viewer can see, on a press; `guest.openForm(form)` opens the app's visitor form. (3) `guest.submitForm(form, values)`: a signed-out visitor sends a declared visitor form from inside a view, under the same limits and notice as the form's own page, answered ok or with a sentence; a worker view's `data-form` does the same. (4) `guest.file(recordId, field)`: the host hands a declared file (manifest `files: [\"kind.field\"]`) as a transferred ArrayBuffer, bounded like pictures. Code: packages/guest/src/protocol.ts (messages, unions, manifest fields), channel.ts, client.ts, client-script.ts and the generated client, host/frame.ts, host/session.ts, host/manifest.ts (checkFrameView), the open kit's press handling, a host hook @graview/pages and @graview/ship serve answer. Skills: graview-worker-view, graview-view-links, graview-visitor-forms."
acceptanceCriteria:
  - "A frame on a 7,000 px home, bleed full, hears viewport with the window's top and height as the page scrolls, no more than once a frame and none while off screen (harness)"
  - "A frame with height \"window\" is exactly the visible area and pins with native position: sticky (harness)"
  - "guest.open opens a url, mailto, tel or file held on a record the viewer can see, only from a press, and refuses any other field or record with a sentence (unit test and harness)"
  - "guest.submitForm from a signed-out visitor makes the same record the form's own page makes, under its limits, answered ok or with a sentence; a worker view's data-form does the same (unit test and harness)"
  - "guest.file hands a declared file's bytes and refuses an undeclared field or a record the viewer cannot see; graview check names a files entry that is no file field (unit test)"
  - "graview view check exercises each new call headless; changeset with a Compatibility line for the guest protocol"
priority: "high"
tags:
  - "guest"
  - "pages"
  - "ship"
  - "skills"
  - "hq:feature:f-frame-view-window-open-form-file"
source: "Graview HQ feature:f-frame-view-window-open-form-file, brief:b-framework-2026-12-18-frame-views-and-sites"
---
