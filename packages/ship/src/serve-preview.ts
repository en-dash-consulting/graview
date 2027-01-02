import { seatFromHeaders, type UniverseAnswerer } from "./handler.js";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { ANY_APP, createMemoryAdapter, isBounded, lensViewsOfDocument, linkedRelations, viewsOfDocument, memoryViews, placeSlug, type AnySchema, type GraviewApp, type DeclaredViewEdit, type PersistenceAdapter, type Principal, type RemovedView, type Store, type StoreOptions } from "@graview/core";
import { editDocument, upgradeDocument } from "@graview/core/document";
import type { LinkSeat } from "@graview/core/rooms";
import { formVisitor } from "@graview/core/forms";
import { randomUUID } from "node:crypto";
import { compileDocument } from "@graview/core/check";
import { declarationSeenBy, keepsTheDeclaration } from "@graview/core/declaration-seen";
import { withoutWorkflowSetters } from "@graview/core/workflows";
import type { KindHost, SystemDeclaration } from "@graview/core/host";
import { sayFindings, serializeCompiled } from "@graview/core/compiled";
import { runConnections, type RunConnectionsOptions, type RunningConnections } from "./connections.js";
import { readEnvFile } from "./connections-file.js";
import { seatHeaders } from "./remote.js";
import { VIEWS_PATH } from "./remote-views.js";
import { drawnFrameViews, frameViewsHandedTo, FRAME_VIEW_HEADERS, FRAME_VIEWS_PAGE_POLICY, followRemovals, type FrameViewDoor, type KeptFrameView } from "./frame-views.js";
import { hostApi } from "./host-api.js";
import { fileViews } from "./file-views.js";
import { serveStore, viewClaimed, type ServedStore } from "./serve.js";
import { keepsTheApp } from "./views.js";
import { SERVE_KEY } from "./seat-headers.js";

/** Where the store answers a seat its state. */
const STATE_PATH = "/graview/state";
/** The places a document's pages name as a host's view (`view:<name>`), of those the seat is handed alone; every one where the host says nothing of which. */
function withHostViewsHanded<D>(document: D, handed: ReadonlySet<string> | undefined): D {
  const pages = (document as { pages?: Record<string, unknown> }).pages;
  if (!handed || !pages || typeof pages !== "object") return document;
  const shown = (place: unknown) => typeof place !== "string" || !place.startsWith("view:") || handed.has(place.slice("view:".length));
  const next: Record<string, unknown> = { ...pages };
  for (const key of ["order", "hide", "primary"] as const) {
    if (!Array.isArray(pages[key])) continue;
    const left = (pages[key] as unknown[]).filter(shown);
    if (left.length > 0) next[key] = left;
    else delete next[key];
  }
  if (!shown(pages["first"])) delete next["first"];
  return { ...document, pages: next };
}

/** What a seat is answered when the app could not be prepared for it. */
const NOT_PREPARED = "This app could not be prepared for you.";
import type { GraphSnapshot } from "./snapshot.js";
import { homeScreenAnswer } from "./home-screen.js";
import { localHubDoor, type LocalHubCheckout } from "./local-hub.js";
import { LINKED_DOOR_PATH, linkedQuestionOf, type LinkedQuestion } from "./linked-door.js";

/** Where a preview's page asks to register its app with the local hub (FR-242). */
export const PREVIEW_HUB_PATH = "/graview/hub";

/** Where a preview serves the page of each frame view pushed to it, by its name. */
export const FRAME_VIEWS_PATH = "/graview/frames/";

/**
 * THE DEFAULT FACES OVER A DOCUMENT, WITH NO PRODUCT (`graview preview`).
 *
 * `graview serve` is the store and draws nothing, so a stranger holding a
 * JSON document and a snapshot had to build a product to look at it. This
 * serves the same store and, beside it, a page that is Graview's own faces
 * — the one face, each place's page over the app's city, with the bar and
 * the address bar (`?graview-one-face=0`: the routed face) — built once at
 * the framework's build and shipped in the `graview` package
 * (`dist/preview/`). The page asks `/graview/document` for the document,
 * the app compiled from it here, and the seat it sits in; everything else
 * under `/graview/` is the store's, and any other address is the page, so
 * a place can be linked and reloaded.
 */
