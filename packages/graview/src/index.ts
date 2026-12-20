import type { UniverseAnswerer } from "@graview/ship/runtime";
import type { LinkRefusalFor, ServeWith } from "@graview/ship/cli";
import type { AppPlaces } from "@graview/core/check";
import { fileURLToPath } from "node:url";
import { main as core, USAGE as CORE_USAGE } from "@graview/core/cli";

/**
 * `graview` — the one command line.
 *
 * The framework is `@graview/*`, the packages an app imports. This package
 * is the tool a person installs: `npx graview create my-app` from nothing,
 * or `graview check` from inside a project that has it as a devDependency.
 * It owns no logic. Every subcommand lives in the package whose concern it
 * is — the generator, the checker and `doctor` in core, `serve`,
 * `sync-seed`, `preview` and `shots` in ship, `mcp`, `apply`, `dream`, `learn` and `workflow` in tools,
 * `skills` in skills, `view` in guest, `hub` in hub — and this dispatches to it, so a
 * project made with `graview create` and one made by calling core's own
 * CLI are the same project. What it carries is the page `preview` serves,
 * built into `dist/preview/` at the framework's build, and the Graverse page
 * the hub serves (`@graview/graverse`, with `three` in its lazy drawing),
 * built into `dist/graverse/`: the tool's to ship, never a product's
 * runtime dependency's.
 *
 * `serve` and `skills` are imported when asked for, not before: `graview
 * check` should not load an HTTP server, and a bundler that ever sees this
 * file should not be asked to follow better-sqlite3.
 */
/**
 * THE UNIVERSE'S IN-APP END, handed to `serve` and `preview` (Graview HQ
 * feature:f-universe-catalog-and-find): `POST /graview/universe` answers one
 * question as the asking seat, so a local hub reads a store they hold
 * through them. Ship does not import the hub; the tool joins them.
 */
async function universeAnswerer(): Promise<UniverseAnswerer | undefined> {
  try {
    const { answerInApp } = await import("@graview/hub/runtime/in-app");
    return (store, app, seat, question) => answerInApp(store, app, seat, question as Parameters<typeof answerInApp>[3]);
  } catch {
    // A checkout whose hub is not built still serves; it answers no universe question.
    return undefined;
  }
}

/**
 * WHERE THE APPS ON THIS MACHINE LIVE, as the local hub's registry says
 * (Graview HQ feature:f-any-record-reference): handed to `check`, which
 * refuses a shared app's relation to a personal one, and to `serve` and
 * `preview`, whose store refuses a value that links one. Core and ship
 * read no registry; the tool joins them, as with the universe.
 */
async function placesOf(): Promise<((entry: string) => AppPlaces | undefined) | undefined> {
  try {
    const { appPlacesFor } = await import("@graview/hub/places");
    return (entry) => appPlacesFor(entry);
  } catch {
    return undefined;
  }
}

/**
 * A FRAME VIEW'S WHOLE CHECK, handed to `serve` and `preview` (HQ
 * feature:f-frame-view-delivered-whole), so a view pushed to either is
 * judged there as `graview view check` judges it. Ship does not import
 * guest; the tool joins them.
 */
async function frameViews(): Promise<{ readonly frameViewCheck: NonNullable<ServeWith["frameViewCheck"]> }> {
  const { frameViewCheck } = await import("@graview/guest/cli");
  return { frameViewCheck: (manifest, store, fonts, page) => frameViewCheck(manifest as Parameters<typeof frameViewCheck>[0], store, fonts, page) };
}

async function linkRefusalFor(): Promise<LinkRefusalFor | undefined> {
  const places = await placesOf();
  if (!places) return undefined;
  const { personalLinkRefusal } = await import("@graview/core/check");
  return (entry) => {
    const placed = places(entry);
    return placed ? personalLinkRefusal(placed) : undefined;
  };
}

