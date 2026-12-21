import { facesNotLentToFrames, frameFaceFix, frameFaceNotLentSentence } from "../../css/frame-faces.js";
import { documentOf } from "../../document/to-document.js";
import { viewsHeld } from "../../document/sight-notices.js";
import { viewBraces, viewKeys } from "../../document/view-check.js";
import { validateViewSpecs } from "../../document/view-specs.js";
import type { AnySchema } from "../../schema/schema.js";
import type { HostView } from "../../views/types.js";
import type { CheckContext } from "./context.js";
import { itemsOf } from "../../view-items.js";

/**
 * VIEWS AS DATA, HELD TO THE DECLARATION (FR-03).
 *
 * A view spec names fields, relations and tones, and every one of those
 * names is a promise about the schema: a card that shows `{quote}` on a
 * kind with no quote draws "—" for ever, and `"tone": "green"` is a color
 * the kit does not have. The document path refuses both before it
 * compiles; a TypeScript declaration is asked the same questions here, in
 * the same words, at the same paths (`viewSpecs.<kind>.<slot>.<block>`).
 */
export function checkViewSpecs<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  // A home view and the views drawn from blocks are held to the same words (FR-81).
  const items = itemsOf(app);
  const blockViews = items.some((item) => item.draws === "blocks");
  if (!app.viewSpecs && app.home === undefined && !blockViews) return;
  const findings = validateViewSpecs(app.schema, app.viewSpecs, {
    ...(app.brand?.figures ? { figures: app.brand.figures } : {}),
    ...(app.home !== undefined ? { home: app.home } : {}),
    ...(blockViews ? { items } : {}),
  });
  // Braces in a block's plain words (FR-99); a document's are said by compileDocument, at its own paths.
  // And each block's key its own in its view, so a face claims one block by it.
  if (!documentOf(app)) findings.push(...viewBraces(app.viewSpecs, "viewSpecs", app.home, items), ...viewKeys(app.viewSpecs, "viewSpecs", app.home, items));
  for (const finding of findings) {
    add({
      severity: finding.severity,
      code: finding.code,
      where: finding.path,
      message: finding.message,
      fix: finding.fix ?? "Name a field, relation or tone the declaration has, or take the block out.",
    });
  }
}

/** Whether a registered view is a frame: `guestView` with a url marks its component (`frame`). */
const isFrame = (view: unknown) => (typeof view === "function" || (typeof view === "object" && view !== null)) && (view as { frame?: unknown }).frame === true;

/**
 * A FRAME VIEW IS NOT LENT A FACE NAMED BY ITS FAMILY ALONE (HQ
 * f-view-served-font-weights-and-frames). Its host says so at runtime
 * (`face-not-lent`); the checker says it first, once a face, naming the
 * frame views — the host's (`CheckOptions.views`, `frame`) and those a
 * pictures module registers (`registerFrameView`) — with the fix.
 */
export function checkFrameFaces<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  const families = facesNotLentToFrames(app.brand?.views?.fonts);
  if (families.length === 0) return;
  const frames: string[] = [];
  const named = (name: string | undefined, fallback: string) => {
    const said = name ?? fallback;
    if (!frames.includes(said)) frames.push(said);
  };
  for (const view of ctx.views ?? []) if (view.frame === true) named(view.title ?? view.name, view.name);
  for (const one of app.views?.all() ?? []) if (isFrame(one.view)) named(one.title ?? one.name, one.kind);
  // Every home given, a role's among them, unless a later one every seat it is for also sees takes its place: the last a seat may see is the one it draws.
  const homes = app.views?.homes?.() ?? [];
  homes.forEach((home, at) => {
    const shadowed = homes.slice(at + 1).some((later) => !later.roles || (home.roles !== undefined && home.roles.every((role) => later.roles!.includes(role))));
    if (isFrame(home.view) && !shadowed) named(home.name, "home");
  });
  if (frames.length === 0) return;
  for (const { family, index } of families) {
    add({
      severity: "warning",
      code: "frame-face-not-lent",
      where: `brand.views.fonts.${index}`,
      message: frameFaceNotLentSentence(family, frames),
      fix: `${frameFaceFix(family)}.`,
    });
  }
}

/** A registered script view's manifest and code, where it was handed with its source (`registerWorkerView`). */
const scriptOf = (view: unknown): HostView | undefined => ((typeof view === "function" || typeof view === "object") && view !== null ? (view as { script?: HostView }).script : undefined);

/**
 * A VIEW THAT ASKS FOR ACTS WHERE THE APP'S SIGHT IS NOT TOTAL: which of the
 * host's views (`CheckOptions.views`, with their source) and of those a
 * pictures module registers needs a press, and which the person is asked
 * about, said before a person meets it.
 */
export function checkViewWrites<S extends AnySchema>(ctx: CheckContext<S>): void {
  const views = new Map<string, HostView>();
  for (const { view } of [...(ctx.app.views?.all() ?? []), ...(ctx.app.views?.homes?.() ?? [])]) {
    const script = scriptOf(view);
    if (script) views.set(script.name, script);
  }
  for (const view of ctx.views ?? []) views.set(view.name, view);
  for (const { severity, code, names, message, fix } of viewsHeld(ctx.app, [...views.values()], "Here")) ctx.add({ severity, code, where: `views.${names.join(", ")}`, message, fix: fix ?? "Bind each act to a button the person presses (data-act)." });
}
