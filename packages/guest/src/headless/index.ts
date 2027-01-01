/*
 * RUN A WORKER VIEW HEADLESS, AND SAY WHAT IT DREW (FR-95):
 * `@graview/guest/headless`.
 *
 * Graview Cloud checks a chat's view before it applies it: does it run,
 * within its limits, against the proposer's own view of the app, and what
 * does it draw? This runs a view once, with no network and no DOM, and says
 * what it drew in the words `describePlace` says a place in (FR-89) — or
 * why it will not do, by the same reasons a page stops a view for (FR-94),
 * and two of its own: an act its manifest does not name, and an isolate
 * that could not run it.
 *
 * NEVER IN THE HOST'S OWN CONTEXT. The host supplies the isolate: `run` is
 * handed one script and one JSON string, loads the script into an isolate
 * of its choosing — a workerd isolate with no outbound network (Cloud's
 * Worker Loader), a browser worker, a worker thread's fresh context
 * (`@graview/guest/headless/node`) — calls its entry with the string, and
 * hands back the string the entry resolves with. Nothing but text crosses.
 * There is no default: without a `run`, this throws rather than run a line
 * of the view where the host's own credentials, network and data are.
 *
 * What the isolate says is not taken on its word: the host judges the
 * transcript again here — the view's messages held to its limits and
 * manifest, its drawing drawn by the open kit's own renderer into a tree of
 * plain objects, and said as a place is said.
 */
// What only a server serves a seat through (`@graview/core/serving`): a check seats a visitor and every role, as a host does.
import "@graview/core/serving";
import { HOME_SLUG, isArchived, OVERVIEW_SLUG, pluralOf, type AnySchema, type AppVideo, type BrandViews, type GraviewApp, type LinkedReader, type Principal, type Store } from "@graview/core";
import { actsFromCode } from "@graview/core/view-host";
import type { PlaceDescription } from "@graview/core/describe";
// Static, not fetched: the headless run is itself fetched where a page presses a draft, and a door to the seat's file from there split the page's first chunk.
import { placesFrom, placesOf, viewPlaceOf } from "@graview/core/seat";
import { datesPinned } from "@graview/core/revisions";
import { checkManifest, checkProposedManifest, edgesReadWithoutTheirKindsProblems, manifestActs, readsComputed, workerViewProps, type WorkerViewManifest } from "../host/manifest.js";
import { PICTURE_STAND_IN, standInPictures, type PictureServedAt } from "../host/pictures.js";
import { picturesOverBudget } from "../host/pictures-over-budget.js";
import { judgeDestination, listsOf, placeVocabulary } from "../host/links.js";
import { guestPlacesOf, placeNamed } from "../host/links-words.js";
import type { EmbedHost } from "../host/embeds.js";
import type { GuestViewInput } from "../host/session.js";
import type { ViewAudit } from "../audit/rules.js";
import type { TreeElement } from "./tree.js";
import { checkSharedViewSource, checkViewSource, SHARED_SCRIPT_SAID, withSharedScript } from "../host/view-source.js";
import type { WorkerViewLimits } from "../host/view.js";
import type { GuestPlace, GuestProps, GuestTheme } from "../protocol.js";
import { hereRefusal } from "../here.js";
import { descriptionOf, reelFacts } from "../host/theme.js";
import { judgeTranscript } from "./judge.js";
import { countsLeadingNowhere } from "./counts.js";
import { kindsRead, sightIsTotal } from "../host/total.js";
import { judgeHeadlessPress, type HeadlessPress } from "./press.js";
import type { PressCheck, PressCheckContext } from "./presses.js";
import { heldMoreClosely } from "./held.js";
import { againstKept } from "./kept-presses.js";
import { HEADLESS_ENTRY, HEADLESS_VIEW, type HeadlessFailureReason, type HeadlessInput, type HeadlessTranscript } from "./protocol.js";
import { HEADLESS_RUNTIME } from "./runtime.generated.js";

export { describeDrawing } from "./describe.js";
export type { DescribeDrawingContext, DescribedDrawing } from "./describe.js";
export { drawTranscript } from "./draw.js";
export type { DrawnTranscript } from "./draw.js";
export { judgeTranscript, sayRefusal } from "./judge.js";
export { judgeHeadlessPress } from "./press.js";
export type { HeadlessPress, HeadlessPressContext } from "./press.js";
export type { PressCheck, PressCheckContext, PressFinding, PressRun } from "./presses.js";
export { againstKept } from "./kept-presses.js";

/** What presses every control: `checkPresses` from `@graview/guest/headless/presses`, handed in so a host that never asks carries none of it. */
export type PressChecker = <S extends AnySchema>(context: PressCheckContext<S>) => Promise<PressCheck>;
export type { Judged } from "./judge.js";
export { PICTURE_STAND_IN, type PictureLeftOut } from "../host/pictures.js";
export { UNDER_THE_PICTURES_BUDGET, type PicturesOverBudget } from "../host/pictures-over-budget.js";
export type { ImageHost } from "../host/open-judge.js";
export { HEADLESS_ENTRY, HEADLESS_VIEW } from "./protocol.js";
export type { HeadlessFailureReason, HeadlessInput, HeadlessOutcome, HeadlessTranscript } from "./protocol.js";
export { createTree, TreeDocument, TreeElement, TreeText } from "./tree.js";
export { runWorkerViewForEachSeat, seatsOfPolicy } from "./seats.js";
export type { HeadlessSeat, RunForEachSeatOptions, SeatCheck, SeatsChecked } from "./seats.js";

