---
id: "7c205c80-f97b-4fe1-84d6-8347661cf208"
type: "change"
title: "0.2.27: An app that already has an act named like one Talk added in 0.2.25 compiles again: the framework's own acts now take a name no app can declare."
slug: "release-0-2-27"
intent: "What 0.2.27 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-framework-act-names-never-break-apps: #791; batch #792."
acceptanceCriteria:
  - "**Framework acts in their own form**: Talk's request status and hide are `graview:set-request-status` and `graview:hide-message`, a form an app's act can't take, so an app's own `set-request-status` or `hide-message` compiles and runs as its own. Every act the framework reserves from now on is named this way (`FRAMEWORK_ACT_PREFIX`, `isFrameworkActName`)."
  - "**Request status and hide are the owners' only**: the host's seat or the `owner` role; where the policy names no `owner` role, a role that may do everything (`ownerRolesOf`)."
shippedIn: "0.2.27"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.27"
---
