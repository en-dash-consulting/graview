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

A host hands the forms in as `forms: { href?, submit?, declared? }` (`HostForms`) on `mount`, `<Embed>`, `GraviewProvider` and the pages, and `hostForms` on `mountGuestView` and `mountWorkerView`; `remoteForms({ url })` from `@graview/ship/browser` sends them to a served store, which takes them at `POST /graview/forms/<name>` where `createStoreHandler({ forms })` says so: `true`, or a function asked of each form that may also answer `{ retryAfter }`. `graview serve` and `graview preview` do. An answer is sent as `application/json` and counts as whoever sent it: `limit` and `admit` are asked of it with the asking seat, and a host with no `limit` takes 30 a minute from one seat and 120 from everybody signed out together. Too many is a 429 as `/graview/ops` says one, `{ error, busy: true, retryAfter }` in milliseconds beside `Retry-After`. Both servers keep the view a change came through in the log (`view:<name>`).

An address is shown to the person, in the host's own dialog, before it is opened, unless the log says another person of the app's wrote it: one the viewer wrote, a view wrote, a visitor sent or a seed holds is shown each time. So is anything a press in a view's first five seconds asks for. What is longer than 200,000 characters is refused rather than shown. A hosted page carries 0.5 KB more up front.

Security and reliability fixes.

Compatibility: an act from a view takes plain values alone (objects, lists, text, numbers, yes or no, and nothing), at most 200,000 of them and 12 million characters; a date or a list of bytes in its arguments is refused as `malformed`. `createStoreHandler` and `serveStore` record the view a change came through (`via: "view:<name>"`) where `viaClaimed` is unsaid; a host that gives its own should keep `view:` names. The guest protocol stays 1 and the changes to it are additive. The hello may carry `asks`, what the host does; a client answers `unsupported` at once where an older host's does not; an older guest is sent nothing new. A manifest takes `height`, `files` and `forms`, each optional. The wire gains `/graview/forms`, which takes no answer unless the host's `forms` says it does.
