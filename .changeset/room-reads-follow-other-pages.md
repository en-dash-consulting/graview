---
"@graview/pages": patch
---

Where a person has read up to in each room now follows them to a page already open. The markers were read from the host's `viewerState` once, when the page first drew them, so a page left open (a phone's app across a switch, a browser tab) went on counting a room unread after its person read it on another device. They are now read again when the page is shown again and when the browser is back online, once for the several events a show fires, merged so a marker only ever moves forward; the page stops listening when nothing on it reads them.

Compatibility: no surface changes; a host's `viewerState.read("graview:rooms")` is called again each time a page that shows unread counts is shown or the browser is back online (once for the several events of one show), and when a part of the page that reads the counts appears after none was there.
