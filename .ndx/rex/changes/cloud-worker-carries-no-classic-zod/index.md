---
id: "c342bf74-da83-4e53-8f75-abc25aa03fe9"
type: "change"
title: "Cloud's worker carries no classic zod"
slug: "cloud-worker-carries-no-classic-zod"
intent: "The names Cloud's worker imports reach no classic zod schema, so its bundle leaves out classic zod's methods and JSON Schema writer, and is smaller to deploy and to compile on a cold start."
acceptanceCriteria:
  - "A template's shape is built with zod/mini and reads, refuses and says why as before (unit)"
  - "The names Cloud's worker imports carry none of classic zod (unit)"
  - "Cloud's worker's ceiling gives back what it no longer carries (budget raise file)"
priority: "high"
tags:
  - "core"
  - "performance"
  - "cloud"
  - "hq:feature:f-worker-carries-less-0-4-13"
source: "Graview HQ brief:b-cloud-2026-12-29-worker-size-0-4-12"
---
