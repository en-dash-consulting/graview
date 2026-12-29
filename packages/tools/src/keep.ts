import { lowerFirst } from "@graview/core/words";
import { actingAs, isLensItem, isSystem, ofKinds, placeSlug, pluralOf, type AnySchema, type AppPlace, type GraviewApp, type Principal, type ShippedLensName, type ViewItem } from "@graview/core";
import { placesOf } from "@graview/core/seat";
import { checkApp, compileDocument } from "@graview/core/check";
import { diffDocuments, editDocument, upgradeDocument, type DocumentEdit, type GraviewDocument } from "@graview/core/document";
import { lensEditOf, takeBackEditOf, viewItemOfLens, type AddViewEdit, type DraftLens, type RemoveViewEdit } from "./draft.js";

/*
 * KEEPING A DRAFTED VIEW AS A LENS, where the declaration is written.
 *
 * `@graview/tools/draft` draws a view and judges it with what a page
 * already runs; keeping one changes the declaration, which is the host's:
 * the `add-view` edit through `editDocument`, `compileDocument` (graview
 * check) and `diffDocuments` for a document, or `checkApp` over the
 * declaration with the lens beside its own for an app declared in code.
 * An entry of its own, `@graview/tools/keep`, so a page that draws drafts
 * never carries the edit vocabulary or the checker: a host (Graview Cloud's
 * server, a dev server, a test) keeps, and a page hands it the edit
 * (`onKeepLens`).
 */

const pluralWords = (schema: AnySchema, kind: string): string => lowerFirst(pluralOf(schema, kind));

/** What a lens is kept in: the document an app was compiled from, or the app as it was declared in code. */
export type LensHolder<S extends AnySchema = AnySchema> = { readonly document: GraviewDocument } | { readonly app: GraviewApp<S> };

export interface LensKept<S extends AnySchema = AnySchema> {
  readonly ok: true;
  /** "Adds “Deliverables by status” to the places." */
  readonly said: string;
  /** What the change does, in `diffDocuments`' sentences (a document) or the edit's own (a declaration). */
  readonly sentences: readonly string[];
  /** The edit that was made, and the one that takes it back. */
  readonly edit: AddViewEdit | RemoveViewEdit;
  readonly undo: AddViewEdit | RemoveViewEdit;
  /** The document after it, for a document app: what the host writes. */
  readonly document?: GraviewDocument;
  /** The app after it, checked. */
  readonly app: GraviewApp<S>;
  /** Its place, when it was added: in the place list from now on. */
  readonly place?: AppPlace;
}

/** What a host says of a lens kept or taken back. */
export interface LensOptions {
  /** The seat the change is made by (`EditOptions.by`): a member's change to a document is held to what that seat may change. Unsaid, it is the declaration's author's. */
  readonly by?: Principal;
}

export interface LensRefused {
  readonly ok: false;
  readonly failed: string;
  readonly findings: readonly { readonly path: string; readonly message: string }[];
}


/**
 * KEEP A DRAFT AS A LENS: the `add-view` edit, previewed and checked. For a
 * document app, `editDocument` → `compileDocument` (graview check) →
 * `diffDocuments`, and the document to write; for an app declared in code,
 * the declaration with the lens beside its own, judged by `checkApp`, and
 * the edit to hand the host (`onKeepLens`). Either way, the `remove-view`
 * edit that takes it back.
 */
export async function keepLens<S extends AnySchema>(holder: LensHolder<S>, edit: AddViewEdit, options: LensOptions = {}): Promise<LensKept<S> | LensRefused> {
  return changeLenses(holder, edit, takeBackEditOf(edit), options);
}

/** TAKE A KEPT LENS BACK: the `remove-view` edit, through the same checks; its undo adds it again. */
export async function takeBackLens<S extends AnySchema>(holder: LensHolder<S>, edit: RemoveViewEdit, kept?: AddViewEdit, options: LensOptions = {}): Promise<LensKept<S> | LensRefused> {
  // The view as it is now, upgraded where the document is older (format 2 says the app's views as `views.items`).
  const items: readonly ViewItem[] = "document" in holder ? (((upgradeDocument(holder.document).document as GraviewDocument).views?.["items"] as readonly ViewItem[] | undefined) ?? []) : (holder.app.viewItems ?? []);
  const was = items.find((item) => isLensItem(item) && (item.title === edit.title || item.id === edit.title) && (edit.of === undefined || ofKinds(item).length === 0 || ofKinds(item).includes(edit.of))) as Record<string, unknown> | undefined;
  const again: AddViewEdit = kept ?? (was ? lensEditOf({ name: was["draws"] as ShippedLensName, title: edit.title, on: ofKinds(was as unknown as ViewItem)[0] ?? edit.of ?? "", ...(was["bindings"] ? { bindings: was["bindings"] as Record<string, unknown> } : {}), ...(was["options"] ? { options: was["options"] as Record<string, unknown> } : {}) }) : { op: "add-view", title: edit.title, draws: "blocks", of: edit.of ?? "" });
  return changeLenses(holder, edit, again, options);
}

