---
"@graview/core": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/guest": patch
"@graview/embed": patch
"@graview/skills": patch
---

Talk remembers the way a reply went, a field is never under 16px under a finger, and a brand lends its views a web font the host serves by its family alone.

Since 0.2.29 Talk's composer opens a new message on the way the person last sent by, but only a new message updated it: a reply inside a conversation did not, so after answering the household the next new message still opened on the owners. Now whatever was sent last, a new message or a reply, is the way the composer opens on next time a new message is begun. A conversation open still presses its own, and typing still never moves it. Held by `talk-sends-where-the-person-put-it-and-only-suggests-a-guess` in the pages' unit tests.

iOS Safari zooms the page in when a field whose text is under 16px takes the keyboard, and leaves it zoomed; in an app's Find field that pushed the fixed Page · Nearby · Map row up the screen. Every field the framework draws (Find, a list's filter, an act's form, Talk's composer, an inline edit, the studio's) is now at least 16px on a touch screen, by one rule in the theme's sheet (`themeCss`, `themeBaseCss`) under `(pointer: coarse)`, and a field a worker view draws is held to the same floor in its region's sheet. Under a mouse nothing moves. Held by the viewport harness's `aFieldUnderAFingerIsNeverUnder16px` (an iPhone in WebKit) and `aFieldUnderAMouseKeepsItsSize` (a desk, each field measured with the floor and without it).

`brand.views.fonts` takes a face named by its family alone, `{ "family": "Merriweather" }`, where it is one of the web fonts the host serves: the faces a document may name (`DOCUMENT_FONTS`), Graview's own (Montserrat), and the host's own (`compileDocument(…, { fonts })`, the edit's `fonts`). It failed the schema before, since a face had to name a file. The embed fetches it with the brand's own faces (`familiesOf`, `fontsLink`), so a view's stylesheet names it as any face in the page; the view's host lends no file for it, and a frame, handed only a face's bytes, is told it is not lent. A src that names a served family rather than a file is said so, with the family-alone form. A file the app uploaded (`/graview/assets/<sha256>.woff2`) is lent as before. Held by `a-brand-lends-its-views-faces-it-declares` (core), `a-view-draws-in-a-web-font-its-host-serves-named-by-family-alone` (guest) and the embed's unit tests.

A view's own `data:` face within its 50 KB is still loaded by default; a host that draws none (`ownFaces: false`) refuses each as `view-font-face-host`, and that refusal now says it is the host's choice, a `data:` font included, and how to lend the face instead: its file uploaded, or a served web font by its family alone. The view-drawing skill says the same. Held by `a-host-that-draws-no-view-face-says-what-the-skill-says`.

Compatibility: additive on the declaration: `BrandViewFont.src` is optional, and a face without one is a served web font (a document's `brand.views.fonts` and `set-brand`'s `views.fonts` take it). A behavior change on the page: on a coarse pointer a field's text computes at least 16px, so a field written smaller is drawn larger on a phone or a tablet; under a fine pointer nothing changes. Talk's composer opens a new message on the way a reply went. `viewFontAddress` on `@graview/guest` may answer `{ page: true }`. The words of `view-font-face-host` changed; its code did not. The wire, stored formats, ops and primitives, derived tool names and input schemas, and the check finding codes are unchanged. What Graview Cloud does: pass the web fonts it serves as `fonts` to `compileDocument` and the edit, so a view's face named by family alone is judged against them; nothing else.
