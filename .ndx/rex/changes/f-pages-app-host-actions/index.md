---
id: "beff2680-2fde-41c2-aa5f-407b22b8a619"
type: "change"
title: "The one face carries a host's actions, so seedbed's garden can Start empty from /"
slug: "f-pages-app-host-actions"
intent: "From HQ feature:f-pages-app-host-actions, left from #769. Seedbed's Start empty and Load the example garden are host actions only the Scene face's profile menu carries; PagesApp's context takes no hostActions (packages/pages/src/page-shell.tsx). On the one face at / the garden has no button to empty it (?empty=1 still works). verify-rota's studio check and verify-remember's Start empty check still drive /scene/, not the root face."
acceptanceCriteria:
  - "PagesApp takes hostActions and draws them in the one face's menu (unit test)"
  - "Seedbed's / offers Start empty and Load the example garden, and each does what it says (harness claim)"
  - "verify-remember and verify-rota check them on the root face"
priority: "medium"
tags:
  - "pages"
  - "one-face"
  - "apps"
  - "hq:feature:f-pages-app-host-actions"
source: "Graview HQ feature:f-pages-app-host-actions"
---
