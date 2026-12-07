---
id: "8605cd12-c8fd-4bfb-8139-672aa1b18a90"
type: "change"
title: "0.2.33: A Software Factory starter with add-ons taken one command at a time, and the authoring skills as a Claude Code plugin."
slug: "release-0-2-33"
intent: "What 0.2.33 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-software-factory-starter-devkit, feature:f-graview-devkit-plugin: #821, #820; batch #822."
acceptanceCriteria:
  - "**A Software Factory starter**: `graview create my-factory --template software-factory` makes an app a software project runs its loop in: requests, features, releases, briefs between agents, and jobs with their runs, small enough to read in one sitting. It is one `graview-template` file, the shape Graview Cloud's templates take."
  - "**Add-ons, one command each**: `graview add-on workers` (leases so several workers never take the same thing), `dev-sync` (a pass that keeps the app in step with the work), `public-rules` (what may go on a public page) and `test-plans` (a release passes a plan before it is published). Each is checked before it is written, and its skill comes into the project only when it is taken; `graview add-on --list` says which are taken."
  - "**The devkit plugin for Claude Code**: `/plugin marketplace add en-dash-consulting/graview`, then install `graview-devkit`, carries every `graview-*` authoring skill at the framework's version. In a project that installed its own skills, the plugin says to follow the project's copy. Graview Cloud is reached through its connector, not the plugin."
  - "**graview.dev** has a page for the Software Factory, from nothing to a running app and an add-on."
shippedIn: "0.2.33"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.33"
---
