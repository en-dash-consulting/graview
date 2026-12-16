---
id: "dc3cc2bc-f68f-4fe5-b7b8-628c3d1793cc"
type: "change"
title: "graview migrate brings a project up to the framework's current shapes"
slug: "f-graview-migrate"
intent: "From HQ feature:f-graview-migrate: format 2 (0.3.0) upgrades a stored document in memory on every compile, but nothing rewrites an app.json on disk, and a defineApp in TypeScript is changed by hand from a changeset. graview migrate is the standing way a project is brought up to date after an upgrade: a registry in core that each breaking release adds one entry to, JSON declarations rewritten in place and idempotently, each change it cannot make safely in code named at its line with the text to write, and graview doctor and graview check saying when one is due. A declaration migration, kept apart from the stored-graph migrations (planMigration, @graview/ship)."
acceptanceCriteria:
  - "graview migrate rewrites each example app's format-1 declaration (todo, rota, seedbed) into what the example declares now, but for the of a picture's bindings already name (test)"
  - "A second run changes nothing; --check fails on a format-1 project and passes after; --dry-run writes nothing (test)"
  - "A defineApp in format-1 shapes and a module handing hostActions or appMenu are named file by file with the exact text to write (test)"
  - "graview doctor and graview check say when a migration is due and name the command; the help and the docs list it (test)"
  - "A migration is added by one entry in the registry, and every step of the document format has one (test)"
priority: "high"
tags:
  - "graview"
  - "core"
  - "cli"
  - "hq:feature:f-graview-migrate"
source: "Graview HQ feature:f-graview-migrate"
---
