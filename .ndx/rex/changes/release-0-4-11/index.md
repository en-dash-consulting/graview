---
id: "f02f247c-2762-40f7-9081-32a45a18782e"
type: "change"
title: "0.4.11: A large app moves onto a storage port and changes there in steps, a view reads a kind a page at a time, and every date reads the same on every machine"
slug: "release-0-4-11"
intent: "What the 0.4.11 batch (batch/0-4-11, #1183) carries: #1163 (a port's log trimmed below a horizon), #1164 (a port's format changes in steps, and a port's shape said from a declaration), #1167, #1170, #1174, #1176 and #1177 (a change to an app kept in a port, planned, applied, indexed and undone in steps: pieces 1 to 5 of f-port-migrations), #1172 (a fresh port filled from a checkpoint), #1168 and #1180 (a window answers only what its seat sees, and its cursor is one a page can hold: piece 1 of f-page-opens-on-windows), #1173 (a view reads a kind a page at a time), #1169, #1175 and #1178 (every date reads the same on every machine, and the port judges days in the app's zone), #1179 (an open menu survives the page arriving), #1181 (a port keeps far ends for every link), and the fixes made on the batch: E's far ends are built again on the path from format 4, a port of another shape is told to build again from the log first, and security and reliability fixes."
acceptanceCriteria:
  - "**A change to an app kept in a storage port runs in steps:** planned over the port with a preview, applied under held writes, its indexes built again, flipped in one batch, and the last one taken back while nobody has written since."
  - "**A port trims its log below a horizon** once the host's archive holds it."
  - "**A fresh port is filled from a checkpoint** and the ops after it."
  - "**A port in the format before this version's opens and builds its indexes in steps,** and `portShapeOf` and `comparePortShapes` say whether a port opens under another declaration."
  - "**A window answers only what its seat sees,** held to the app's limits, through `windowAskOf`, with a sealed cursor."
  - "**A view reads a kind a page at a time, as its seat sees it.**"
  - "**Every date reads the same on every machine,** on the app's own clock."
  - "**An app menu, the inbox or a panel open while the routed page arrives stays open.**"
  - "**Security and reliability fixes.**"
  - "**Every byte budget holds in fail mode on the batch.**"
shippedIn: "0.4.11"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.11"
---