/**
 * WHAT THE HOST'S ISOLATE IS HANDED. Load `script` into the isolate as code
 * (a classic script, or the body of a module), call the global function it
 * leaves under the name `entry` with `input`, once, and hand back the
 * string it resolves with. Stop the isolate past `timeoutMs`.
 */
export interface HeadlessPayload {
  /** The headless runtime, then the view: one strict script that loads nothing. */
  readonly script: string;
  /** The global the script leaves: call it once with `input`. */
  readonly entry: typeof HEADLESS_ENTRY;
  /** What the view is shown and held to, as JSON text. Pass it through untouched. */
  readonly input: string;
  /** How long the isolate may run, in milliseconds, before the host stops it. */
  readonly timeoutMs: number;
}

/**
 * THE HOST'S ISOLATE: run a payload where the host's own context is not.
 * Resolve with the text the entry resolved with. Reject when the isolate
 * stopped it; an error whose `reason` is `"slow"` says it ran past
 * `timeoutMs`, any other says the isolate could not run it.
 */
export type HeadlessRun = (payload: HeadlessPayload) => Promise<string>;

/** The look a run hands the view, with the app's reel's facts where one was handed (HQ f-view-names-app-video). */
function withReel(theme: GuestTheme, reel: AppVideo | undefined): GuestTheme {
  const facts = reelFacts(reel);
  return facts ? { ...theme, reel: facts } : theme;
}

/** The look a run hands the view, with what the app is in a line where the look handed says none, as a page hands it (HQ feature:f-views-handed-app-description). */
function withDescription(theme: GuestTheme, app: { readonly brand?: { readonly subtitle?: string }; readonly purpose?: { readonly for?: string } } | undefined): GuestTheme {
  const description = theme.description === undefined ? descriptionOf({ ...(app?.brand?.subtitle !== undefined ? { subtitle: app.brand.subtitle } : {}), ...(app?.purpose?.for !== undefined ? { purpose: app.purpose.for } : {}) }) : undefined;
  return description ? { ...theme, description } : theme;
}

/** The script a host's isolate runs for a view's source: the headless runtime, then the view — after the app's shared script, where it has one — as a function handed to it at once. */
export function headlessScript(source: string, shared?: string): string {
  return `${HEADLESS_RUNTIME}\n;${HEADLESS_VIEW}(function (graview) {\n"use strict";\n${withSharedScript(source, shared)}\n});\n`;
}

/** The limits a headless run holds a view to: a page's (FR-94), and how long the isolate may take at all. */
export interface HeadlessLimits extends Pick<WorkerViewLimits, "maxSourceBytes" | "maxSharedBytes" | "maxNodes" | "messages" | "pushMs" | "pictureBytes" | "picturesBytes"> {
  /** How long the whole run may take in the isolate, loading included, in milliseconds. 5 000 by default. */
  readonly runMs?: number;
}