export interface PreviewOptions {
  /** The declaration document, as read from its file. Or `code`. */
  readonly document?: unknown;
  /**
   * AN APP DECLARED IN CODE (W-245), in place of a document: the app as
   * Node loaded it (`loadApp`, as `graview check` loads one), which the store
   * runs, and its module bundled for the browser (`bundleAppForPage`), which
   * the page imports from `/graview/app.js` and draws.
   */
  readonly code?: { readonly app: GraviewApp<AnySchema>; readonly bundle: string };
  /** The graph a first install starts from. */
  readonly seed?: GraphSnapshot;
  /** The built page's directory: `index.html` and its chunks. */
  readonly page: string;
  /** Where the store keeps what is changed. In memory, gone when the preview stops, by default. */
  readonly adapter?: PersistenceAdapter<string>;
  /** Where the data is, in words a person can open. */
  readonly where?: string;
  /** 0, or nothing, for any free port. */
  readonly port?: number;
  /** Loopback by default: the page's seat is believed from its headers, which only this machine can then send. */
  readonly host?: string;
  /** Who the page sits as. A person holding every role the document declares, by default. */
  readonly principal?: Principal;
  /**
   * Believe the page's seat on a `host` other machines reach, because the
   * network in front of it is trusted (`--trust-seat-headers`). Refused
   * without it: anyone who could reach the preview could sit in any seat.
   */
  readonly trustSeatHeaders?: boolean;
  /**
   * THE SEATS A PERSON WHO OPENS THE APP'S LINK IS SERVED AS, handed to the
   * page (`LinkSeat`, `PageContext.linkSeat`): a room any of them reads
   * says so in its composer. Unsaid, a preview on this machine alone, not
   * believing another's seat, says `null` — nobody comes by a link — and
   * one other machines reach leaves it to the framework's own rule.
   */
  readonly linkSeat?: LinkSeat;
  /** The universe's in-app end, answering `POST /graview/universe` as the asking seat (`HandlerOptions.universe`). */
  readonly universe?: UniverseAnswerer;
  /**
   * THE HOST OF THE KINDS ITS DECLARATION KEEPS THERE (Graview HQ
   * feature:f-host-backed-kinds), in code: the document is compiled under
   * the host's mark as the app `app` is its host's id for — refused unless
   * the mark was made for that app — and its pages read those records as
   * their seat (`HandlerOptions.kindHost`).
   */
  readonly kindHost?: { readonly host: KindHost; readonly system: SystemDeclaration; readonly app: string; readonly name?: string };
  /** Which records of other apps an act may link, as `graview` says from the local hub's registry (`HandlerOptions.refusesLinkTo`). */
  readonly refusesLinkTo?: StoreOptions<AnySchema>["refusesLinkTo"];
  /**
   * The document's connections (`connections.<name>`), run beside the store
   * with these options — where their state is kept, a host's token — or not
   * at all (`false`). Run with credentials from the environment by default.
   */
  readonly connections?: false | Omit<RunConnectionsOptions<AnySchema>, "app" | "store">;
  /**
   * A VIEW PROPOSED AND NOT KEPT (FR-187): a worker view's manifest and its
   * source, handed to the page with the document and drawn there as the
   * embed's `draftView`, marked as a draft. It is written nowhere.
   */
  readonly draftView?: { readonly manifest: unknown; readonly source: string };
  /**
   * FRAME VIEWS PUSHED TO IT (HQ feature:f-frame-view-delivered-whole):
   * given, the preview answers the host API (`/api/…`), takes a view at
   * `POST /api/apps/{app}/views`, and draws each it keeps where its manifest
   * attaches it, as the page's seat may see it.
   */
  readonly frameViews?: FrameViewDoor;
  /** Where the views a person hid or deleted are kept: the file `graview serve` keeps beside the same store, so the two agree on what is deleted. In memory unless said. */
  readonly viewsFile?: string;
  /** What an open carries of the log: at most this many of the latest ops (`serveStore`'s `openTail`). The whole log by default. */
  readonly openTail?: number;
  /**
   * THIS RUN'S KEY (`serveStore`'s `key`): no request but health is
   * answered without it, so another account on this machine, or a program
   * that sends no `Origin`, cannot sit in the page's seat. `graview preview`
   * and `graview shots` hand one per run; `address` carries it, and the page
   * opened there trades it for a cookie.
   */
  readonly key?: string;
  /**
   * THE APP'S OPENING SCREEN (Roadmap f-splash-in-document): a document's
   * `brand.splash`, drawn by `@graview/pages/splash`'s `splashHtml`, which
   * the `graview` tool hands in (it carries the renderer beside the page,
   * so this package depends on no face). Inlined in the page before the
   * app's root, and taken away by its own script once a place has drawn.
   * Absent, or for an app in code, the page opens as it did.
   */
  readonly splash?: SplashRenderer;
  /**
   * THE OPENING SCREEN AS A PAGE OF ITS OWN, held for a picture
   * (`@graview/pages/splash`'s `splashPage`): served at
   * `OPENING_SCREEN_PATH`, which `graview shots --opening-screen`
   * photographs. Absent, or for an app with no screen, that address
   * answers 404.
   */
  readonly splashPage?: SplashPageRenderer;
  /**
   * THE CHECKOUT THIS PREVIEW IS OF, for "Register with local hub" (FR-242):
   * given, the page offers the item and `/graview/hub` answers it, asking
   * the local hub with this machine's key. `holds` says the preview holds
   * the checkout's store (`--data`), so the hub is told where it answers and
   * reads through it rather than opening the store a second time.
   */
  readonly hub?: Omit<LocalHubCheckout, "holder"> & { readonly holds?: boolean };
  /**
   * RECORDS OF OTHER APPS, FOR THE PAGE'S SEAT (HQ
   * feature:f-linked-records-in-views): answers one question about a record
   * of another app, as `principal` — the local hub's person, on this
   * machine (`graview preview` hands it when the page sits as that person,
   * with no `--as` or `--roles`). `LINKED_DOOR_PATH` answers a page through
   * it only while the page sits as `principal`; any other seat, or a
   * preview handed none, is answered as at an address with no app, never
   * read as someone else.
   */
  readonly linked?: (question: LinkedQuestion) => Promise<unknown>;
}

