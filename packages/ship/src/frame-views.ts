import { seesByRole, type AnySchema, type GraviewApp, type KeptViews, type Principal, type RemovedView, type Store } from "@graview/core";

/**
 * THE FRAME VIEWS A HOST WAS HANDED WHOLE (HQ
 * feature:f-frame-view-delivered-whole): pages pushed to
 * `POST /api/apps/{app}/views` with their manifests, each kept under its
 * manifest's name, so the same name again replaces it.
 *
 * What a manifest must be is `@graview/guest`'s to say, which this package
 * does not import: `graview` hands its check in (`FrameViewDoor.check`), and
 * nothing is kept that it finds a problem with, whatever the client checked.
 */

/** The most a pushed page may weigh unless its host says otherwise: 2 MB, as Graview Cloud takes. */
export const FRAME_VIEW_MAX_BYTES = 2 * 1024 * 1024;

/** A name a view is kept by: what the check asks of one, and all a file's name is made from. */
export const FRAME_VIEW_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** One pushed view as kept. */
export interface KeptFrameView {
  readonly name: string;
  /** The manifest as it was sent, which the check found nothing wrong with then. */
  readonly manifest: Readonly<Record<string, unknown>>;
  readonly bytes: number;
  readonly at: string;
  /** Set while it stands among the deleted, so it is gone for good when its thirty days are. */
  readonly removed?: RemovedView;
}

/** Where pushed views are kept: memory, or a folder beside the store (`fileFrameViews`). */
export interface FrameViewStore {
  list(): readonly KeptFrameView[];
  /** A view's page, or undefined where there is none of that name. */
  html(name: string): string | undefined;
  put(view: KeptFrameView, html: string): void;
  /** Its entry written again, its page as it was. */
  mark(view: KeptFrameView): void;
  remove(name: string): void;
}

/** Views kept for as long as the process runs. */
export function memoryFrameViews(): FrameViewStore {
  const held = new Map<string, { readonly view: KeptFrameView; readonly html: string }>();
  return {
    list: () => [...held.values()].map((one) => one.view),
    html: (name) => held.get(name)?.html,
    put: (view, html) => void held.set(view.name, { view, html }),
    mark(view) {
      const had = held.get(view.name);
      if (had) held.set(view.name, { view, html: had.html });
    },
    remove: (name) => void held.delete(name),
  };
}

/** What the check says of a view: a problem keeps it out, a warning is said. */
export interface FrameViewSaid {
  readonly problems: readonly string[];
  readonly warnings: readonly { readonly message: string; readonly fix?: string }[];
}

/** A host's door for pushed views. */
export interface FrameViewDoor {
  readonly store: FrameViewStore;
  /** The whole check, against the app served now: `@graview/guest/cli`'s `frameViewCheck`. */
  readonly check: (manifest: unknown, store: Pick<Store<AnySchema>, "schema" | "policy"> & { readonly forms?: Readonly<Record<string, unknown>> }, fonts: readonly unknown[] | undefined, page?: string) => FrameViewSaid;
  /** The most a page may weigh, in bytes. `FRAME_VIEW_MAX_BYTES` unless said. */
  readonly max?: number;
  /** A line said with a view that was kept: where to see it, for a host that draws no page itself. */
  readonly said?: string;
}

/**
 * A DELETED VIEW'S PAGE GOES WHEN ITS THIRTY DAYS DO. The place menu deletes
 * and restores by name (`KeptViews`); this writes which of the pushed are
 * deleted beside them, and drops one past its day.
 */
export function followRemovals(store: FrameViewStore, views: KeptViews, now: () => number = Date.now): () => readonly KeptFrameView[] {
  const step = () => {
    const removed = new Map(views.current().removed.filter((one) => !one.lens).map((one) => [one.name, one]));
    for (const view of store.list()) {
      const gone = removed.get(view.name);
      if (view.removed && Date.parse(view.removed.until) <= now()) store.remove(view.name);
      else if (gone && gone.until !== view.removed?.until) store.mark({ ...view, removed: gone });
      else if (!gone && view.removed) {
        const { removed: _back, ...rest } = view;
        store.mark(rest);
      }
    }
    return store.list();
  };
  views.onChange?.(() => void step());
  return step;
}

/** The pushed views the app can draw now: one whose kind the app no longer has would stop the page that registered it. */
export function drawnFrameViews(door: FrameViewDoor, views: readonly KeptFrameView[], store: Pick<Store<AnySchema>, "schema" | "policy">): readonly KeptFrameView[] {
  return views.filter((view) => door.check(view.manifest, store, undefined).problems.length === 0);
}

/** Of these views, the ones a seat is handed: of its roles, and of no kind in `kept`, the kinds kept from it. */
export function frameViewsHandedTo(views: readonly KeptFrameView[], seat: Principal, kept: ReadonlySet<string>): readonly KeptFrameView[] {
  const ofKept = (manifest: Readonly<Record<string, unknown>>) => {
    const attach = typeof manifest["attach"] === "string" ? (manifest["attach"] as string).split(":") : [];
    const reads = ((manifest["reads"] as { kinds?: unknown } | undefined)?.kinds ?? []) as unknown[];
    return [...attach, ...reads].some((kind) => typeof kind === "string" && kept.has(kind));
  };
  return views.filter((view) => seesByRole(view.manifest["roles"] as readonly string[] | undefined, seat) && !ofKept(view.manifest));
}