export interface RunWorkerViewHeadlessOptions<S extends AnySchema> {
  /** The view: its manifest, and its plain source against the `graview` global (FR-96). */
  readonly manifest: WorkerViewManifest;
  readonly source: string;
  /**
   * The app's shared view script (HQ feature:f-views-share-derived-logic),
   * run before `source` in the same isolate and against the same `graview`
   * global, as the page runs it: judged as a view's source is, and to
   * `maxSharedBytes` of its own, and named in what is said of it.
   */
  readonly shared?: string;
  /** The store, seated as the one principal the view is run for: it is handed their sight, cut to its manifest (FR-91). */
  readonly store: Store<S>;
  readonly principal: Principal;
  /** The isolate the host picked. Required: there is no in-process fallback. */
  readonly run: HeadlessRun;
  /** Where the view is drawn: the record, or the members, a face would hand it. Every member the seat sees by default. */
  readonly input?: GuestViewInput;
  /**
   * HOW RECORDS OF OTHER APPS ARE READ FOR `principal` (HQ
   * feature:f-linked-records-in-views): a reader the host made for this
   * seat, answers in (`linkedReads(host, viewer)`, each asked first). Left
   * out, a far record the view reads is handed as not read.
   */
  readonly linked?: LinkedReader;
  /** The app's look. A light one in the framework's own colors by default. */
  readonly theme?: GuestTheme;
  /**
   * The app's own video (HQ f-view-names-app-video), as the live host is
   * handed it: its facts reach the view in `props.theme.reel`, and each
   * `<graview-video data-app="reel">` it places is listed in `videos`. None
   * handed, such an element is said among the run's problems.
   */
  readonly reel?: AppVideo;
  /**
   * What every view of the app inherits (`Brand.views`, Roadmap
   * f-app-wide-view-theme), as the live host takes it: its stylesheet is
   * drawn in the layer after the view's own in the run's `css`, so a picture of the
   * view is dressed as the page dresses it. Its refusals are the checker's
   * to say (`brand-views-css`), not this view's.
   */
  readonly brand?: { readonly views?: BrandViews };
  /** `false`: the run draws none of the view's own faces, as a page whose host says so does (`MountWorkerViewOptions.ownFaces`), and says each refused. */
  readonly ownFaces?: boolean;
  /**
   * The app's named places, which the view may link to (FR-93): a guest's
   * (`as`) or an app's as `placesOf` lists them (`slug`). A place handed
   * without its kind is read from `app` — or, without it, from the kinds'
   * lists and the views' places the run knows — and one that cannot be is
   * refused by name, never dropped (Roadmap
   * headless-view-check-drops-places-without-a-kind). Only the home and the
   * Scene are over no kind.
   */
  readonly places?: readonly (GuestPlace | { readonly slug: string; readonly title: string; readonly kind?: string | null })[];
  /**
   * The declaration the store was made from. Handed, a place without its
   * kind is read from the app's own places (`placesOf`), which cannot be
   * wrong about it.
   */
  readonly app?: GraviewApp<S>;
  /**
   * THE VIEWS THE HOST KEEPS (Roadmap f-check-view-places), by their
   * manifests — the same list `describePlace` and `placesOf` take: each
   * titled view of many is a place at `/places/<its title as a slug>`, as
   * the router gives it, and a `data-place` or `graview.navigate` naming
   * one is no problem. Handed (even empty), a name none of the places is
   * is said as going nowhere; left out, the run does not know the host's
   * views' places, and says such a name as a doubt rather than as certain.
   * The view being run is a place of its own when it is titled, either way.
   */
  readonly views?: readonly { readonly name: string; readonly title?: string; readonly attach: string; readonly cardinality?: "one" | "many"; readonly hidden?: boolean }[];
  readonly limits?: HeadlessLimits;
  /**
   * Where the host serves a picture smaller (`HostFiles.picture`, Graview HQ
   * f-view-pictures-budget-counts-served-copy): asked with the width the
   * page fetches each picture at on a sharp screen, so the run reckons the
   * pictures budget at what the copy weighs, as the page does. Unsaid, each
   * picture is reckoned as its record says it.
   */
  readonly picture?: PictureServedAt;
  /**
   * The view is one already kept, judged as it stands (HQ
   * f-view-check-refuses-unread-relation-kind): a relation it reads whose
   * far kind its manifest never hands it is among its problems, with the
   * key a host files it by once (`farKindKey`), as its page says it. By
   * default a run is a check before a view is kept, and refuses it, naming
   * the relation and the kind to add to `reads.kinds`.
   */
  readonly standing?: boolean;
  /** The providers a view may play a video from, as the live host says it (WorkerViewOptions.embeds): both unsaid. */
  readonly embeds?: EmbedHost;
  /** The `https:` origins a view's images may come from by address, as the live host lists them (WorkerViewOptions.images). */
  readonly images?: { readonly origins: readonly string[] };
  /** The `https:` origins a view's links may go to beyond what it was handed, as the live host lists them (WorkerViewOptions.links). */
  readonly links?: { readonly origins: readonly string[] };
  /**
   * Where the app's own images live, as the live host says it
   * (WorkerViewOptions.asset): given, an image by the path `add_image`
   * answered — or under the app's base, or by `origin`'s address for it —
   * is drawn, as the page draws it. Nothing is loaded in a run. Left out,
   * such an image is refused, and the refusal names `asset`.
   */
  readonly asset?: (path: string) => string | undefined;
  /** The origin the app's page is served on (`https://<workspace>.graview.app`): the page's own address for one of its images is that image. */
  readonly origin?: string;
  /**
   * The width it is said at, in CSS pixels, as `describePlace` takes it:
   * 1440 by default. Nothing is laid out headless, so it changes the words
   * "phone" and "wide", never what is listed.
   */
  readonly width?: number;
  /**
   * PRESS IT (0.1.45): once it has drawn, press the first element this
   * selector matches, as `graview.on` matches one — a card, a button bound
   * to an act, a `<span role="button">` — and say what the live host would
   * do there (`HeadlessDescribed.pressed`): the link it follows, the act it
   * asks for with the arguments it carries and whether this seat's store
   * would apply it, or the refusal; and what the view's code did when it
   * heard the click. Nothing is applied. `typed` is what the person typed
   * or picked, by field name; every other field holds what the view left
   * in it, or what the host fills from the record.
   */
  readonly press?: string | { readonly selector: string; readonly typed?: Readonly<Record<string, string | number | boolean>> };
  /**
   * WHERE IN ITSELF IT STANDS (`graview.here`): the place an address would
   * hand it on arrival, as `props.here` — a tab, an open record — so a run
   * says what a link somebody copied opens on. A run has no address: a
   * place the view then asks to keep is held for the run and handed back,
   * as the page's host does. One no view may keep is handed as none.
   */
  readonly here?: string;
  /**
   * AUDIT IT (Roadmap f-view-a11y-audit): once it has drawn, hold what it
   * drew to the accessibility rules a drawing alone can be held to
   * (`@graview/guest/audit`), as the host would draw it on a page, with what
   * it hears a click on — and say which rules need a browser and did not run.
   */
  readonly audit?: boolean;
  /**
   * With `audit`, hand back the tree it drew — with the host's marks the
   * audit gave it — and the elements it hears a click on, for the rules that
   * need a page (`graview view check --audit --browser`, which writes it out
   * as markup with `markupOf`).
   */
  readonly drawing?: boolean;
  /**
   * PRESS EVERY CONTROL (Roadmap f-views-work-end-to-end): once it has
   * drawn, every bound act, field that saves, link, jump, file link and
   * control it drew is pressed as the live host would take it — a control
   * only its own code hears in a run of its own — and one that goes
   * nowhere, throws or is refused is a problem with a plain finding
   * (`HeadlessDescribed.presses`). Nothing is applied. What a view is kept
   * on: `graview view check` presses every one, and so may a host's gate.
   * Handed the checker — `checkPresses` from
   * `@graview/guest/headless/presses`, an entry of its own — so a host's
   * bundle that never presses carries none of it.
   */
  readonly presses?: PressChecker | { readonly check: PressChecker; readonly maxRuns?: number };
  /**
   * THE VERSION KEPT BEFORE THIS ONE (HQ f-view-select-prefill): with
   * `presses`, a revision of a kept view is judged on the controls it adds
   * or changes. The kept version is run the same way — same store, seat and
   * record, judged as standing — and a control that fails there the same way
   * is `standing` (`PressCheck.standing`), said among the problems and never
   * failing the check. Its manifest, where it differs, beside its source.
   */
  readonly kept?: { readonly source: string; readonly manifest?: WorkerViewManifest };
}