async function changeLenses<S extends AnySchema>(holder: LensHolder<S>, edit: AddViewEdit | RemoveViewEdit, undo: AddViewEdit | RemoveViewEdit, options: LensOptions): Promise<LensKept<S> | LensRefused> {
  const adding = edit.op === "add-view";
  const said = adding ? `Adds “${edit.title}” to the places.` : `Takes “${edit.title}” out of the places.`;
  if ("document" in holder) {
    const edited = editDocument(holder.document, [edit as unknown as DocumentEdit], options.by ? { by: options.by } : {});
    if (!edited.ok) return refused(edited.findings);
    const compiled = compileDocument(edited.document);
    if (!compiled.ok) return refused(compiled.findings.filter((finding) => finding.severity === "error"));
    const app = compiled.app as unknown as GraviewApp<S>;
    const place = adding ? placesOf(app).find((one) => one.title === edit.title) : undefined;
    if (adding && !place) return refused([{ path: "views.items", message: `“${edit.title}” does not draw, so it would be no place` }]);
    return { ok: true, said, sentences: diffDocuments(holder.document, edited.document).sentences, edit, undo, document: edited.document, app, ...(place ? { place } : {}) };
  }
  // An app declared in code is its owner's to change: a member's change has no document to be judged by.
  if (options.by && !isSystem(options.by) && !(actingAs(options.by).roles ?? []).includes("owner")) return refused([{ path: "views.items", message: "only the app's owner may change an app declared in code" }]);
  const app = holder.app;
  const items = app.viewItems ?? [];
  const lenses = items.filter((item) => isLensItem(item));
  let next: readonly ViewItem[];
  if (adding) {
    const held = lenses.find((lens) => lens.title === edit.title || lens.id === placeSlug(edit.title));
    if (held) {
      const on = ofKinds(held)[0];
      const over = on ? ` over ${pluralWords(app.schema as AnySchema, on)}` : "";
      const hidden = held.hidden ? ", kept off the bar and the page list, which still holds its title and its address" : "";
      return refused([{ path: "views.items", message: `there is already a lens called “${edit.title}” — the ${held.draws} lens${over}${hidden}; give this one a title of its own` }]);
    }
    const made = viewItemOfLens({ name: edit.draws, title: edit.title, on: edit.of, ...(edit.bindings ? { bindings: edit.bindings } : {}), ...(edit.options ? { options: edit.options } : {}) } as DraftLens);
    // An id no view has, a kind's list among them, as an edit to a document picks one.
    const taken = new Set(items.flatMap((item) => [item.id, ...(item.aliases ?? [])]));
    let id = made.id;
    for (let n = 2; taken.has(id); n += 1) id = `${made.id}-${n}`;
    next = [...items, { ...made, id }];
  } else {
    const gone = lenses.find((lens) => (lens.title === edit.title || lens.id === edit.title) && (edit.of === undefined || ofKinds(lens).length === 0 || ofKinds(lens).includes(edit.of)));
    if (!gone) return refused([{ path: "views.items", message: `there is no lens “${edit.title}”` }]);
    next = items.filter((item) => item !== gone);
  }
  const after = { ...app, viewItems: next } as GraviewApp<S>;
  const before = checkApp(app);
  const judged = checkApp(after);
  const known = new Set(before.findings.map((finding) => `${finding.code}|${finding.where}|${finding.message}`));
  const fresh = judged.findings.filter((finding) => !known.has(`${finding.code}|${finding.where}|${finding.message}`));
  const lensPath = `views.items.${next.length - 1}`;
  const wrong = fresh.filter((finding) => finding.severity === "error" || (adding && finding.severity === "warning" && (finding.where === lensPath || finding.where.startsWith(`${lensPath}.`) || finding.where.includes(`"${edit.title}"`) || finding.message.includes(`"${edit.title}"`))));
  if (wrong.length > 0) return refused(wrong.map((finding) => ({ path: finding.where, message: finding.message })));
  const place = adding ? placesOf(after).find((one) => one.title === edit.title) : undefined;
  if (adding && !place) return refused([{ path: "views.items", message: `“${edit.title}” does not draw, so it would be no place` }]);
  const where = adding ? (place?.kind ? `, over ${pluralWords(app.schema as AnySchema, place.kind)}` : "") : "";
  return { ok: true, said, sentences: [adding ? `A lens "${edit.title}" is added${where}.` : `The lens "${edit.title}" is removed.`], edit, undo, app: after, ...(place ? { place } : {}) };
}

function refused(findings: readonly { readonly path: string; readonly message: string }[]): LensRefused {
  const message = findings[0]?.message.replace(/\.$/, "") ?? "it was refused";
  return { ok: false, failed: `Couldn't keep it: ${message}.`, findings: findings.map((finding) => ({ path: finding.path, message: finding.message })) };
}
