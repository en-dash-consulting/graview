---
"@graview/core": patch
"@graview/guest": patch
"@graview/react": patch
"@graview/pages": patch
"@graview/embed": patch
"@graview/ship": patch
"graview": patch
"@graview/skills": patch
---

A frame view hears the window it is seen through, and asks its host to open a link, send a form and hand it a file (HQ feature:f-frame-view-window-open-form-file). `guest.onViewport(fn)` is told which part of the frame a person sees, once an animation frame at most and only while it is in sight, and a manifest's `height: "window"` makes a place or a home exactly the visible area, scrolling inside itself, so `position: sticky` pins. `guest.open({ record, field })` opens the link, email, phone or file a record holds and `guest.openForm(form)` the app's visitor form, from a person's press; `guest.submitForm(form, values)` sends that form from inside the view as its own page does, as does `<button data-form>` in a worker view; and `guest.file(record, field)` hands a declared file's bytes. The frame never names an address, its sandbox stays `allow-scripts` and its `connect-src 'none'`. `graview view check` makes each call a page makes of its host.

A host hands the forms in as `forms: { href?, submit?, declared? }` (`HostForms`) on `mount`, `<Embed>`, `GraviewProvider` and the pages, and `hostForms` on `mountGuestView` and `mountWorkerView`; `remoteForms({ url })` from `@graview/ship/browser` sends them to a served store, which takes them at `POST /graview/forms/<name>` where `createStoreHandler({ forms })` says so: `true`, or a function asked of each form that may also answer `{ retryAfter }`. `graview serve` and `graview preview` do.

Compatibility: the guest protocol stays 1 and the changes to it are additive. The hello may carry `asks`, what the host does; a client answers `unsupported` at once where an older host's does not; an older guest is sent nothing new. A manifest takes `height`, `files` and `forms`, each optional. The wire gains `/graview/forms`, which takes no answer unless the host's `forms` says it does.
