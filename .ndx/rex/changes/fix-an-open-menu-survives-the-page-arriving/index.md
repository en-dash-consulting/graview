---
id: "d203bf50-1983-4eab-b0ec-ba08da37679b"
type: "change"
title: "An open menu survives the page arriving"
slug: "fix-an-open-menu-survives-the-page-arriving"
intent: "A menu, the inbox or a dialog open while the routed page is still on its way stays open, its owner and its trigger saying so and the keyboard in it, once the page moves into the one face."
acceptanceCriteria:
  - "keepTopLayerAcross shows a popover, or a dialog shown modal, that stood open under a moved element again after the move, and leaves one closed before and one outside it as they were (unit)"
  - "keepTopLayerAcross says what it showed again (TOP_LAYER_KEPT), for useTopLayer to place it from where its anchor now stands, and closes a dialog it could not show modal again by its own close (unit)"
  - "keepTopLayerAcross tells what it could not show again (TOP_LAYER_LOST), and usePopover then closes it, its trigger aria-expanded false and the keyboard back on it (unit)"
  - "useTopLayer shows a pane again that a change to the page's tree left in the page and out of the top layer while its owner says open, with the keyboard back on what had it, and not once its owner has closed it (unit)"
  - "moveInto keeps an open menu open across the move, with the keyboard on the row it was on (unit)"
  - "The app menu opened while the one face's part is held back is open after it arrives, its mark aria-expanded, the keyboard in it, hung from the mark where the mark now stands, and Escape puts it away with the keyboard on the mark (one-face harness)"
  - "A harness that presses the bar after loading the routed page waits for data-graview-one-face-arriving to clear (scripts/lib/bar.mjs oneFaceArrived, playback's ready)"
priority: "high"
tags:
  - "react"
  - "pages"
  - "embed"
  - "harness"
source: "Measured in the playback harness: the app menu opened as the one face arrived lost its panel and the keyboard"
---
