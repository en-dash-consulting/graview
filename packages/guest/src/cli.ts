// What only a server serves a seat through (`@graview/core/serving`): every store this opens or serves can serve every seat.
import "@graview/core/serving";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type Principal } from "@graview/core";
import { loadApp } from "@graview/core/cli";
import { readSnapshot } from "@graview/core/snapshot";
import type { FrameViewManifest, WorkerViewManifest } from "./host/manifest.js";
import { frameCheckText, frameViewCheck } from "./frame-check.js";
import { PUSH_USAGE, pushView } from "./push.js";
import { HEADLESS_THEME, runWorkerViewHeadless } from "./headless/index.js";
import { nodeIsolate } from "./headless/node.js";
import { plainNode } from "./host/session.js";
import { hereRefusal } from "./here.js";
import type { ViewAudit } from "./audit/rules.js";

/**
 * `graview view check` — run a worker view once, headless, and say what it
 * drew (FR-95).
 *
 * The view's source, its manifest, the app it is for and, given one, a seed
 * to run it over, seated as one member: it runs in a worker thread's fresh
 * context with no network (`@graview/guest/headless/node`) and the command
 * prints what it drew in the words `graview describe` says a place in, or
 * why it will not do. Exit 0 when it drew, 1 when it will not do.
 *
 * Reached through the `graview` command line, which dispatches here; this
 * package ships no bin of its own.
 */

export const VIEW_USAGE = `  graview view check <view.js> --app <app> --manifest <manifest.json>
                     [--shared <shared.js>] [--seed <file>] [--record <id>]
                     [--as <id>] [--roles a,b]
                     [--width <px>] [--press <selector> [--type name=value]…]
                     [--here <place>]
                     [--audit [--browser]] [--no-presses] [--json]
                     [--seats [owner,<role>,visitor]] [--standing]
                     [--kept <kept.js> [--kept-manifest <manifest.json>]]
      run a worker view once, headless, with no network, seated as one
      member (the system, unless --as or --roles say who), and say what it
      drew, or why it will not do; --shared runs the app's shared view
      script (views/_shared.js) first, as every view of the app runs it, and
      judges it as a view's source, naming it in what it says; a view of one record is run over the
      record --record names, or the first of its kind the seat sees;
      --press presses what the selector matches and says what the host
      would do — the link it follows, the act it asks for and whether the
      seat may — with --type's words typed into the fields they name;
      --here runs it at a place of its own (graview.here: a tab, an open
      record), as a link somebody copied hands it in props.here;
      every control it drew is pressed too, as the host would take each
      press, and one that goes nowhere, throws or is refused fails the
      check with what came of it (--no-presses leaves them unpressed);
      --audit holds what it drew to the accessibility rules a drawing alone
      can be held to (@graview/guest/audit: keyboard, role, name, toggle
      state, nested controls, images, SVG, scroll boxes), says the rules
      that need a browser and did not run, and fails on a problem the view
      must fix; --browser lays what it drew out in Chromium, through the
      project's own Playwright, and runs every rule there — the ring the
      keyboard shows, text contrast, and Tab through the view and out;
      --seats runs it once as each seat the app's policy names — the owner
      (--as and --roles, else the system), each role as a person holding it
      alone, and a visitor where the app has one — or the ones it lists,
      and says for each whether it drew, fell back or was stopped, and what
      it reads that the seat is not handed; it fails where a seat is stopped
      or falls back for anything but having nothing it reads in sight; what
      it says of each seat is for someone who may see as every seat — the
      app's owner — never for one of the seats; a check is of a view
      proposed, and refuses one that reads a relation whose far kind its
      manifest lacks: --standing judges a view already kept, which says it
      among its problems instead; --kept judges a revision of a kept view on
      the controls it adds or changes: a control that fails the same way in
      the kept version (its source, and its manifest where it differs) is
      said as KEPT, among the problems, and fails nothing
  graview view check <page.html> --app <app> --manifest <manifest.json> [--json]
      a frame view's page is not run: its manifest is judged as a host
      judges it, each call the page makes of its host (open, openForm,
      submitForm, file, onViewport) is made once on the seed's records and
      fails the check where the host would refuse it, and each face the app
      lends its views by family alone is warned of, since a frame is handed
      only a face's file
${PUSH_USAGE}`;