/** `splashHtml` of `@graview/pages/splash`, as the tool hands it to a preview. */
export type SplashRenderer = (brand: Record<string, unknown>, options?: { readonly name?: string }) => { readonly html: string; readonly css: string; readonly script: string };

/** `splashPage` of `@graview/pages/splash`, as the tool hands it to a preview: the screen alone, held, as a whole page; "" for a brand with none. */
export type SplashPageRenderer = (brand: Record<string, unknown>, options?: { readonly name?: string }) => string;

/** Where a preview serves the app's opening screen alone, held for a picture of it. */
export const OPENING_SCREEN_PATH = "/graview/opening-screen";

export interface Preview {
  readonly app: GraviewApp<AnySchema>;
  readonly served: ServedStore<AnySchema>;
  readonly url: string;
  /** The address to open: `url`, carrying the run's key when there is one. */
  readonly address: string;
  /** This run's key, when it was handed one. */
  readonly key?: string;
  readonly principal: Principal;
  /** The connections running beside the store; none when the document declares none or they were turned off. */
  readonly connections: RunningConnections;
  close(): Promise<void>;
}

/** The addresses only this machine reaches. */
export const LOOPBACK: ReadonlySet<string> = new Set(["127.0.0.1", "::1", "localhost"]);

/**
 * WHO COMES BY THE APP'S LINK, as a preview hands it to its page: the
 * host's word, else nobody where only this machine reaches it and no
 * other's seat is believed, else nothing said (the framework's own rule).
 */
export function linkSeatHanded(options: { readonly host?: string; readonly trustSeatHeaders?: boolean; readonly linkSeat?: LinkSeat }): { readonly linkSeat?: LinkSeat } {
  if (options.linkSeat !== undefined) return { linkSeat: options.linkSeat };
  return LOOPBACK.has(options.host ?? "127.0.0.1") && options.trustSeatHeaders !== true ? { linkSeat: null } : {};
}

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

/** The roles a document declares, read without trusting its shape. */
function rolesOf(document: unknown): string[] {
  const roles = typeof document === "object" && document !== null ? (document as { roles?: unknown }).roles : undefined;
  return Array.isArray(roles) ? roles.filter((role): role is string => typeof role === "string") : [];
}

/** The seat a preview sits in when none is named: a person who may do everything the document — or the app in code — lets anyone do. */
export function previewPrincipal(document: unknown, asked: { readonly as?: string; readonly roles?: readonly string[] } = {}): Principal {
  const roles = asked.roles ?? (isApp(document) ? [...(document.policy?.roles ?? [])] : rolesOf(document));
  return { kind: "human", id: asked.as ?? "preview", name: asked.as ?? "You", ...(roles.length > 0 ? { roles: [...roles] } : {}) };
}