/** What a headless run drew: its tree, with the host's marks, and the elements in it the view hears a click on. */
export interface HeadlessDrawing {
  readonly root: TreeElement;
  readonly clicked: readonly TreeElement[];
}

/** Why a view will not do, and a sentence saying it. */
export interface HeadlessFailure {
  readonly ok: false;
  readonly reason: HeadlessFailureReason;
  readonly detail: string;
  /** What it sent before it was stopped, when it got that far. */
  readonly transcript?: HeadlessTranscript;
}

/** What a view drew for one seat, said as a place is said. */
export interface HeadlessDescribed {
  readonly ok: true;
  /** In `describePlace`'s shape (FR-89), drawn by `view:<name>`. */
  readonly description: PlaceDescription;
  /** What it was shown. */
  readonly props: GuestProps;
  /** What it sent: every batch it drew, its stylesheet, the acts it asked for and where it asked to go. */
  readonly transcript: HeadlessTranscript;
  /** Its stylesheets as a page draws them, judged: the view's in the order it gave them, and the app's own for every view (`brand.views.css`) in the layer that wins over them (host/cascade.ts). What a picture of the drawing is styled with. */
  readonly css: string;
  /** What the press `options.press` asked for would do, judged as the live host would: the description is of what it drew before it. */
  readonly pressed?: HeadlessPress;
  /** What `options.audit` found in what it drew, before any press. */
  readonly audit?: ViewAudit;
  /** What it drew, as markup, when `options.drawing` asked with `options.audit`. */
  readonly drawing?: HeadlessDrawing;
  /** Every control it drew, pressed, when `options.presses` asked: each failing one is among the description's problems too. */
  readonly presses?: PressCheck;
}

export type HeadlessResult = HeadlessDescribed | HeadlessFailure;

/** The framework's own look, light, for a run that is handed none. */
export const HEADLESS_THEME: GuestTheme = {
  scheme: "light",
  accent: "#2f7d8c",
  ground: "#f6f8f9",
  panel: "#ffffff",
  ink: "#14212b",
  inkMuted: "#4f6470",
  edge: "rgba(20, 33, 43, 0.14)",
  fontBody: "system-ui, sans-serif",
  fontDisplay: "system-ui, sans-serif",
  fontMono: "ui-monospace, monospace",
  radius: "12px",
};

const failed = (reason: HeadlessFailureReason, detail: string, transcript?: HeadlessTranscript): HeadlessFailure => ({ ok: false, reason, detail, ...(transcript ? { transcript } : {}) });
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const REASONS: readonly HeadlessFailureReason[] = ["manifest", "source", "refused", "error", "silent", "nodes", "flood", "slow", "act", "isolate"];

/** A transcript as an isolate said it, held to its shape: anything else is no transcript. */
function transcriptOf(value: unknown): HeadlessTranscript | undefined {
  if (!isRecord(value)) return undefined;
  const { renders, sheets, asked, went, ms, logs, messages, gestures, pressed, clicks } = value;
  if (!Array.isArray(renders) || !renders.every(Array.isArray) || !Array.isArray(asked) || !Array.isArray(went) || !Array.isArray(logs)) return undefined;
  if (typeof ms !== "number" || typeof messages !== "number" || (sheets !== undefined && !(Array.isArray(sheets) && sheets.every((one) => typeof one === "string")))) return undefined;
  return {
    renders: renders as unknown[][],
    ...(Array.isArray(sheets) ? { sheets: sheets as string[] } : {}),
    asked: asked.filter(isRecord).map((one) => ({ name: String(one["name"]), args: one["args"] })),
    went: went.filter(isRecord).flatMap((one): HeadlessTranscript["went"][number][] => {
      const section = typeof one["section"] === "string" ? { section: one["section"] } : {};
      const where = one["where"] !== undefined ? { where: one["where"] } : {};
      if (typeof one["record"] === "string") return [{ record: one["record"], ...where, ...section }];
      if (typeof one["place"] === "string") return [{ place: one["place"], ...where, ...section }];
      return [];
    }),
    ms,
    logs: logs.map(String).slice(0, 50),
    messages,
    ...(Array.isArray(clicks) ? { clicks: clicks.filter((one): one is string => typeof one === "string").slice(0, 2_000) } : {}),
    ...(Array.isArray(gestures) ? { gestures: gestures.filter(isRecord).slice(0, 32).map((one) => ({ event: String(one["event"]), selector: String(one["selector"]) })) } : {}),
    ...(isRecord(pressed) && typeof pressed["selector"] === "string" && [pressed["asked"], pressed["went"], pressed["renders"]].every((n) => typeof n === "number")
      ? { pressed: { selector: pressed["selector"], ...(typeof pressed["target"] === "string" ? { target: pressed["target"] } : {}), asked: pressed["asked"] as number, went: pressed["went"] as number, renders: pressed["renders"] as number } }
      : {}),
  };
}

/**
 * WHAT ITS GESTURES NEED (0.1.42): a view that listens for a wheel, a drag
 * or a pinch hears one only where its manifest says `gestures: true`; and
 * one that says it and listens for none has nothing for the host to send.
 */