function flag(argv: readonly string[], name: string): string | undefined {
  const at = argv.indexOf(name);
  return at === -1 ? undefined : argv[at + 1];
}

const readJson = (file: string): unknown => JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));

/** The whole check of a frame view, for a host that keeps one pushed to it: what `graview` hands `serve` and `preview` (`@graview/ship`'s `FrameViewDoor.check`). */
export { frameViewCheck } from "./frame-check.js";

export async function view(argv: readonly string[]): Promise<number> {
  const [command, file] = argv;
  if (command === "push" && argv.length > 1 && !argv.includes("--help")) return pushView(argv.slice(1));
  if (command !== "check" || !file || file.startsWith("--")) {
    process.stdout.write(`graview view — a view of your own, checked where it can reach nothing and put on an app\n\n${VIEW_USAGE}`);
    return command === undefined || command === "help" || command === "--help" ? 0 : 1;
  }
  const appAt = flag(argv, "--app");
  const manifestAt = flag(argv, "--manifest");
  if (!appAt || !manifestAt) {
    process.stderr.write(`graview view check needs --app and --manifest.\n\n${VIEW_USAGE}`);
    return 1;
  }
  const app = await loadApp(appAt);
  const seedAt = flag(argv, "--seed");
  const store = new Store<AnySchema>({
    schema: app.schema as AnySchema,
    mutations: (app.mutations ?? []) as never,
    ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}), ...(app.tidying ? { tidying: app.tidying } : {}),
    // Either snapshot format, as `serve --seed` reads it.
    ...(seedAt ? { snapshot: readSnapshot(readFileSync(resolve(process.cwd(), seedAt), "utf8")).snapshot as never } : {}),
  });
  const roles = (flag(argv, "--roles") ?? "").split(",").map((role) => role.trim()).filter(Boolean);
  const as = flag(argv, "--as");
  const principal: Principal = as || roles.length > 0 ? { kind: "human", id: as ?? "graview-view-check", ...(roles.length > 0 ? { roles } : {}) } : { kind: "system", id: "graview-view-check" };
  const width = flag(argv, "--width");
  /* Every rule, in a browser (0.1.48): the rules that need a page laid out, and Tab pressed. */
  const inBrowser = argv.includes("--browser");
  const auditing = argv.includes("--audit") || inBrowser;
  /* A press to check (0.1.45): what the selector matches, with the words the person typed by field name. */
  const pressAt = flag(argv, "--press");
  /* Where in itself it stands (graview.here), as an address would hand it on arrival. */
  const here = flag(argv, "--here");
  const notAPlace = here === undefined ? undefined : hereRefusal(here);
  if (notAPlace !== undefined) {
    process.stderr.write(`graview view check --here: ${notAPlace}\n`);
    return 1;
  }
  const typed = Object.fromEntries(argv.flatMap((one, at) => (one === "--type" && argv[at + 1]?.includes("=") ? [[argv[at + 1]!.slice(0, argv[at + 1]!.indexOf("=")), argv[at + 1]!.slice(argv[at + 1]!.indexOf("=") + 1)]] : [])));
  /* A frame view's page (HQ f-view-served-font-weights-and-frames): not run here, its manifest judged and the faces it will not be lent said. */
  if (/\.html?$/i.test(file)) {
    const page = readFileSync(resolve(process.cwd(), file), "utf8");
    const frame = readJson(manifestAt) as FrameViewManifest;
    const said = frameViewCheck(frame, { schema: store.schema, ...(app.policy ? { policy: app.policy } : {}), forms: app.forms ?? {} }, app.brand?.views?.fonts, page);
    /* What its page asks its host to do (HQ feature:f-frame-view-window-open-form-file): each call made once here, on the seed's records. */
    const { checkFrameAsks, frameAsksText } = await import("./headless/frame-asks.js");
    const asks = said.problems.length === 0 ? await checkFrameAsks({ app: app as never, store, principal, manifest: frame, page }) : [];
    if (argv.includes("--json")) process.stdout.write(`${JSON.stringify({ ...said, asks }, null, 2)}\n`);
    else process.stdout.write(`${file} is a frame view's page: its manifest is judged, and it is not run here${asks.length > 0 ? ", but for what it asks its host to do" : ""}.\n${frameCheckText(said)}${frameAsksText(asks)}`);
    return said.problems.length === 0 && asks.every((one) => one.ok) ? 0 : 1;
  }
  const manifest = readJson(manifestAt) as WorkerViewManifest;
  /* The app's shared view script (HQ feature:f-views-share-derived-logic): run first, as the page runs it. */
  const sharedAt = flag(argv, "--shared");
  const shared = sharedAt ? { shared: readFileSync(resolve(process.cwd(), sharedAt), "utf8") } : {};
  /* The version kept before this one (HQ f-view-select-prefill): what failed there already is said, not failed. */
  const keptAt = flag(argv, "--kept");
  const keptManifestAt = flag(argv, "--kept-manifest");
  const kept = keptAt ? { kept: { source: readFileSync(resolve(process.cwd(), keptAt), "utf8"), ...(keptManifestAt ? { manifest: readJson(keptManifestAt) as WorkerViewManifest } : {}) } } : {};
  /* As each seat (Roadmap f-view-check-draws-for-each-seat): the policy's, or the ones named. */
  if (argv.includes("--seats")) {
    const { runWorkerViewForEachSeat, seatsOfPolicy } = await import("./headless/seats.js");
    const listed = flag(argv, "--seats");
    const wanted = listed && !listed.startsWith("--") ? listed.split(",").map((one) => one.trim()).filter(Boolean) : undefined;
    const every = seatsOfPolicy(app.policy, principal);
    const unknown = (wanted ?? []).filter((name) => !every.some((seat) => seat.name === name));
    if (unknown.length > 0) {
      process.stderr.write(`graview view check --seats: ${unknown.map((one) => `"${one}"`).join(", ")} is no seat of this app; its seats are ${every.map((seat) => seat.name).join(", ")}.\n`);
      return 1;
    }
    const checked = await runWorkerViewForEachSeat({
      store,
      app: app as never,
      ...(argv.includes("--standing") ? { standing: true } : {}),
      manifest,
      owner: principal,
      ...(wanted ? { seats: every.filter((seat) => wanted.includes(seat.name)) } : {}),
      source: readFileSync(resolve(process.cwd(), file), "utf8"),
      ...shared,
      run: nodeIsolate(),
      places: (app.views?.places?.() ?? []).filter((place, at, all) => all.findIndex((other) => other.as === place.as) === at).map((place) => ({ as: place.as, title: place.title, kind: place.kind })),
      views: [],
      ...(app.brand?.views ? { brand: { views: app.brand.views } } : {}),
      ...(width ? { width: Number(width) } : {}),
      ...(argv.includes("--no-presses") ? {} : { presses: (await import("./headless/presses.js")).checkPresses }),
      ...kept,
    });
    if (argv.includes("--json")) process.stdout.write(`${JSON.stringify({ ok: checked.ok, seats: checked.seats.map(({ result: _result, ...seat }) => seat) }, null, 2)}\n`);
    else process.stdout.write(checked.text);
    return checked.ok ? 0 : 1;
  }
  /* A view of one record is run over one (W-242): the one --record names, or the first of its kind the seat sees. */
  let over = "";
  let input: { readonly node: { readonly id: string } } | undefined;
  if (manifest.cardinality === "one" && typeof manifest.attach === "string" && manifest.attach !== "home") {
    const seen = store.seenBy(principal).graph;
    const named = flag(argv, "--record");
    const record = named !== undefined ? seen.getNode(named) : seen.nodesOfKind(manifest.attach as never)[0];
    if (named !== undefined && (!record || record.kind !== manifest.attach)) {
      process.stdout.write(`${file} was not run: ${named} is no ${manifest.attach} the seat sees.\n`);
      return 1;
    }
    if (record) {
      input = { node: { id: record.id } };
      const label = plainNode(store, record).label;
      over = `over "${label}" (${record.id})${named === undefined ? `, the first ${manifest.attach} the seat sees; --record <id> names another` : ""}\n`;
    } else over = `over no ${manifest.attach}: the seat sees none\n`;
  }
  const result = await runWorkerViewHeadless({
    store,
    app: app as never,
    /* A view already kept (HQ f-view-check-refuses-unread-relation-kind): a relation it reads without its far kind is said, not refused. */
    ...(argv.includes("--standing") ? { standing: true } : {}),
    principal,
    manifest,
    ...(input ? { input } : {}),
    source: readFileSync(resolve(process.cwd(), file), "utf8"),
    ...shared,
    run: nodeIsolate(),
    // Each slug once: a picture over several kinds is one place to a view.
    places: (app.views?.places?.() ?? []).filter((place, at, all) => all.findIndex((other) => other.as === place.as) === at).map((place) => ({ as: place.as, title: place.title, kind: place.kind })),
    // The app's registered views' places are its places above: there is no host here keeping others, so a name none of them is goes nowhere.
    views: [],
    /* Dressed as the app dresses every view (Roadmap f-app-wide-view-theme), so what the browser audits is what a page draws. */
    ...(app.brand?.views ? { brand: { views: app.brand.views } } : {}),
    ...(width ? { width: Number(width) } : {}),
    ...(pressAt ? { press: { selector: pressAt, typed } } : {}),
    ...(here ? { here } : {}),
    ...(auditing ? { audit: true } : {}),
    ...(inBrowser ? { drawing: true } : {}),
    /* Every control, pressed (Roadmap f-views-work-end-to-end): a view whose Save does nothing is not one to keep. */
    ...(argv.includes("--no-presses") ? {} : { presses: (await import("./headless/presses.js")).checkPresses }),
    ...kept,
  });
  let audit = result.ok ? result.audit : undefined;
  if (inBrowser && result.ok && result.drawing) {
    const { auditInBrowser, BrowserMissing, loadPlaywright } = await import("./audit/browser.js");
    const { markupOf } = await import("./headless/serialize.js");
    const mark = "data-graview-audit-clicked";
    try {
      const { AUDIT_PAGE_SCRIPT } = await import("./audit/page.generated.js");
      /* Its stylesheets as the host draws them (`result.css`): judged by the run, the app's own for every view first. */
      const measured = await auditInBrowser(
        { markup: markupOf(result.drawing.root, new Set(result.drawing.clicked), mark), clicked: `[${mark}]`, css: result.css, title: manifest.title ?? manifest.name },
        { playwright: await loadPlaywright(), script: AUDIT_PAGE_SCRIPT, theme: HEADLESS_THEME, ...(width ? { width: Number(width) } : {}) },
      );
      /* The run found the view over its pictures budget, which no browser measures: carried on (Graview HQ f-view-pictures-under-budget). */
      const pictures = result.audit?.pictures;
      audit = pictures ? { ...measured, pictures } : measured;
    } catch (error) {
      if (!(error instanceof BrowserMissing)) throw error;
      process.stderr.write(`${error.message}\n`);
      return 1;
    }
  }
  /* The view's to fix: a problem the framework fixes on a page is said, and fails nothing. */
  const owed = audit ? audit.problems.filter((one) => !one.automatic) : [];
  if (argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify(result.ok ? { ...result.description, ...(result.pressed ? { pressed: result.pressed } : {}), ...(result.presses ? { presses: result.presses } : {}), ...(audit ? { audit } : {}) } : { reason: result.reason, detail: result.detail }, null, 2)}\n`);
    return result.ok && owed.length === 0 && result.presses?.ok !== false ? 0 : 1;
  }
  if (!result.ok) {
    process.stdout.write(`${file} will not do (${result.reason}): ${result.detail}\n`);
    return 1;
  }
  process.stdout.write(`${over}${result.description.text}\n${result.pressed ? `\n${result.pressed.says}\n` : ""}${result.presses ? `\n${result.presses.text}` : ""}${audit ? `\n${auditText(audit)}` : ""}`);
  return owed.length === 0 && result.presses?.ok !== false ? 0 : 1;
}

/** An audit in words: the rules it ran and did not, then each problem with its fix. */
export function auditText(audit: ViewAudit): string {
  const lines = [`Accessibility: ${audit.problems.length === 0 ? "no problems" : `${audit.problems.length} problem${audit.problems.length === 1 ? "" : "s"}`} under ${audit.ran.join(", ")}${audit.skipped.length === 0 ? " — every rule" : ""}.`];
  for (const skipped of audit.skipped) lines.push(`  Not run: ${skipped.rule} — ${skipped.why}`);
  for (const one of audit.problems) {
    lines.push(`  ${one.impact} · ${one.rule} (WCAG ${one.wcag}) at ${one.at}: ${one.says}`, `    Fix: ${one.fix}${one.automatic ? " (the framework's to fix)" : ""}`);
  }
  return `${lines.join("\n")}\n`;
}

