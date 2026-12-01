---
id: "5055b705-24fc-429f-9b35-a2bcebb7cee4"
type: "change"
title: "The hub names an app by its package, with a switch on the Graverse page to see every app by its folder instead"
slug: "f-hub-names-by-package-or-folder"
intent: "From HQ feature:f-hub-names-by-package-or-folder. Nick, 2026-12-01: \"package name, but maybe a little toggle on it to see by folder instead for all\". The address an app with no declared one gets stays its package name. The Graverse page (and its apps list) gets a small switch that shows every app by its folder name instead, for all apps at once, remembered on this machine; it changes what is shown, never an address. Two layouts a scan names wrongly today are named by their project: a declaration at pele-dot-wiki/src/footballer/data lands at @en-dash-consulting/data, and one at vafb-atlassian/automation-helper/graview lands at @endotech/graview."
acceptanceCriteria:
  - "folderAddress names a declaration nested under src/<word>/data by its project's package or folder, not by its own folder (unit test)"
  - "folderAddress names a declaration in a folder called graview by the folder above it, not graview (unit test)"
  - "The Graverse page's switch shows every app by its folder name and back, from the keyboard too, and is remembered after a reload; no address changes (harness claim on verify graverse)"
priority: "high"
tags:
  - "hub"
  - "graverse"
  - "hq:feature:f-hub-names-by-package-or-folder"
source: "Graview HQ feature:f-hub-names-by-package-or-folder"
---