function gestureProblems(manifest: WorkerViewManifest, transcript: HeadlessTranscript): { at: string; says: string }[] {
  const bound = transcript.gestures ?? [];
  if (bound.length > 0 && manifest.gestures !== true) {
    const said = bound.map((one) => `${one.event} on "${one.selector}"`).join(", ");
    return [{ at: "gestures", says: `It listens for ${said}, and its manifest does not say "gestures": true: the host forwards no wheel, drag or pinch, and the page scrolls under it. Say "gestures": true in the manifest.` }];
  }
  if (bound.length === 0 && manifest.gestures === true) return [{ at: "gestures", says: 'Its manifest says "gestures": true, and it listens for no wheel, drag or pinch: graview.on("wheel" | "drag" | "pinch", selector, …) is where the host sends one.' }];
  return [];
}

/** The seat a description is for, said as `describePlace` says it. */
const seatOf = (principal: Principal) => (principal.kind === "system" ? "the system" : (principal.roles ?? []).length > 0 ? (principal.roles ?? []).join(", ") : principal.kind);
const slugOf = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * EVERY HANDED PLACE WITH ITS KIND. The vocabulary reads a place over a
 * kind; one handed with none used to be passed over without a word, so a
 * host that handed `{ slug, title }` saw every lens the app declares said
 * as missing (2026-10-28). Its kind is read from the app's own places when
 * the slug is one of them — the declaration's, when the host hands `app`;
 * the kinds' lists and the views' places otherwise — and a slug that is
 * none of them is refused here, by name, rather than checked against
 * nothing. The home and the Scene are over no kind, and stay so.
 */
async function withKinds<S extends AnySchema>(
  handed: readonly unknown[],
  from: { readonly schema: AnySchema; readonly app?: GraviewApp<S>; readonly views: readonly { readonly name: string; readonly title?: string; readonly attach: string; readonly cardinality?: "one" | "many"; readonly hidden?: boolean }[] },
): Promise<readonly unknown[]> {
  const kindless = (one: unknown) => typeof one === "object" && one !== null && !(typeof (one as { kind?: unknown }).kind === "string" && (one as { kind: string }).kind.length > 0);
  const wordOf = (one: object) => {
    const { as, slug } = one as { as?: unknown; slug?: unknown };
    return typeof as === "string" && as.length > 0 ? as : typeof slug === "string" && slug.length > 0 ? slug : undefined;
  };
  const missing = handed.filter((one) => kindless(one) && ![undefined, HOME_SLUG, OVERVIEW_SLUG].includes(wordOf(one as object)));
  if (missing.length === 0) return handed;
  const known = from.app ? placesOf(from.app, { views: from.views }) : placesFrom(from.schema, from.views.flatMap((view) => viewPlaceOf(view) ?? []));
  const kindOf = (one: object) => known.find((each) => each.slug === wordOf(one) && each.kind !== null);
  const unknown = missing.filter((one) => !kindOf(one as object)).map((one) => `"${wordOf(one as object)}"`);
  if (unknown.length > 0) {
    const slugs = unknown.length === 1 ? "that slug" : "those slugs";
    const where = from.app ? `the app declares no place by ${slugs}` : `no kind's list or view the run holds is at ${slugs}, and the app, which would say its lenses, was not handed (\`app\`)`;
    throw new TypeError(`runWorkerViewHeadless was handed the place${unknown.length === 1 ? "" : "s"} ${unknown.join(", ")} without ${unknown.length === 1 ? "its kind" : "their kinds"}, and ${where}: hand each place's \`kind\` as \`placesOf(app)\` lists it, or the app.`);
  }
  return handed.map((one) => {
    if (!missing.includes(one)) return one;
    const place = kindOf(one as object)!;
    return { ...(one as object), kind: place.kind, ...(place.over ? { over: place.over } : {}) };
  });
}

/**
 * RUN A WORKER VIEW ONCE, HEADLESS, IN THE HOST'S ISOLATE, AND SAY WHAT IT
 * DREW FOR ONE SEAT. The manifest is checked against the app and the
 * source against what a view may say before anything runs; the view is
 * handed the seat's sight cut to its manifest; what comes back is judged
 * here, in the host's context, from the transcript alone.
 */