/**
 * WHAT A PUSHED PAGE IS SERVED WITH. It is somebody's own code, so it is
 * sandboxed by its own answer too, not only by the frame it is drawn in:
 * opened at its address it has no origin of the host's, no cookie and no
 * store. It loads nothing from the network: everything it needs is in the
 * file, or handed to it over the port. The page that draws it says
 * `FRAME_VIEWS_PAGE_POLICY` beside this.
 */
export const FRAME_VIEW_HEADERS: Readonly<Record<string, string>> = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy": "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};

/** What a page that draws pushed views is served with: frames only of the host itself, and of the video players a worker view may place (`EMBED_ORIGINS`, `@graview/guest/host/views`). */
export const FRAME_VIEWS_PAGE_POLICY = "frame-src 'self' blob: https://www.youtube-nocookie.com https://player.vimeo.com";

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });

/** What the form may weigh beside the page: its manifest and its boundaries. */
const FORM_ROOM = 128 * 1024;

export interface FrameViewAsked {
  readonly app: GraviewApp<AnySchema>;
  readonly store: Pick<Store<AnySchema>, "schema" | "policy">;
  /** The app as the answer names it. */
  readonly named: { readonly id: string; readonly name: string; readonly url?: string };
  /** Whether the asking seat may add a view: who may tidy them may. */
  readonly may: boolean;
  /** The views the place menu tidies: one pushed again is no longer among the deleted. */
  readonly views?: KeptViews;
}

/** Answers `POST /api/apps/{app}/views`. Who may is judged before a byte of the page is read, and everything else before anything is kept. */
export async function answerFrameView(request: Request, door: FrameViewDoor, asked: FrameViewAsked): Promise<Response> {
  const refuse = (status: number, error: string, said: string, more: object = {}) => json(status, { error, said, ...more });
  // A form is a request any page's browser will send, with its reader's cookies: one from another site's page is refused.
  const site = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") === "null" || site === "cross-site" || site === "same-site") return refuse(403, "forbidden", "A view is pushed by a program, or from this host's own page.");
  if (!asked.may) return refuse(403, "forbidden", "Only the app's owner or an editor adds a view.");
  const max = door.max ?? FRAME_VIEW_MAX_BYTES;
  const tooLarge = () => refuse(413, "too_large", `A frame view's page is at most ${max} bytes here.`, { max });
  if (Number(request.headers.get("content-length") ?? 0) > max + FORM_ROOM) return tooLarge();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse(400, "invalid_request", "The body is a multipart form: html (the page's file) and manifest (its manifest, as JSON).");
  }
  const sentPage = form.get("html");
  const sentManifest = form.get("manifest");
  if (sentPage === null || sentManifest === null) return refuse(400, "invalid_request", `The form has no ${sentPage === null ? "html" : "manifest"}: it carries html (the page's file) and manifest (its manifest, as JSON).`);
  const page = typeof sentPage === "string" ? new TextEncoder().encode(sentPage) : new Uint8Array(await sentPage.arrayBuffer());
  if (page.length > max) return tooLarge();
  if (page.length === 0) return refuse(400, "invalid_request", "The page is empty.");
  let html: string;
  try {
    html = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(page);
  } catch {
    return refuse(400, "invalid_request", "The page is not UTF-8 text.");
  }
  let manifest: unknown;
  try {
    const said = typeof sentManifest === "string" ? sentManifest : await sentManifest.text();
    if (said.length > FORM_ROOM) return refuse(400, "invalid_request", "The manifest is longer than any frame view's.");
    manifest = JSON.parse(said);
  } catch {
    return refuse(400, "invalid_request", "The manifest is not JSON.");
  }
  const { problems, warnings } = door.check(manifest, { schema: asked.store.schema, policy: asked.store.policy, forms: asked.app.forms ?? {} }, asked.app.brand?.views?.fonts, html);
  const warned = warnings.map(({ message, fix }) => ({ severity: "warning", message, ...(fix ? { fix } : {}) }));
  const name = (manifest as { name?: unknown } | null)?.name;
  // The name is a file's on disk, so it is held to its shape here too, whatever the check lent says.
  if (problems.length > 0 || typeof name !== "string" || !FRAME_VIEW_NAME.test(name)) {
    const findings = [...(problems.length > 0 ? problems : ["The view's name is not lower-case letters, digits and hyphens."]).map((message) => ({ severity: "error", message })), ...warned];
    return refuse(422, "invalid_view", "The view's manifest will not do, so nothing was kept.", { findings });
  }
  const replaced = door.store.list().some((one) => one.name === name && !one.removed);
  const keeping = new URL(request.url, "http://localhost").searchParams.get("check") !== "1";
  if (keeping) {
    door.store.put({ name, manifest: manifest as Record<string, unknown>, bytes: page.length, at: new Date().toISOString() }, html);
    // Pushed again, it is back: no longer among the deleted.
    if (asked.views?.current().removed.some((one) => one.name === name && !one.lens)) await asked.views.restore(name);
  }
  return json(200, { ok: true, app: asked.named, view: name, replaced, bytes: page.length, max, ...(warned.length > 0 ? { findings: warned } : {}), ...(keeping && door.said ? { said: door.said } : {}) });
}
