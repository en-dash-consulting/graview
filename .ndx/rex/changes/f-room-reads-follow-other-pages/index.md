---
id: "4c3a072d-45e3-4dc9-8150-284f829d6d87"
type: "change"
title: "Where a person has read up to in a room follows them to a page already open"
slug: "f-room-reads-follow-other-pages"
intent: "From HQ feature:f-room-reads-follow-other-pages (asked by iOS in brief:b-ios-2026-12-16-room-reads). The room markers were read from the host's viewerState once, when a page made its store, so a page left open (the iOS app across a switch, a browser tab) showed a room unread after the person read it on another device. The markers are read again when the page is shown again (visibilitychange to visible, pageshow, focus) and when the browser is back online, merged forward as the first read is, one read for the several events a show fires, and the listeners removed when the store is disposed or its last listener leaves. The live socket carries no viewer state and the page is handed no word of a served store's reconnect (a remote's onStatus reaches no page), so no protocol is added: a socket that drops while the network stays up is heard at the next show."
acceptanceCriteria:
  - "A room read in one store, through the host's viewerState, shows read in a second store already open within one show event, with no reload (test)"
  - "A marker never moves backward: a later mark made on this page stands over an earlier one the host answers (test)"
  - "The several events of one show read the markers once, a show soon after a read answered reads again, and a hidden page reads nothing (test)"
  - "The page's listeners are removed when the store is disposed and when its last listener leaves (test)"
priority: "high"
tags:
  - "pages"
  - "chat"
  - "hq:feature:f-room-reads-follow-other-pages"
source: "Graview HQ feature:f-room-reads-follow-other-pages"
---
