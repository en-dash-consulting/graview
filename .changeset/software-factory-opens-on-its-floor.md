---
"@graview/core": patch
---

The Software Factory starter opens on its floor: a worker view of the home that draws the loop as a factory line, with open requests in the hopper, a crate per feature at its stage, the release being drafted on the truck and the releases already out on a board, every piece of it a link to its record. Its examples grow to an imaginary notes product with two dozen requests, a dozen features at every stage, five releases, briefs and job runs, so the floor and the lists have something to show.

A project made from a template now draws the worker views the template came with: `graview create` registers each one from `views/` in `src/ui/views.tsx` (a home view becomes the page the app opens on), and the project's `check` script runs each with `graview view check`. An add-on may say what a starter's view reads once it is taken (`views` in `add-on.json`); `workers` tells the floor to read its leases, and a robot stands lit at each crate a worker holds.

Compatibility: a project made from a template with worker views gains `src/raw.d.ts` and a longer `check` script; one made without a template is written as before. An add-on file may carry `views`, which `graview add-on` applies to `views/<name>.manifest.json` where that file exists.

On a narrow screen the floor shows half the line at a time, at a size its crates can be pressed at: from building on to the truck first, and the start of the line a press away, with no sideways scroll. A station's callout is a link to its list, narrowed, and a callout with nothing to count fades out rather than saying zero.
