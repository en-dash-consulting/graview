# graview-product-ci

`graview-product-ci` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Keep a product on Graview honest in CI — tsc, graview check failing the build on errors, headless tests that make each rule fire and its repair resolve it, an accessibility run in both schemes, the browsers it holds to, and one Graview release everywhere (graview doctor) — and read what each step actually said rather than trusting a green badge.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## The CI a product on Graview needs

A product lives in its own repository (`graview-new-app`), and nothing in the framework's CI sees it. `graview create` writes a `verify` script — typecheck, test, build, check, in that order — and a workflow that runs it. This is what each step is for, and what to add as the product grows.

### What earns its place

Copy the shape from the framework's own `.github/workflows/ci.yml`, minus the packaging steps you do not need. What earns its place:

- **`tsc`** — an edge to an undeclared kind is a typecheck failure, so this catches a whole class before anything runs.
- **`graview check`** — everything `tsc` cannot see: a repair naming a mutation nobody registered, a lens role bound to a missing field, a role that may do nothing, a palette pair below AA. **Fail the build on errors.** Warnings are a judgment call; errors are not.
- **Headless tests** — the domain tier has no DOM in it. Test that your rules fire on graphs that break them and that their repairs resolve them; that is the test that catches a real regression.
- **An accessibility run, in BOTH schemes.** Copy `apps/todo/scripts/run-a11y.mjs`: the real accessibility tree through CDP, plus axe-core. A light palette that clears AA in the dark is what it catches.

### Supported browsers

Chromium, WebKit and Firefox, all verified (`pnpm engines`); the floor is `document.adoptedStyleSheets` (Safari 16.4+, Firefox 101+, Chromium 99+). The altitude morph rides `@property` and cuts cleanly where it is missing — write no fallback. `ai.onDevice` needs WebGPU or Chrome's Prompt API, else the seat says AI isn't available. The GPU is never a requirement.

### Then find out whether it worked

```sh
pnpm verify        # typecheck, tests, build, graview check
graview doctor     # one Graview release everywhere; React's pair; PATH from a checkout
```

Run the project's own `graview`, not `npx -y graview@<pin>`: inside a pnpm workspace holding the release, npx finds no bin. Then break it on purpose once: point an edge at an undeclared kind and see `tsc` fail; name a repair nobody registered and see `graview check` fail the job; and see the job red, not a warning in a log nobody reads.

### What the check cannot see

- Whether the tests test anything. A rule test that never builds a graph that breaks the rule passes forever; make each one fail first.
- Whether a warning matters. Errors fail the build; a warning is a judgment the product makes, and one ignored for months is a decision.
- A browser the run does not open. The accessibility run covers the engines it starts; a phone's own browser is seen only on a phone.

---

Keep a product on Graview honest in CI — tsc, graview check failing the build on errors, headless tests that make each rule fire and its repair resolve it, an accessibility run in both schemes, the browsers it holds to, and one Graview release everywhere (graview doctor) — and read what each step actually said rather than trusting a green badge.

The page: https://graview.dev/docs/skills/graview-product-ci.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