/** Whether what a preview was handed is an app (in code) rather than a document. */
const isApp = (said: unknown): said is GraviewApp<AnySchema> => typeof said === "object" && said !== null && "schema" in said && typeof (said as { schema?: { kinds?: unknown } }).schema?.kinds !== "undefined";

/** An address on a keyed server with the run's key in its query (before any `#`), or as it was with no key. */
export function keyedAddress(address: string, key: string | undefined): string {
  if (key === undefined) return address;
  const hash = address.indexOf("#");
  const [before, after] = hash < 0 ? [address, ""] : [address.slice(0, hash), address.slice(hash)];
  return `${before}${before.includes("?") ? "&" : "?"}${SERVE_KEY.param}=${encodeURIComponent(key)}${after}`;
}

/** Where the page imports an app in code from. */
export const PREVIEW_APP_PATH = "/graview/app.js";

export async function servePreview(options: PreviewOptions): Promise<Preview> {
  const host = options.host ?? "127.0.0.1";
  if (!LOOPBACK.has(host) && options.trustSeatHeaders !== true) {
    throw new Error(`refusing to listen on ${host} while believing seat headers: anyone who can reach it could claim any seat. Preview on 127.0.0.1 (the default), or say the network in front of it is trusted (trustSeatHeaders, --trust-seat-headers).`);
  }
  const index = join(options.page, "index.html");
  if (!existsSync(index)) {
    throw new Error(`The preview page is not at ${options.page}: build the framework (pnpm build) or reinstall graview.`);
  }
  const code = options.code;
  if ((code === undefined) === (options.document === undefined)) throw new Error("A preview is of a declaration document or of an app in code: hand it one of them.");
  const marked = options.kindHost ? { system: options.kindHost.system, app: options.kindHost.app } : {};
  const compiled = code ? undefined : compileDocument(options.document, marked);
  if (compiled && !compiled.ok) throw new Error(`The document does not compile:\n${sayFindings(compiled.findings)}`);
  const app = code ? code.app : (compiled!.app as GraviewApp<AnySchema>);
  const principal = options.principal ?? previewPrincipal(code ? code.app : options.document);
  let document = options.document;
  const drafted = { ...(options.draftView ? { draftView: options.draftView } : {}), ...linkSeatHanded(options) };
  // An app in code is handed as its module, which the page imports; a document with the app compiled from it.
  let handed = JSON.stringify(code ? { module: PREVIEW_APP_PATH, principal, ...drafted } : { document, compiled: serializeCompiled(compiled!), principal, ...drafted });
  /*
   * A DECLARED LENS HIDDEN OR DELETED FROM THE PLACE MENU (Roadmap
   * f-place-menu-views): the change written into the document this preview
   * holds, which the page asks for again (`remoteViews`' `onDeclaration`);
   * a deleted lens kept as it was, so Restore puts it back where it stood.
   */
  const removedLenses = new Map<string, { readonly lens: Record<string, unknown>; readonly at: number }>();
  const write = (edits: readonly unknown[]) => {
    const edited = editDocument(document as never, edits);
    if (!edited.ok) throw new Error(edited.findings.map((finding) => finding.message).join(" "));
    const next = compileDocument(edited.document, marked);
    if (!next.ok) throw new Error(sayFindings(next.findings));
    document = edited.document;
    handed = JSON.stringify({ document, compiled: serializeCompiled(next), principal, ...drafted });
  };
  const declaration = {
    change(edit: DeclaredViewEdit) {
      if (edit.op === "remove-view") {
        // The lens and where it stands, read from one upgrade: a format-1 document is upgraded afresh each time it is read.
        const upgraded = upgradeDocument(document).document;
        const views = viewsOfDocument(upgraded);
        const lensViewsOf = new Set(lensViewsOfDocument(upgraded));
        const lens = views.filter((one) => lensViewsOf.has(one)).find((one) => one["id"] === edit.title || (typeof one["title"] === "string" && placeSlug(one["title"]) === placeSlug(edit.title)));
        if (lens) removedLenses.set(edit.title, { lens, at: views.indexOf(lens) });
      }
      write([edit]);
    },
    restore(removed: RemovedView) {
      const held = removedLenses.get(removed.title);
      if (!held) throw new Error(`"${removed.title}" was deleted before this preview started, so it cannot be put back from here.`);
      // Put back at its own id, so its address and every link to it are what they were.
      const { id, draws: name, title, of, bindings, options: lensOptions, create } = held.lens as { id?: string; draws?: string; title: string; of?: unknown; bindings?: unknown; options?: unknown; create?: boolean };
      const kind = typeof of === "string" ? of : undefined;
      write([{ op: "add-view", title, ...(id ? { id } : {}), ...(name ? { draws: name } : {}), ...(kind ? { of: kind } : {}), ...(bindings ? { bindings } : {}), ...(lensOptions ? { options: lensOptions } : {}), ...(create === false ? { create } : {}), at: held.at }]);
      removedLenses.delete(removed.title);
    },
  };
  const root = resolve(options.page);
  /*
   * THE PAGE WITH THE OPENING SCREEN IN IT: the index as built, the screen's
   * style, markup and script put before the app's root, so the first paint
   * is the screen and not a blank page. Read once per document, since the
   * document this preview holds may be written (a lens tidied).
   */
  let paged: { readonly of: unknown; readonly html: string } | undefined;
  // The app on a home screen (Roadmap f-app-icons-home-screen): its icons typed by what they are, its manifest and its colors, in the head.
  const home = homeScreenAnswer(app.brand, { name: app.name });
  const pageHtml = (): string => {
    const built = readFileSync(index, "utf8").replace("</head>", `${home.screen.html}</head>`);
    const brand = typeof document === "object" && document !== null ? (document as { brand?: Record<string, unknown> }).brand : undefined;
    if (!options.splash || !brand || typeof brand["splash"] !== "object" || brand["splash"] === null) return built;
    if (paged && paged.of === document) return paged.html;
    const drawn = options.splash(brand, { name: (document as { name?: string }).name ?? app.name });
    const html = drawn.html === "" ? built : built.replace('<div id="graview-app">', `<style>${drawn.css}</style>${drawn.html}<script>${drawn.script}</script><div id="graview-app">`);
    paged = { of: document, html };
    return html;
  };

  /** The opening screen alone, held for a picture, when the document's brand has one and the tool handed its renderer. */
  const openingScreen = (): string | undefined => {
    const brand = typeof document === "object" && document !== null ? (document as { brand?: Record<string, unknown> }).brand : undefined;
    if (!options.splashPage || !brand || typeof brand["splash"] !== "object" || brand["splash"] === null) return undefined;
    return options.splashPage(brand, { name: (document as { name?: string }).name ?? app.name }) || undefined;
  };

  /*
   * THE STORE'S STATE, HANDED WITH THE DOCUMENT. The page asked for the
   * document, built the app, and only then asked the store for its state:
   * two round trips before it could draw, where one carries both. The
   * state is the one this seat would be answered at `/graview/state`, read
   * as the document is asked for; the page opens the store on it
   * (`openRemote`'s `state`).
   */
  let opened: ServedStore<AnySchema> | undefined;
  const stateNow = async (): Promise<string | undefined> => {
    if (!opened) return undefined;
    const answered = await opened.handle(new Request(`http://localhost${STATE_PATH}`, { headers: seatHeaders(principal) }));
    return answered.ok ? answered.text() : undefined;
  };
  /*
   * AND THE VIEWS IT TIDIED, likewise (Roadmap f-place-menu-views): asked
   * for after the document, they kept the page from drawing for one more
   * round trip — half a second on a phone. What this seat would be answered
   * at `/graview/views` comes with the document, and `remoteViews` starts
   * from it (`state`).
   */
  const viewsNow = async (): Promise<string | undefined> => {
    if (!opened) return undefined;
    const answered = await opened.handle(new Request(`http://localhost${VIEWS_PATH}`, { headers: seatHeaders(principal) }));
    return answered.ok ? answered.text() : undefined;
  };

  /* The frame views pushed here that the page draws: not one whose kind the app has no more, nor one kept from the page's role. */
  const pushed = options.frameViews;
  // The declaration's lenses among them, which this preview writes into its document; an app in code is not written, so its lenses stay.
  const tidies = { may: { views: true, declared: !code }, ...(code ? {} : { declaration }) };
  const keeper = options.viewsFile !== undefined ? fileViews(options.viewsFile, { ...tidies, lenses: false }) : memoryViews(tidies);
  const standing = pushed ? followRemovals(pushed.store, keeper) : () => [];
  const framesNow = (seat: Principal = principal): readonly KeptFrameView[] => {
    if (!pushed || !opened) return [];
    const store = opened.store as unknown as Store<AnySchema>;
    // And of the kinds the page's seat is handed: none the declaration it is handed leaves out.
    const kept = keepsTheWhole(store, seat) ? new Set<string>() : new Set([...store.kindsKeptFrom(seat), ...store.modules.disabledKinds]);
    return frameViewsHandedTo(drawnFrameViews(pushed, standing(), opened.store), seat, kept);
  };
  /** Whether a seat is handed the declaration whole: it keeps the app, by the store's judgment and the declaration's. */
  const keepsTheWhole = (store: Store<AnySchema>, seat: Principal): boolean => isTheAuthor(store, seat) || (keepsTheApp(store, seat) && keepsTheDeclaration(store, seat));
  /** The seat a preview sits in unasked: a person holding every role the app declares, as `previewPrincipal` makes it — the declaration's author, on this machine. */
  const isTheAuthor = (store: Store<AnySchema>, seat: Principal): boolean => {
    if (seat.shared === true || seat.linkVisitor === true || seat.onBehalfOf !== undefined || isBounded(seat) || seat.kind !== "human") return false;
    const held = new Set(seat.roles ?? []);
    const roles = store.policy?.roles ?? [];
    return roles.length > 0 ? roles.every((role) => held.has(role)) : store.policy === undefined;
  };

  /*
   * A FORM FOR A VISITOR (Roadmap f-public-forms), at `/forms/<name>`: the
   * page asks for the document with `?form=<name>` and is handed a visitor
   * minted for this one answer (`form:<uuid>`) in place of the preview's
   * seat, with the state that visitor is served — which, for a form
   * `graview check` passes, is nothing of the app. Abuse limits and who may
   * open the form are a host's, not the preview's.
   */
  /*
   * THE DECLARATION AS THE SEAT MAY SEE IT: what is handed with the
   * document, for a seat that does not keep the app, is the document its
   * sight reaches (`declarationSeenBy`) and the app compiled from that —
   * kept while the document and what the seat is kept from stay as they
   * were. Whoever keeps the app is handed it whole; an app in code is
   * handed as its module.
   */
  let seenKept: { readonly of: string; readonly kept: string; readonly seat: string; readonly handed: string } | undefined;
  const handedTo = (seat: Principal): string | undefined => {
    if (code || !opened) return handed;
    const store = opened.store as unknown as Store<AnySchema>;
    const keeps = keepsTheWhole(store, seat);
    // Who set each workflow: the declaration's author on this machine, and whoever else `declarationSeenBy` says is shown it.
    const seesSetters = isTheAuthor(store, seat) ? true : undefined;
    if (keeps && (seesSetters || withoutWorkflowSetters(document) === document)) return handed;
    const frames = keeps ? undefined : pushed ? new Set(framesNow(seat).map((view) => view.name)) : undefined;
    const kept = keeps ? "whole" : `${[...store.kindsKeptFrom(seat), ...store.modules.disabledKinds].sort().join(",")}|${frames ? [...frames].sort().join(",") : "*"}`;
    // Judged by its kind, roles and bounds: a visitor minted for each answer is the same seat to it.
    const key = JSON.stringify([seat.kind, seat.roles ?? [], seat.shared === true, seat.linkVisitor === true, seat.boundBy ?? null, seat.onBehalfOf ?? null]);
    if (seenKept && seenKept.of === handed && seenKept.kept === kept && seenKept.seat === key) return seenKept.handed;
    const said = JSON.parse(handed) as Record<string, unknown>;
    const seen = withHostViewsHanded(declarationSeenBy(document as never, store, seat, { keeps, ...(seesSetters ? { seesSetters } : {}) }), frames);
    let answer = handed;
    if (seen !== document) {
      const again = compileDocument(seen, marked);
      if (!again.ok) {
        // What went wrong is the host's to read; the seat is told only that its app was not prepared.
        console.error(`graview preview: the declaration as a seat may see it does not compile:\n${sayFindings(again.findings)}`);
        return undefined;
      }
      answer = JSON.stringify({ ...said, document: seen, compiled: serializeCompiled(again) });
    }
    seenKept = { of: handed, kept, seat: key, handed: answer };
    return answer;
  };

  /** What a seat whose declaration could not be prepared is answered: nothing of why, which the host's log says. */
  const notPrepared = (): Response => new Response(JSON.stringify({ error: NOT_PREPARED }), { status: 500, headers: { "content-type": "application/json", "cache-control": "no-store" } });

  const formHanded = async (name: string): Promise<Response> => {
    if (!app.forms?.[name]) {
      const forms = Object.keys(app.forms ?? {});
      return new Response(JSON.stringify({ error: `There is no form called "${name}"${forms.length ? `: the forms are ${forms.join(", ")}` : ": the app declares none"}.` }), { status: 404, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    const visitor = formVisitor(app, name, `form:${randomUUID()}`);
    const handedNow = handedTo(visitor);
    if (handedNow === undefined) return notPrepared();
    const said = JSON.parse(handedNow) as Record<string, unknown>;
    const answered = opened ? await opened.handle(new Request(`http://localhost${STATE_PATH}`, { headers: seatHeaders(visitor) })) : undefined;
    const state = answered?.ok ? JSON.parse(await answered.text()) : undefined;
    const { draftView: _draft, ...rest } = said;
    return new Response(JSON.stringify({ ...rest, principal: visitor, form: name, ...(state === undefined ? {} : { state }) }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
  };

  /** The apps this app's relations to another app's kinds go to; every app, where one goes to any record in any app (`*`, Graview HQ feature:f-any-record-reference). */
  const linkedAddresses = new Set(app.schema.definitions.flatMap((definition) => [...linkedRelations(definition).values()].map((relation) => relation.address)));
  const linksAnyApp = linkedAddresses.has(ANY_APP);
  /** A record of another app, for the page: read for the seat the page sits in, and only when that is the seat `linked` reads as. */
  const linkedAnswered = async (request: Request): Promise<Response> => {
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    if (request.method !== "POST") return json(405, { refused: "A record of another app is POSTed for, as JSON." });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json(400, { refused: "A question about a record of another app is JSON." });
    }
    const question = linkedQuestionOf(body);
    if ("refused" in question) return json(400, question);
    // Only the apps this app's relations go to: the door is no way into every app the hub holds, unless a relation goes to any record in any app, each still read as the seat.
    const address = question.ref?.address ?? question.walk?.from.address ?? question.search?.address;
    if (address === undefined || (!linksAnyApp && !linkedAddresses.has(address))) return json(200, { answer: question.search ? [] : null });
    const asking = seatFromHeaders(request);
    const same = asking.kind === principal.kind && asking.id === principal.id && (asking.roles ?? []).join(",") === (principal.roles ?? []).join(",") && asking.credential === principal.credential && !asking.onBehalfOf && !isBounded(asking);
    // Another seat is answered as an address with no app.
    if (!options.linked || !same) return json(200, { answer: question.search ? [] : null });
    return json(200, { answer: (await options.linked(question).catch(() => null)) ?? null });
  };

  /** The preview's checkout as the hub is told it, with where it answers once it listens. */
  let hubCheckout: LocalHubCheckout | undefined = options.hub ? { path: options.hub.path, ...(options.hub.entry ? { entry: options.hub.entry } : {}), ...(options.hub.data ? { data: options.hub.data } : {}) } : undefined;
  const answer = async (request: Request): Promise<Response | undefined> => {
    if (hubCheckout && new URL(request.url).pathname === PREVIEW_HUB_PATH) {
      const answered = await localHubDoor(request.method, hubCheckout);
      return new Response(JSON.stringify(answered.body), { status: answered.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    if (new URL(request.url).pathname === LINKED_DOOR_PATH) return linkedAnswered(request);
    if (request.method !== "GET" && request.method !== "HEAD") return undefined;
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);
    const homeScreen = home.answer(request);
    if (homeScreen) return homeScreen;
    const form = url.searchParams.get("form");
    if (path === "/graview/document" && form !== null) return formHanded(form);
    if (path === "/graview/document") {
      const [state, views] = await Promise.all([stateNow(), viewsNow()]);
      const frames = framesNow().map((view) => ({ manifest: view.manifest, url: `${FRAME_VIEWS_PATH}${view.name}` }));
      const more = `${state === undefined ? "" : `,"state":${state}`}${views === undefined ? "" : `,"views":${views}`}${frames.length === 0 ? "" : `,"frameViews":${JSON.stringify(frames)}`}`;
      const seen = handedTo(principal);
      if (seen === undefined) return notPrepared();
      return new Response(more === "" ? seen : `${seen.slice(0, -1)}${more}}`, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    if (code && path === PREVIEW_APP_PATH) return new Response(code.bundle, { headers: { "content-type": TYPES[".js"]!, "cache-control": "no-store" } });
    if (pushed && path.startsWith(FRAME_VIEWS_PATH)) {
      const name = path.slice(FRAME_VIEWS_PATH.length);
      const html = framesNow().some((view) => view.name === name) ? pushed.store.html(name) : undefined;
      return html === undefined ? new Response("There is no frame view of that name here.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } }) : new Response(html, { headers: FRAME_VIEW_HEADERS });
    }
    if (path === OPENING_SCREEN_PATH) {
      const screen = openingScreen();
      return screen ? new Response(screen, { headers: { "content-type": TYPES[".html"]!, "cache-control": "no-store" } }) : new Response(`${app.name} has no opening screen: its document's brand says no splash.\n`, { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    // The host API's, where this preview answers it: never the page's.
    if (path.startsWith("/graview/") || (pushed && path.startsWith("/api/"))) return undefined;
    const file = normalize(join(root, path));
    const served = file.startsWith(root + sep) && extname(file) !== "" && existsSync(file) && statSync(file).isFile() ? file : index;
    // A visitor's form fetches no document as the preview's own seat: its head's preload of it, which the whole face reads, would hand the page every record.
    if (served === index && /^\/forms\//.test(path)) {
      const page = readFileSync(index, "utf8").replace(/<link rel="preload" href="\/graview\/document"[^>]*>\n?/g, "");
      return new Response(page, { headers: { "content-type": TYPES[".html"]!, "cache-control": "no-store" } });
    }
    return new Response(served === index ? pageHtml() : readFileSync(served), {
      headers: { "content-type": TYPES[extname(served)] ?? "application/octet-stream", "cache-control": served === index ? "no-store" : "max-age=31536000, immutable", ...(served === index && framesNow().length > 0 ? { "content-security-policy": FRAME_VIEWS_PAGE_POLICY } : {}) },
    });
  };

  const served = await serveStore({
    app: app as never,
    adapter: (options.adapter ?? createMemoryAdapter()) as never,
    ...(options.universe ? { universe: options.universe } : {}),
    ...(options.kindHost ? { kindHost: options.kindHost.host, ...(options.kindHost.name ? { kindHostName: options.kindHost.name } : {}) } : {}),
    ...(options.refusesLinkTo ? { refusesLinkTo: options.refusesLinkTo } : {}),
    ...(options.seed ? { seed: options.seed } : {}),
    ...(options.openTail !== undefined ? { openTail: options.openTail } : {}),
    port: options.port ?? 0,
    host,
    // On loopback only this machine reaches it; any other host is refused above unless the network is said to be trusted.
    trustSeatHeaders: true,
    // A form a view opens or sends is taken as its own page's is.
    forms: true,
    viaClaimed: viewClaimed,
    // And only its own page: a page on another site, or one rebinding its own name to this machine, may not sit in that seat.
    ownOrigin: true,
    where: options.where ?? "memory (gone when the preview stops)",
    // The page's seat may tidy every view.
    views: keeper,
    ...(pushed ? { hostApi: hostApi({ frameViews: pushed }) } : {}),
    // The page's seat may tidy every view where it keeps the app.
    // A seat that does not keep the app is told of the views it is handed: an app in code hands every one in its module.
    viewsSeenBy: (seat: Principal) => {
      if (code) return () => true;
      const names = new Set(framesNow(seat).map((view) => view.name));
      return (name: string) => names.has(name);
    },
    // Who is told how full the history is: whoever keeps the whole of it here, as for tidying its views.
    mayChangeTheApp: (seat: Principal) => opened !== undefined && keepsTheWhole(opened.store as unknown as Store<AnySchema>, seat),
    mayTidyViews: (seat: Principal) => (opened && !keepsTheWhole(opened.store as unknown as Store<AnySchema>, seat) ? { views: false, declared: false } : { views: true, declared: !code }),
    answer,
    ...(options.key !== undefined ? { key: options.key } : {}),
  });
  opened = served as unknown as ServedStore<AnySchema>;
  const url = `http://${host === "::1" ? "[::1]" : host === "0.0.0.0" ? "localhost" : host}:${served.port}`;
  if (hubCheckout && options.hub?.holds) hubCheckout = { ...hubCheckout, holder: { command: "preview", url, ...(options.key !== undefined ? { key: options.key } : {}), pid: process.pid } };
  const connections = runConnections({ readFile: readEnvFile, ...(options.connections === false ? { paused: true } : options.connections), app, store: served.store as unknown as Store<AnySchema> });
  return {
    app,
    served: served as unknown as ServedStore<AnySchema>,
    url,
    address: keyedAddress(`${url}/`, options.key),
    ...(options.key !== undefined ? { key: options.key } : {}),
    principal,
    connections,
    close: async () => {
      await connections.stop();
      await served.close();
    },
  };
}