export async function main(given: readonly string[]): Promise<number> {
  // `pnpm graview -- create …` hands the separator on; it is the package manager's, not a command.
  const argv = given[0] === "--" ? given.slice(1) : given;
  const [command, ...rest] = argv;
  if (command === "serve") {
    const { serve } = await import("@graview/ship/cli");
    const universe = await universeAnswerer();
    const refusal = await linkRefusalFor();
    // What search and AI are answered rides beside the page too (`@graview/pages/found`, bundled with core left out), so the tool depends on no face to write it.
    // Built by `pnpm build`'s last step: without it, serve answers what it always did, and nothing for search.
    const answerFound = await import(new URL("./found/found.js", import.meta.url).href).then(
      (module: { answerFound?: NonNullable<Parameters<typeof serve>[1]>["found"] }) => module.answerFound,
      () => undefined,
    );
    return serve(rest, { ...(await frameViews()), ...(universe ? { universe } : {}), ...(refusal ? { linkRefusalFor: refusal } : {}), ...(answerFound ? { found: answerFound } : {}) });
  }
  if (command === "preview" || command === "shots") {
    // The page they serve is built into this package (`dist/preview/`, by scripts/build-preview-page.mjs): it is the tool's to carry, not a product's dependency's.
    const { preview, shots } = await import("@graview/ship/cli");
    const page = fileURLToPath(new URL("./preview/", import.meta.url));
    // The opening screen's renderer rides beside the page (`@graview/pages/splash`, bundled there), so the tool depends on no face to draw it.
    const { splashHtml, splashPage } = (await import(new URL("./preview/splash.js", import.meta.url).href)) as { splashHtml: NonNullable<Parameters<typeof preview>[1]["splash"]>; splashPage: NonNullable<Parameters<typeof preview>[1]["splashPage"]> };
    if (command === "shots") return shots(rest, { page, splash: splashHtml, splashPage });
    const universe = await universeAnswerer();
    const refusal = await linkRefusalFor();
    return preview(rest, { ...(await frameViews()), page, splash: splashHtml, splashPage, ...(universe ? { universe } : {}), ...(refusal ? { linkRefusalFor: refusal } : {}) });
  }
  if (command === "sync-seed") {
    const { syncSeed } = await import("@graview/ship/cli");
    return syncSeed(rest);
  }
  if (command === "mcp" || command === "apply" || command === "dream" || command === "learn" || command === "workflow") {
    const { mcp, apply, dream, learn, workflow } = await import("@graview/tools/cli");
    return command === "mcp" ? mcp(rest) : command === "apply" ? apply(rest) : command === "dream" ? dream(rest) : command === "workflow" ? workflow(rest) : learn(rest);
  }
  if (command === "skills") {
    const { skills } = await import("@graview/skills/cli");
    return skills(rest);
  }
  if (command === "hub") {
    // The local hub (FR-242): it serves an app nobody else holds with the same page preview does, and the Graverse page at its own address (FR-245), both of which this package carries.
    const { hub } = await import("@graview/hub/cli");
    return hub(rest, { preview: fileURLToPath(new URL("./preview/", import.meta.url)), graverse: fileURLToPath(new URL("./graverse/", import.meta.url)) });
  }
  if (command === "view") {
    const { view } = await import("@graview/guest/cli");
    return view(rest);
  }
  if (!command || command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(await usage());
    return 0;
  }
  // `check` is told where apps live, so a shared app's relation to a personal one is said (`linked-personal`).
  const places = command === "check" ? await placesOf() : undefined;
  return core([...argv], places ? { places } : {});
}

/** Core's usage, then the subcommands the other packages contribute. */
async function usage(): Promise<string> {
  const { SERVE_USAGE } = await import("@graview/ship/cli");
  const { MCP_USAGE, DREAM_USAGE, LEARN_USAGE, WORKFLOW_USAGE } = await import("@graview/tools/cli");
  const { SKILLS_USAGE } = await import("@graview/skills/cli");
  const { VIEW_USAGE } = await import("@graview/guest/cli");
  const { HUB_USAGE } = await import("@graview/hub/cli");
  return `${CORE_USAGE}\n${SERVE_USAGE}\n${MCP_USAGE}\n${DREAM_USAGE}\n${WORKFLOW_USAGE}\n${LEARN_USAGE}\n${SKILLS_USAGE}\n${VIEW_USAGE}\n${HUB_USAGE}`;
}