export async function runWorkerViewHeadless<S extends AnySchema>(options: RunWorkerViewHeadlessOptions<S>): Promise<HeadlessResult> {
  if (typeof options.run !== "function") {
    throw new TypeError("runWorkerViewHeadless runs a view only in an isolate the host supplies (`run`); it never runs one in the host's own context.");
  }
  const { manifest, source, store, principal } = options;
  /* The server's own budget: fixed, never fitted to a device as the page's is (host/device-pace.ts) — a headless run has no device but the host's. */
  const limits = {
    maxSourceBytes: options.limits?.maxSourceBytes ?? 256_000,
    maxSharedBytes: options.limits?.maxSharedBytes ?? 256_000,
    maxNodes: options.limits?.maxNodes ?? 25_000,
    messages: options.limits?.messages ?? 120,
    pushMs: options.limits?.pushMs ?? 1_000,
    runMs: options.limits?.runMs ?? 5_000,
  };
  /* A check before a view is kept refuses a relation it reads whose far kind it is never handed; a run of a view kept already says it among its problems, with its key (HQ f-view-check-refuses-unread-relation-kind). */
  const declared = options.app ? (options.app.forms ?? {}) : undefined;
  const findings = options.standing ? checkManifest(manifest, store, declared) : checkProposedManifest(manifest, store, declared);
  if (findings.length > 0) return failed("manifest", findings.join(" "));
  if (typeof source !== "string") return failed("source", "A view's source is text.");
  if (new TextEncoder().encode(source).length > limits.maxSourceBytes) return failed("source", `Its code is longer than the ${limits.maxSourceBytes.toLocaleString("en-US")} bytes a view may be.`);
  const unloadable = checkViewSource(source);
  if (unloadable.length > 0) return failed("source", unloadable.join(" "));
  const { shared } = options;
  if (shared !== undefined) {
    if (typeof shared !== "string") return failed("source", `${SHARED_SCRIPT_SAID} is text.`);
    if (new TextEncoder().encode(shared).length > limits.maxSharedBytes) return failed("source", `${SHARED_SCRIPT_SAID} is longer than the ${limits.maxSharedBytes.toLocaleString("en-US")} bytes it may be.`);
    const unloadableShared = checkSharedViewSource(shared);
    if (unloadableShared.length > 0) return failed("source", unloadableShared.join(" "));
  }

  /* A guest's places or an app's as `placesOf` lists them: each by its slug and title, never "undefined" (2026-10-15). */
  /* And each titled view's place — the host's kept views', and this view's own — by the slug the router gives it (`viewPlaceOf`). */
  const viewPlaces = [...(options.views ?? []), manifest].flatMap((view) => viewPlaceOf(view) ?? []).map((place) => ({ as: place.as, title: place.title, kind: place.kind }));
  /* Read through the one vocabulary (FR-235) — the Scene, the home, each kind's list the seat sees, each titled place — as the live host reads them, so the check and the page agree. */
  const kept = new Set([...store.kindsKeptFrom(principal), ...store.modules.disabledKinds]);
  const handedPlaces = await withKinds(options.places ?? [], { schema: store.schema, ...(options.app ? { app: options.app } : {}), views: [...(options.views ?? []), manifest] });
  const places = placeVocabulary(store.schema, [...handedPlaces, ...viewPlaces], { kept });
  const placesUnsure = options.views === undefined;
  /* A record's computed values beside its fields, as the page hands them (Roadmap f-computed-in-views). */
  const computed = readsComputed(store, manifest) ? (await import("../host/computed.js")).computedOn(store.schema, { timeZone: store.appTimeZone, today: () => store.today() }) : undefined;
  /* What a view keeps for somebody is theirs: a headless run, told to an agent or a check, is handed none of it. */
  const shown = { ...workerViewProps(store, principal, { manifest, ...(options.input ? { input: options.input } : {}), ...(options.linked ? { linked: options.linked } : {}), theme: withReel(withDescription(options.theme ?? HEADLESS_THEME, options.app), options.reel), places: guestPlacesOf(places), ...(computed ? { computed } : {}) }), mine: {}, ...(typeof options.here === "string" && options.here !== "" && hereRefusal(options.here) === undefined ? { here: options.here } : {}) };
  /*
   * A view that asks for pictures (FR-175) is handed each picture without
   * the host's path (a document's preview among them). Headless, no bytes are fetched, so a picture comes with a
   * stand-in `src` — a blank image — as it comes once the host has made it
   * on the page: the view's `<img>` is drawn and judged as it will be there.
   * A picture the page would leave out before fetching it — heavier than
   * the host fetches, or past what it said is the most — comes with no
   * `src` and the page's sentence, which the run says among its problems
   * (FR-192). The page fetches a worker view's pictures as they come into
   * sight (Graview HQ f-view-pictures-lazy), so the budget is reckoned for
   * its first screen: what that holds past it is the finding below.
   */
  const handed = manifest.pictures
    ? standInPictures(shown, { view: `"${manifest.title ?? manifest.name}"`, pictures: manifest.pictures, standIn: PICTURE_STAND_IN, inSight: true, ...(options.picture ? { picture: options.picture } : {}), limits: { ...(options.limits?.pictureBytes !== undefined ? { pictureBytes: options.limits.pictureBytes } : {}), ...(options.limits?.picturesBytes !== undefined ? { picturesBytes: options.limits.picturesBytes } : {}) } })
    : { props: shown, left: [], besides: [] };
  const props = handed.props;
  /*
   * OVER ITS PICTURES BUDGET (Graview HQ f-view-pictures-under-budget): the
   * pictures past it said once, as one finding naming each, by its code and
   * a key a host files it once by — not a sentence a picture.
   */
  const over = "past" in handed && handed.past ? picturesOverBudget(`"${manifest.title ?? manifest.name}"`, handed.past) : undefined;
  const overBudget = over ? [{ at: "pictures", code: over.code, key: `${over.code}:${manifest.name}`, says: over.says, pictures: over.left }] : [];
  const input: HeadlessInput = {
    props,
    acts: manifestActs(manifest).map((one) => one.as ?? one.act),
    ...(manifest.accepts ? { accepts: manifest.accepts.map(({ kind, field }) => ({ kind, field })) } : {}),
    places: places.map((place) => ({ as: place.as, title: place.title })),
    ...(placesUnsure ? { placesUnsure: true } : {}),
    ...(options.images ? { imageOrigins: [...options.images.origins] } : {}),
    ...(options.embeds ? { embeds: [...options.embeds.providers] } : {}),
    ...(options.links ? { linkOrigins: [...options.links.origins] } : {}),
    ...(options.asset ? { assets: true } : {}),
    ...(options.origin ? { origin: options.origin } : {}),
    lists: listsOf(store.schema, new Set([...store.kindsKeptFrom(principal), ...store.modules.disabledKinds])).flatMap((list) => [list.slug, list.kind]),
    limits: { maxNodes: limits.maxNodes, messages: limits.messages, pushMs: limits.pushMs },
    ...(options.press !== undefined ? { press: { selector: typeof options.press === "string" ? options.press : options.press.selector } } : {}),
  };

  /* The isolate, the host's: past `runMs` it is stopped, whatever its runner does. */
  const runIsolate = async (given: HeadlessInput, script = headlessScript(source, shared)): Promise<HeadlessFailure | { readonly ok: true; readonly transcript: HeadlessTranscript }> => {
    let text: string;
    let stop: ReturnType<typeof setTimeout> | undefined;
    try {
      const ran = options.run({ script, entry: HEADLESS_ENTRY, input: JSON.stringify(given), timeoutMs: limits.runMs });
      const late = new Promise<never>((_, reject) => {
        stop = setTimeout(() => reject(Object.assign(new Error("past runMs"), { reason: "slow" })), limits.runMs + 1_000);
      });
      text = await Promise.race([ran, late]);
    } catch (error) {
      if (isRecord(error) && error["reason"] === "slow") return failed("slow", `It ran longer than the ${limits.runMs.toLocaleString("en-US")} ms a headless run may take.`);
      return failed("isolate", `The isolate could not run it: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      if (stop !== undefined) clearTimeout(stop);
    }
    let outcome: unknown;
    try {
      outcome = JSON.parse(String(text));
    } catch {
      return failed("isolate", "The isolate answered with something that is not an outcome.");
    }
    if (!isRecord(outcome)) return failed("isolate", "The isolate answered with something that is not an outcome.");
    const transcript = transcriptOf(outcome["transcript"]);
    if (outcome["ok"] !== true) {
      const reason = REASONS.includes(outcome["reason"] as HeadlessFailureReason) ? (outcome["reason"] as HeadlessFailureReason) : "isolate";
      return failed(reason, typeof outcome["detail"] === "string" ? outcome["detail"].slice(0, 2_000) : "It failed, and the isolate did not say why.", transcript);
    }
    if (!transcript) return failed("isolate", "The isolate answered without what the view sent.");
    return { ok: true, transcript };
  };
  const first = await runIsolate(input);
  /* The isolate could not read the two joined: where the shared script alone cannot be read either, it is the shared script's to fix, and said so. */
  if (!first.ok && first.reason === "isolate" && shared !== undefined) {
    const alone = await runIsolate(input, headlessScript("", shared));
    if (!alone.ok && alone.reason === "isolate") return failed("source", `${SHARED_SCRIPT_SAID} could not be read: ${alone.detail}`);
  }
  if (!first.ok) return first;
  const transcript = first.transcript;

  /* Judged again here, from the transcript alone — what it drew before a press it was asked for, and every act it asked for. */
  const pressedAt = options.press !== undefined ? transcript.pressed : undefined;
  const lent = (options.brand?.views?.fonts ?? []).map((font) => font.family);
  const judged = judgeTranscript(pressedAt ? { ...transcript, renders: transcript.renders.slice(0, pressedAt.renders) } : transcript, input, { ...(options.brand?.views?.css ? { theme: options.brand.views.css } : {}), ...(lent.length > 0 ? { lent } : {}), ...(options.ownFaces === false ? { ownFaces: false } : {}) });
  if (!judged.ok) return failed(judged.reason, judged.detail, transcript);
  /*
   * A FILTER OR A SECTION IT ASKED FOR, held to the kind here, where the
   * schema is: a filter on a field the kind does not have goes nowhere, and
   * says so, as the live host says it (FR-93). Where it goes is the
   * transcript's judging above.
   */
  const shownIds = new Set([...(props.node ? [props.node.id] : []), ...(props.nodes ?? []).map((node) => node.id)]);
  const lists = listsOf(store.schema, new Set([...store.kindsKeptFrom(principal), ...store.modules.disabledKinds]));
  const narrowing: { at: string; says: string }[] = [];
  for (const went of transcript.went) {
    if (!("where" in went) && !("section" in went)) continue;
    const outcome = judgeDestination(went, { sees: (id) => shownIds.has(id), places, lists, schema: store.schema });
    const known = "place" in went ? placeNamed(input.places, went.place) !== undefined || (input.lists ?? []).includes(went.place) : true;
    if (!outcome.ok && known) narrowing.push({ at: "navigate", says: outcome.says });
  }
  const typed = typeof options.press === "object" && options.press.typed ? { typed: options.press.typed } : {};
  const pressed = pressedAt ? judgeHeadlessPress(pressedAt, judged.drawn, transcript, { store, principal, manifest, shown: shownIds, places, lists, ...(placesUnsure ? { placesUnsure: true } : {}), ...typed }) : undefined;
  /* A press that lands on nothing, or in a link that goes nowhere, is a problem with the view; one the seat is refused is the answer asked for. */
  const pressProblems = pressed && (!pressed.element || pressed.lost) ? [{ at: `press "${pressed.selector}"`, says: pressed.lost ?? pressed.says }] : [];
  /* Every control, pressed (Roadmap f-views-work-end-to-end): a control only the view's code hears is pressed in a run of its own. */
  let presses: PressCheck | undefined;
  if (options.presses) {
    /* What it drew before any press: `judged` is of that already. */
    const drawn = judged.drawn;
    const checkPresses = typeof options.presses === "function" ? options.presses : options.presses.check;
    presses = await checkPresses({
      store,
      principal,
      manifest,
      shown: shownIds,
      places,
      lists,
      ...(placesUnsure ? { placesUnsure: true } : {}),
      ...(options.app ? { app: options.app } : {}),
      drawn,
      clicks: transcript.clicks ?? [],
      ...(typeof options.presses === "object" && options.presses.maxRuns !== undefined ? { maxRuns: options.presses.maxRuns } : {}),
      rerun: async (target) => {
        const ran = await runIsolate({ ...input, press: { selector: `[data-graview-check="${target}"]`, target } });
        return ran.ok ? ran : { ok: false, reason: ran.reason, detail: ran.detail };
      },
    });
  }
  /* A revision of a kept view (HQ f-view-select-prefill): what failed in the kept version already is said, not refused. */
  const keptUnrun: { at: string; says: string }[] = [];
  if (presses && options.kept) {
    const { kept: _kept, press: _press, audit: _audit, drawing: _drawing, ...same } = options;
    const before = await runWorkerViewHeadless({ ...same, standing: true, source: options.kept.source, manifest: options.kept.manifest ?? manifest });
    if (before.ok && before.presses) presses = againstKept(presses, before.presses);
    else keptUnrun.push({ at: "kept", says: `The kept version did not run (${before.ok ? "no presses" : `${before.reason}: ${before.detail.slice(0, 200)}`}), so every control is judged as new.` });
  }
  const title = manifest.title ?? manifest.name;
  /* A day the source pins — `TODAY = "2026-11-01"`, "Tomorrow · Mon 2 Nov" — said against the app's today, so a view frozen on the day it was written is caught (Roadmap f-views-know-today). */
  /* A day pinned in the shared script is said as the shared script's, not this view's. */
  const pinnedIn = (text: string, title: string) => (props.today ? datesPinned(text, { today: props.today, title, ...(props.locale ? { locale: props.locale } : {}) }) : []);
  const pinned = [...pinnedIn(source, manifest.attach === "home" ? "Home" : title), ...(shared === undefined ? [] : pinnedIn(shared, SHARED_SCRIPT_SAID))];
  /*
   * AN ACT FROM ITS OWN CODE WHERE SOME MEMBERS MAY NOT SEE SOME RECORDS
   * (Graview HQ feature:f-sights-sharp-edges): the host refuses it unless a
   * person pressed it, so a view that asks from a click handler does nothing.
   */
  // A view files are dropped on may act from its code with those files alone, which the host lets through: not said of it.
  const fromCode = !manifest.accepts && !sightIsTotal(store, kindsRead(manifest)) && (actsFromCode(source) || (shared !== undefined && actsFromCode(shared)))
    ? [{ at: "acts", key: `view-acts-from-code:${manifest.name}`, says: `It asks for acts from its own code (graview.act), and in this app some records are read only by some members, so the host refuses each of them unless a person pressed it. Bind each act to a button instead: data-act="<the act>", with data-record for its record.` }]
    : [];
  /* A count of a kind's records drawn as words that lead nowhere (HQ f-summary-figure-links-its-records): said with the link that fixes it. */
  /* A view of one record counts that record's own ("4 ingredients"), which the kind's whole list is not: it is not judged by this. */
  const ofOne = manifest.cardinality === "one" && manifest.attach !== "home";
  const seen = ofOne ? undefined : store.seenBy(principal).graph;
  const counts = seen
    ? countsLeadingNowhere(
        judged.drawn.root as unknown as TreeElement,
        lists.map(({ kind, slug }) => ({ kind, slug, plural: pluralOf(store.schema, kind), count: seen.nodesOfKind(kind as never).filter((node) => !isArchived(node)).length })),
        manifest.name,
        { clicked: new Set((transcript.clicks ?? []).flatMap((id) => judged.drawn.elementOf(id) ?? [])) },
      )
    : [];
  const problems = [...fromCode, ...heldMoreClosely(judged.drawn.root as unknown as TreeElement, store, manifest), ...edgesReadWithoutTheirKindsProblems(store, manifest).map(({ says, key }) => ({ at: "reads", says, key })), ...handed.besides.map((says) => ({ at: "pictures", code: "picture-left-out", says })), ...overBudget, ...judged.problems, ...narrowing, ...gestureProblems(manifest, transcript), ...pressProblems, ...(presses?.problems ?? []).map((one) => ({ at: `press ${one.control}`, says: one.says })), ...(presses?.standing ?? []).map((one) => ({ at: `press ${one.control}`, says: `${one.says} It failed the same way in the kept version.` })), ...pinned.map(({ at, says }) => ({ at, says })), ...counts, ...keptUnrun];
  const slug = manifest.title ? slugOf(manifest.title) : manifest.name;
  const kind = manifest.attach === "home" ? null : manifest.attach;
  const description: Omit<PlaceDescription, "text"> = {
    place: { slug: manifest.attach === "home" ? "home" : slug, title, kind, address: manifest.attach === "home" ? "/" : `/places/${encodeURIComponent(slug)}` },
    seat: seatOf(principal),
    width: options.width ?? 1440,
    variant: (options.width ?? 1440) < 640 ? "phone" : "wide",
    drawnBy: `view:${manifest.name}`,
    parts: judged.parts,
    ...(judged.videos.length > 0 ? { videos: judged.videos } : {}),
    problems,
  };
  const { placeText } = await import("@graview/core/describe");
  let audit: ViewAudit | undefined;
  let drawing: HeadlessDrawing | undefined;
  if (options.audit === true) {
    const { auditView } = await import("../audit/index.js");
    const clicked = (transcript.clicks ?? []).flatMap((id) => judged.drawn.elementOf(id) ?? []);
    audit = auditView(judged.drawn.root, { host: "pending", clicked, ...(over ? { pictures: over } : {}) });
    /* After the audit, which gave the tree the host's marks: what a page would hold. */
    if (options.drawing === true) drawing = { root: judged.drawn.root as unknown as TreeElement, clicked: clicked as unknown as TreeElement[] };
  }
  return { ok: true, description: { ...description, text: placeText(description) }, props, transcript, css: judged.drawn.css, ...(pressed ? { pressed } : {}), ...(audit ? { audit } : {}), ...(drawing ? { drawing } : {}), ...(presses ? { presses } : {}) };
}
