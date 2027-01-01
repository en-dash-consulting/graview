import { TOUCHED_FIELDS, hostWindowStateOf, touchesSaid, valuesSaid, isAnyRecordRelation, isHostRelation, isLinkedTarget, isRoomAct, linkedRelations, linkedTargetOf, isoToday, localeFor, roomsOpenToPrincipal, timeZoneFor, type AnySchema, type FileKind, type LinkedReader, type Principal, type Store } from "@graview/core";
import { declaredRolesOf, farKindsRefused, madeByFor, rolesListFindings, unhandedEdgeProblems, unhandedEdges } from "@graview/core/view-host";
// What names one standing fault of a view, core's, which a template's views are judged by too.
export { farKindKey } from "@graview/core/view-host";
import { fileFieldKind } from "./marks.js";
import type { GuestAct, GuestEdge, GuestNode, GuestPlace, GuestProps, GuestTheme } from "../protocol.js";
import type { GuestPictures } from "./pictures.js";
import { thumbRefusal } from "./picture-thumb.js";
import { choicesOf, citesFor, computedNamedAsRead, handedAsRead, occurrencesFor, plainNode, readAcross, whoIsLooking, type GuestViewInput } from "./session.js";
import { linkedHanded, NOT_READ } from "./linked-handed.js";
import { APP_IMAGE } from "./poster.js";
import { unseenOf, viewKinds } from "./unseen.js";
import { computedRead, cutAllToFieldsRead, listsFields, readsField, type ComputedSays, type ReadsFields } from "./reads-fields.js";

/*
 * A WORKER VIEW IS A PLACE, WITH A MANIFEST THE HOST ENFORCES (FR-91).
 *
 * A view says once what it is and what it may touch:
 *
 *   name         what the rail says an act came through: `via: "view:<name>"`
 *   title        given one, the view is a named place on both faces
 *   attach       the kind it is a picture of, or "home": the front page's body
 *   cardinality  one record, or the kind's members
 *   reads        the other kinds and the edges it is shown, beyond its own kind
 *   acts         the acts it may ask for (FR-92 says when one applies)
 *   replaces     "page", for a view of one record drawn alone in place of
 *                the record's own fields (FR-149); left out, it sits above
 *                them and they stay editable. On a view of many, drawn in
 *                place of the kind's list page (FR-203); left out, the list
 *                is the app's own
 *   accepts      the fields files dropped on it go in (FR-193): each a kind
 *                and its image, video or file field — `[{ kind: "moment",
 *                field: "photo" }]` — for an element it draws marked
 *                `data-drop="<kind>"` (drop.ts)
 *   pictures     true, the kinds it draws pictures of (["circuit"]), or
 *                { width } with fields by kind ({ circuit: "photo" },
 *                FR-220): each file on a record it is handed comes as a
 *                `GuestFile`, a picture it chose with an address the
 *                host made from the bytes (FR-175, pictures.ts); and it
 *                may place a record's video (`<graview-video>`) and open
 *                the host's full-screen viewer (`data-lightbox`, media.ts)
 *   bleed        true: on a phone the pages face draws it edge to edge —
 *                the page's 20px side gutter taken back for it, the
 *                safe areas kept — and at a desk the column's width;
 *                "full": the page's whole width at every width, starting
 *                right under the bar where the page opens on it
 *   gestures     true: the host forwards a wheel, a drag and a pinch over
 *                what it listens on (`graview.on("wheel" | "drag" |
 *                "pinch", …)`), once a frame, and takes a wheel from the
 *                page only there (gestures.ts)
 *   heading      "own": a view that draws its own heading — a place's,
 *                whose place on Pages says the title to a screen reader
 *                only, and no count over it; or a view of one record that
 *                replaces its page, under which the record's page draws no
 *                heading of its own and says the record's name to a
 *                screen reader only
 *   flows        false: a fixed canvas (a map, a chart) keeps the place's
 *                frame on Pages; left out, its place flows with the page
 *   create       false: a view that is a place draws none of its kind's add
 *                forms under it, as a lens's `"create": false` (the kind's
 *                list and the bar still offer them)
 *   scene        { maxHeight }: the tallest its preview on the Scene is
 *                drawn, in pixels; left out, the box the Scene gives it
 *   roles        the roles it is drawn for, "visitor" for somebody who
 *                never joined: a seat holding none of them is not drawn
 *                it, not offered it and told nothing of it; everybody
 *                where left out
 *   present      true: a view that is a place opens full screen, with no
 *                bar and no place chrome, a slide at a time — each
 *                element it marks `data-slide` — stepped with the arrow
 *                keys and Page Up and Down, Escape back to its place
 *
 * What it is handed is the viewer's sight — never more — cut down to the
 * kind it is attached to and what it reads. A record the viewer may not see
 * is in none of it, as a node, an edge or an id; a kind or an edge it did
 * not say it reads is not handed to it however visible it is.
 *
 * Pure: no DOM. A host judges a manifest and builds what a view is handed
 * anywhere a script runs, a headless check included.
 */

/** An act a view may ask for, with what the host fills in for it (FR-92). */
export interface ManifestAct {
  /** The act, by its declared name. */
  readonly act: string;
  /** What the view calls it, in `data-act`: another name for the same act with other constants. The act's own name by default. */
  readonly as?: string;
  /** Arguments the manifest fixes: the view cannot change them. */
  readonly constants?: Readonly<Record<string, string | number | boolean | null>>;
  /** The argument a pressed element's bound record (`data-record`) goes in. The act's subject argument by default. */
  readonly record?: string;
}

export interface WorkerViewManifest {
  readonly name: string;
  readonly title?: string;
  readonly attach: string;
  readonly cardinality: "one" | "many";
  /** The other kinds and the edges it is shown, beyond its own kind, and of a kind the fields it reads (`fields`, reads-fields.ts): a kind it lists is handed only those. */
  readonly reads?: ReadsFields;
  readonly acts?: readonly (string | ManifestAct)[];
  /**
   * What a view of one record replaces (FR-149). Left out, the view is drawn
   * above the record's own fields, which stay editable: on the scene the
   * record drawn at full, on Pages the record's page. `"page"` draws the
   * view alone in their place, and the record is then changed only through
   * the view. On a view of a kind's many records (FR-203), `"page"` draws
   * it under the heading of the kind's list page (`/<plural>`) in place of
   * the list; left out, the list page is the app's own and a titled view is
   * at its own place only. Not on the home.
   */
  readonly replaces?: "page";
  /**
   * The pictures on the records it is handed (FR-175): `true`, or
   * `{ width }`, the widest it draws a picture in CSS pixels (1 200 by
   * default). Each picture a record holds is then handed as a `GuestFile`
   * with `src`, an address the host made from the bytes, made smaller
   * where it is wider than `width`, never as the host's path to it, and a
   * video by its facts. A document comes as the record keeps it, `href`
   * and all, as it does where `pictures` is left out; one with a preview
   * its host made (HQ f-file-values-carry-a-preview) carries the preview's
   * `src` beside, as a picture does. Left out, a file is handed as the
   * record keeps it. It may choose which pictures it draws
   * (FR-220): the kinds, `["circuit"]`, or the fields by kind beside
   * `width`, `{ circuit: "photo" }`; a picture it did not choose is handed
   * by its facts alone, never fetched nor reckoned against its budget.
   * `thumb`, a width narrower than `width`, hands each picture a second,
   * smaller address beside `src` (`thumb`), for a chip or a grid, where it
   * is smaller than `src`; both sizes are reckoned against the budget.
   */
  readonly pictures?: GuestPictures;
  /**
   * WHAT FILES DROPPED ON IT BECOME (FR-193): each a kind of the app and a
   * field of it that holds a picture, a video or a file. An element the view
   * draws with `data-drop="<kind>"` (and `data-drop-connect="<relation>:<record
   * id>"`) is then a drop target the host draws and takes files at — a tap
   * that opens the picker on a phone — storing each through the host's files
   * into the field its type fits. A view that hears `drop` is told the files;
   * one that does not gets a record of the kind per file, linked as
   * `data-drop-connect` says, all in one change.
   */
  readonly accepts?: readonly ManifestAccept[];
  /**
   * THE VISITOR FORMS IT SENDS (HQ
   * feature:f-frame-view-window-open-form-file), by the names `app.forms`
   * gives them. `<button data-form="rsvp">` sends the fields in its scope —
   * the nearest `fieldset` or `role="group"`, else the whole view — when a
   * person presses it, as the form's own page sends them: for a visitor
   * made for that answer, under the same limits and checks. The view hears
   * what became of it as `acted`.
   */
  readonly forms?: readonly string[];
  /**
   * WHETHER IT TAKES GESTURES (0.1.42): `true`, and the host forwards a
   * wheel (`deltaX`, `deltaY`, `deltaMode`, `ctrlKey`, `metaKey`), a drag
   * (`pointerdown`, `pointermove`, `pointerup`) and a pinch (Safari's
   * gesture, or a trackpad's Control-wheel) over an element the view
   * listens on with `graview.on("wheel" | "drag" | "pinch", selector, …)`,
   * at most once an animation frame with the deltas coalesced. The page's
   * own scrolling and zoom are taken from it only there. Left out, a view
   * hears clicks, typing and choices, and no gesture.
   */
  readonly gestures?: boolean;
  /**
   * EDGE TO EDGE ON A PHONE: `true`, and where the pages face draws the
   * view — the home's body, a place, a record's page — on a phone (a face 680 pixels
   * wide or less), the view's box takes back the page's side gutter (20px
   * either side, `--graview-gutter`) and keeps the device's safe areas,
   * so it is the phone's width less those. At a desk it is the column's
   * width, as any view is. Left out, the view is drawn inside the gutter,
   * and what it draws past its box is clipped there, a negative margin
   * included.
   *
   * ACROSS THE WHOLE PAGE AT EVERY WIDTH: `"full"` (Roadmap
   * f-views-bleed-full-width). The view's box is the page's whole width —
   * the window's, less the safe areas — on a desk and a tablet as on a
   * phone, so a full-bleed editorial home is not a card boxed in the
   * column. Where the page opens on the view (the home's, a place's that
   * says `heading: "own"`), its first band starts right under the bar, with
   * no top gutter; on a record's page it spans under the record's heading.
   */
  readonly bleed?: boolean | "full";
  /**
   * WHO SAYS ITS TITLE (Roadmap f-place-header-repeats-view-title). Left
   * out, a titled view's place on Pages says its title and how much it is
   * over above the view. `"own"` is a view that draws its own heading: the
   * place keeps its title for a screen reader and the keyboard, draws
   * neither it nor the count, and the way to the kind's list stays. On a
   * view of one record that replaces its page (`replaces: "page"`, Roadmap
   * f-replacing-view-own-heading), the record's page draws none of its
   * head over the view — the name, the line its kind's `describe` says,
   * "In the scene", "Seen in" — and says the name to a screen reader and
   * the keyboard only; the trail stays. `replaces: "page"` does not imply
   * it: a view that draws no title of its own would leave its page with
   * none a person can see. Only for a view that is a place, or one of one
   * record that replaces its page.
   */
  readonly heading?: "own";
  /**
   * WHETHER ITS PLACE FLOWS WITH THE PAGE (Roadmap f-view-content-height).
   * Left out, a titled view's place on Pages is drawn in the page's column
   * as tall as the view draws — its content height, which the host measures
   * and the view never says — with no frame that scrolls inside the page.
   * `false` is a view that is a fixed canvas, a map or a chart drawn to a
   * box: its place keeps the frame a board or a calendar is drawn in.
   */
  readonly flows?: boolean;
  /**
   * WHETHER ITS PLACE ENDS WITH THE KIND'S ADD FORMS (HQ
   * feature:f-frame-view-bleed-and-own-heading). Left out, a titled view's
   * place on Pages ends with the forms of the acts that make one of its
   * kind, as a lens's place does. `false` leaves them off, as a lens's
   * `"create": false` does: under a canvas that spans the window, a form is
   * what nobody came for. The kind's list page and the bar still offer
   * them. Only for a view that is a place.
   */
  readonly create?: false;
  /**
   * HOW IT IS DRAWN ON THE SCENE (Roadmap f-view-content-height). A view of
   * a kind's members is drawn there as a card like the Scene's other
   * pictures: its title, as much of the view as fits — at most its content
   * height, at most the box the Scene gives it — faded at the foot where
   * there is more, and Open, to its place. `maxHeight` holds that preview
   * lower, in pixels (80 to 4000).
   */
  readonly scene?: { readonly maxHeight?: number };
  /**
   * WHO IS DRAWN IT (Graview HQ feature:f-places-and-views-by-role): the
   * roles that see the view, `"visitor"` for somebody who never joined (a
   * shared seat, a form's visitor, an agent acting for either). A seat
   * holding none of them is not drawn it — what the kind drew before stands
   * in its place — is not offered its place in any list, and is told
   * nothing of it; an agent's `describe_place` is not either. Each role is
   * one the app declares, or the host refuses the view. Left out, everybody
   * who may see what it attaches to is drawn it.
   */
  readonly roles?: readonly string[];
  /**
   * A DECK (Graview HQ feature:f-places-and-views-by-role): `true`, and the
   * view's place opens full screen — no bar, no title over it, no add form
   * under it — showing one slide at a time, each element the view marks
   * `data-slide`. ArrowRight, ArrowDown and PageDown step to the next,
   * ArrowLeft, ArrowUp and PageUp to the one before, Home and End to the
   * first and the last; Escape leaves for the place drawn as any is, where
   * Present opens it again. The slide shown carries
   * `data-graview-slide-on`. A view that marks no slide is drawn whole, full
   * screen. Only for a view that is a place.
   */
  readonly present?: true;
  /**
   * The names its slides go by (`data-slide="intro"`) beside a record's id,
   * with `present: true`. Where the app's sight is not total, the people
   * presenting with somebody are told a slide's name only where it is one of
   * these or the id of a record; any other slide is told by its number.
   * Lower-case letters, digits and hyphens, at most 40 of them, and at most
   * 100 names.
   */
  readonly slides?: readonly string[];
}

/** A field files dropped on a view go in (FR-193): a kind, and its image, video or file field. */
export interface ManifestAccept {
  readonly kind: string;
  readonly field: string;
}

/** What a kind's field holds, where it holds files: a picture, a video or a file, one or a list of them. Undefined where it holds none. */
export function fileFieldOf<S extends AnySchema>(store: Pick<Store<S>, "schema">, kind: string, field: string): { readonly as: FileKind; readonly list: boolean } | undefined {
  const definition = store.schema.tryDefinition(kind);
  const schema = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[field];
  return schema === undefined ? undefined : fileFieldKind(schema);
}

/** What `accepts` says wrongly, in sentences; empty when it is sound. */
function acceptsProblems<S extends AnySchema>(accepts: unknown, store: Store<S>): readonly string[] {
  if (accepts === undefined) return [];
  if (!Array.isArray(accepts)) return ['The view\'s accepts is a list of { "kind": <a kind>, "field": <its image, video or file field> }.'];
  const problems: string[] = [];
  const kinds = new Set<string>(store.schema.kinds as readonly string[]);
  for (const one of accepts as unknown[]) {
    const { kind, field } = (one ?? {}) as { kind?: unknown; field?: unknown };
    if (typeof kind !== "string" || typeof field !== "string") problems.push('Each of the view\'s accepts is { "kind": <a kind>, "field": <its image, video or file field> }.');
    else if (!kinds.has(kind)) problems.push(`The view accepts files for "${kind}", which is no kind of this app.`);
    else if (!fileFieldOf(store, kind, field)) problems.push(`The view accepts files into ${kind}'s "${field}", which holds no picture, video or file.`);
    else if (!store.allMutations().some((mutation) => (mutation.creates ?? []).includes(kind) && Object.hasOwn((mutation.input as { shape?: object } | undefined)?.shape ?? {}, field))) problems.push(`No act of this app makes a "${kind}" with its "${field}", so a file dropped could become nothing.`);
  }
  return problems;
}

/** A value a manifest was not meant to hold, in words: one that cannot be made a string among them. */
const inWords = (value: unknown): string => (typeof value === "string" ? value : String(JSON.stringify(value)));

const PICTURES_SHAPE = 'The view\'s pictures is true; the kinds whose pictures it draws, ["circuit"]; or { "width": <the widest it draws a picture, in pixels> } with the fields it draws them from, by kind, { "circuit": "photo" }.';

/**
 * What `pictures` asks for, said wrongly, in sentences; empty when it is
 * sound. A kind it chooses (FR-220) is one the view is handed records of —
 * its own, or one it reads — and a field one of that kind's that holds a
 * picture or a file.
 */
function picturesProblems<S extends AnySchema>(pictures: unknown, store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "attach" | "cardinality" | "reads">): readonly string[] {
  if (pictures === undefined || pictures === true) return [];
  if (typeof pictures !== "object" || pictures === null) return [PICTURES_SHAPE];
  const handed = new Set<string>([...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])]);
  const kinds = new Set<string>(store.schema.kinds as readonly string[]);
  const problems: string[] = [];
  const kind = (name: string) => {
    if (!kinds.has(name)) return void problems.push(`The view's pictures chooses "${name}", which is no kind of this app.`);
    if (!handed.has(name)) problems.push(`The view's pictures chooses "${name}", whose records it is not handed: add "${name}" to its reads.kinds.`);
  };
  if (Array.isArray(pictures)) {
    if (pictures.length === 0 || !pictures.every((one) => typeof one === "string")) return [PICTURES_SHAPE];
    for (const name of pictures as string[]) kind(name);
    return problems;
  }
  for (const [key, value] of Object.entries(pictures)) {
    /* By record (Roadmap f-view-pictures-by-record): its subject and what is linked to it, or the records it names, and the most it is handed. */
    /*
     * As with `width`, only the options' own shapes are the options: a string
     * or a list under `records` or `most` names a kind called that and its
     * fields, as it always did, so no manifest that was sound means anything new.
     */
    if (key === "records" && typeof value !== "string" && !Array.isArray(value)) {
      const { subject, ids, ...rest } = (typeof value === "object" && value !== null ? value : { rest: true }) as { subject?: unknown; ids?: unknown };
      const idsSound = ids === undefined || (Array.isArray(ids) && ids.length > 0 && ids.length <= 200 && ids.every((one) => typeof one === "string" && one.length > 0 && one.length <= 200));
      if (Object.keys(rest).length > 0 || (subject !== undefined && subject !== true) || !idsSound || (subject === undefined && ids === undefined)) {
        problems.push('The view\'s pictures records is { "subject": true } — the record it is drawn over and the records linked to it by an edge it reads — and/or { "ids": [<1 to 200 record ids>] } (view-pictures-records).');
      } else if (subject === true && (manifest.attach === "home" || manifest.cardinality !== "one")) {
        problems.push('The view\'s pictures records { "subject": true } is the record a view of one is drawn over and the records linked to it: a view of many, or the home, is drawn over no one record, so list the records by "ids", or cap its pictures with "most" (view-pictures-records).');
      }
      continue;
    }
    if (key === "most" && typeof value !== "string" && !Array.isArray(value)) {
      if (!(Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 500)) problems.push("The view's pictures most is a whole number from 1 to 500: the most pictures it is handed, in the order its records are handed (view-pictures-most).");
      continue;
    }
    /* A second, smaller size (Roadmap f-view-pictures-load-lazily-and-small): a number, or a shape `{ width, aspect }` (HQ f-picture-thumb-around-focus), never a kind called `thumb`'s fields. */
    if (key === "thumb" && typeof value !== "string" && !Array.isArray(value)) {
      const refused = thumbRefusal(value, (pictures as { width?: unknown }).width);
      if (refused) problems.push(refused);
      continue;
    }
    if (key === "width" && typeof value !== "string" && !Array.isArray(value)) {
      if (!(Number.isInteger(value) && (value as number) >= 16 && (value as number) <= 4_096)) problems.push("The view's pictures width is a whole number of pixels from 16 to 4096.");
      continue;
    }
    const fields = typeof value === "string" ? [value] : Array.isArray(value) && value.length > 0 && value.every((one) => typeof one === "string") ? (value as string[]) : undefined;
    if (!fields) {
      problems.push(`The view's pictures says "${key}": beside "width", it names a kind and the field it draws pictures from, "circuit": "photo", or its fields, "circuit": ["photo", "map"].`);
      continue;
    }
    const before = problems.length;
    kind(key);
    if (problems.length > before) continue;
    for (const field of fields) {
      const found = fileFieldOf(store, key, field);
      if (!found) problems.push(`The view's pictures chooses ${key}'s "${field}", which holds no picture.`);
      else if (found.as === "video") problems.push(`The view's pictures chooses ${key}'s "${field}", which holds videos: the host plays a video where the view places it, and hands no picture of it.`);
    }
  }
  return problems;
}

/** What `roles` says wrongly (Graview HQ feature:f-places-and-views-by-role), in sentences: a list of the roles the app declares, or "visitor". Empty when it is sound or left out. */
function rolesProblems<S extends AnySchema>(roles: unknown, store: { readonly policy?: Store<S>["policy"] }): readonly string[] {
  return rolesListFindings(roles, declaredRolesOf({ policy: store.policy }), "The view", "roles").map((finding) => `${finding.message} ${finding.fix}`);
}

/** What `scene` says wrongly, in sentences; empty when it is sound. */
function sceneProblems(scene: unknown): readonly string[] {
  if (scene === undefined) return [];
  if (typeof scene !== "object" || scene === null || Array.isArray(scene)) return ['The view\'s scene is { "maxHeight": <the tallest its preview on the Scene is drawn, in pixels> }.'];
  const { maxHeight, ...rest } = scene as { maxHeight?: unknown };
  const problems: string[] = [];
  if (Object.keys(rest).length > 0) problems.push(`The view's scene says ${Object.keys(rest).map((key) => `"${key}"`).join(", ")}: only "maxHeight" is read.`);
  if (maxHeight !== undefined && !(Number.isInteger(maxHeight) && (maxHeight as number) >= 80 && (maxHeight as number) <= 4_000)) problems.push("The view's scene maxHeight is a whole number of pixels from 80 to 4000.");
  return problems;
}

/**
 * WHAT A VIEW SAYS OF ITS PLACE, WRONGLY (`bleed`, `heading`, `flows`,
 * `create`), in sentences: a script view's manifest and a frame view's are
 * judged by these alike. Empty when they are sound.
 */
export function placeProblems(view: Pick<WorkerViewManifest, "attach" | "cardinality" | "title" | "replaces" | "bleed" | "heading" | "flows" | "create">): readonly string[] {
  const findings: string[] = [];
  const isPlace = view.attach !== "home" && view.cardinality === "many" && view.title !== undefined;
  if (view.bleed !== undefined && typeof view.bleed !== "boolean" && view.bleed !== "full") findings.push(`The view's bleed is ${JSON.stringify(view.bleed)}: it is true (edge to edge on a phone, the column on a desk), "full" (the page's whole width at every width, a desk's included), or left out (view-bleed).`);
  if (view.heading !== undefined && (view.heading !== "own" || view.attach === "home" || (view.cardinality === "many" ? view.title === undefined : view.replaces !== "page"))) findings.push(`The view's heading is "${inWords(view.heading)}": it is "own" on a view that is a place (a title, cardinality many) or on a view of one record that replaces its page (replaces "page"), or left out.`);
  if (view.flows !== undefined && typeof view.flows !== "boolean") findings.push(`The view's flows is "${inWords(view.flows)}": it is false for a view that keeps its place's frame, or left out.`);
  else if (view.flows === false && !isPlace) findings.push("Only a view that is a place keeps a frame: flows false needs a title and cardinality many on a kind.");
  if (view.create !== undefined && view.create !== false) findings.push(`The view's create is ${JSON.stringify(view.create)}: it is false for a place that draws none of its kind's add forms under the view, or left out.`);
  else if (view.create === false && !isPlace) findings.push("Only a view that is a place ends with its kind's add forms: create false needs a title and cardinality many on a kind.");
  return findings;
}

/**
 * A FRAME VIEW AS A HOST KEEPS ONE (HQ feature:f-frame-view-bleed-and-own-heading):
 * a page somebody wrote, drawn in a sandboxed frame, for a kind or the home
 * (`registerFrameView`). Its place is said as a script view's is — `bleed`,
 * `heading`, `create`, `flows` — and judged by the same sentences
 * (`checkFrameView`). It asks for no act: the frame is its own page.
 */
export interface FrameViewManifest {
  readonly name: string;
  readonly title?: string;
  /** The kind it is a picture of, or "home": the front page's body. */
  readonly attach: string;
  readonly cardinality: "one" | "many";
  /** The other kinds and the edges it is shown, beyond its own kind; a relation to another app's kind among the edges hands the records it links, as the viewer reads them (`props.linked`). */
  readonly reads?: ReadsFields;
  readonly bleed?: boolean | "full";
  /** "own": a place that says its title to a screen reader only, with no count and no list link over the frame. Only on a view that is a place. */
  readonly heading?: "own";
  readonly flows?: boolean;
  /** false: a place with none of its kind's add forms under the frame. Only on a view that is a place. */
  readonly create?: false;
  /** The roles it is drawn for, "visitor" among them (`WorkerViewManifest.roles`); everybody where left out. */
  readonly roles?: readonly string[];
  /**
   * true: a deck (Graview HQ feature:f-frame-view-present). Its place opens
   * full screen, one of the elements the frame's document marks
   * `data-slide` at a time; the host's keys and buttons step it and the
   * frame's client steps its own slides. Only on a view that is a place.
   */
  readonly present?: true;
  /** The pictures on the records it is handed, as `data:` images the host made (`WorkerViewManifest.pictures`). */
  readonly pictures?: GuestPictures;
  /**
   * "window": the frame is as tall as what is seen of the window and
   * scrolls inside itself, so `position: sticky` pins in it as on any page
   * (HQ feature:f-frame-view-window-open-form-file). Only on a view that is
   * a place, or the home.
   */
  readonly height?: "window";
  /** The file fields whose bytes it may ask for (`guest.file`), each a kind it is handed and its field: `["dataset.source"]`. */
  readonly files?: readonly string[];
  /** The app's visitor forms it may open and send (`guest.openForm`, `guest.submitForm`), by the names `app.forms` gives them. */
  readonly forms?: readonly string[];
  /**
   * THE ACTS IT MAY RUN FOR SOMEBODY WHO HAS NOT JOINED (Graview HQ
   * feature:f-frame-host-acts-hook), by name: each one the app grants
   * `visitor` by name — a grant whose roles list "visitor", never one to
   * `"*"` — and each only from their press. Any other act a signed-out
   * visitor asks for from the frame is refused. A visitor form (`forms`) is
   * enough where all they do is send an answer that makes a record.
   */
  readonly visitorActs?: readonly string[];
  /**
   * THE STILL IT IS DRAWN AS WHERE WEBGL IS NOT (Graview HQ
   * feature:f-frame-view-poster-for-pictures): an image field of its kind
   * (`"cover"`), on a view of one, or a picture the app holds
   * (`"/graview/assets/<sha256>.png"`). A browser that pictures a page has
   * no WebGL: where the frame asks for it there, this is drawn in its place,
   * and a host's covers and share cards may draw it too.
   */
  readonly poster?: string;
}

/**
 * What is wrong with the acts a frame says it may run for a signed-out
 * visitor: each an act of the app, granted `visitor` by name — a grant
 * whose roles list "visitor", never `"*"`, so a grant to every member
 * reaching people who came by the link (`visitors: true`) is no word that
 * a stranger's frame may run it.
 */
function visitorActsProblems(view: FrameViewManifest, app?: FrameViewApp): readonly string[] {
  const { visitorActs } = view;
  if (visitorActs === undefined) return [];
  if (!Array.isArray(visitorActs) || visitorActs.length > 50 || !visitorActs.every((one) => typeof one === "string" && one !== "" && one.length <= 100)) return ["The view's visitorActs is a list of at most 50 of the app's acts, by name."];
  if (!app) return [];
  /* A store's acts, or an app's. */
  const held = app as { readonly allMutations?: () => readonly { readonly name: string }[]; readonly mutations?: readonly { readonly name: string }[] };
  const acts = new Set((typeof held.allMutations === "function" ? held.allMutations() : Array.isArray(held.mutations) ? held.mutations : []).map((one) => one.name));
  const known = acts.size > 0;
  const grants = app.policy?.grants ?? [];
  const granted = (act: string) => grants.some((grant) => Array.isArray(grant.roles) && grant.roles.includes("visitor") && Array.isArray(grant.mutations) && grant.mutations.includes(act));
  return visitorActs.flatMap((act) => {
    if (known && !acts.has(act)) return [`The view's visitorActs names "${act}", which is no act of this app.`];
    return granted(act) ? [] : [`The view's visitorActs names "${act}", which the app grants nobody who has not joined by name: add a grant with roles ["visitor"] that names it. A grant to "*" with visitors true, or of every act, is not enough.`];
  });
}

const POSTER_SHAPE = 'The view\'s poster is the still it is drawn as where WebGL is not: an image field of the kind it draws ("cover"), on a view of one record, or a picture the app holds ("/graview/assets/<sha256>.png").';

/** What is wrong with the still a view names (`poster`). */
function posterProblems(view: FrameViewManifest, app?: FrameViewApp): readonly string[] {
  const { poster } = view;
  if (poster === undefined) return [];
  if (typeof poster !== "string" || poster.trim() === "" || poster.length > 200) return [POSTER_SHAPE];
  if (APP_IMAGE.test(poster)) return [];
  if (/[/:.]/.test(poster)) return [`The view's poster "${poster}" is no picture the app holds: name one by its address, "/graview/assets/<sha256>.png", or an image field of the kind it draws.`];
  if (view.attach === "home" || view.cardinality !== "one") return [`The view's poster names the field "${poster}", and a view of ${view.attach === "home" ? "the home" : "many records"} is drawn over no one record: name a picture the app holds, "/graview/assets/<sha256>.png".`];
  if (!app || !(app.schema.kinds as readonly string[]).includes(view.attach)) return [];
  const shape = (app.schema.tryDefinition(view.attach as never)?.fields as { readonly shape?: object } | undefined)?.shape ?? {};
  if (!Object.hasOwn(shape, poster)) return [`The view's poster names "${poster}", which is no field of ${view.attach}: name its image field, or a picture the app holds.`];
  const held = fileFieldOf(app, view.attach, poster);
  return held?.as === "image" ? [] : [`The view's poster names "${poster}", which holds ${held?.as === "video" ? "a video" : held ? "files" : "no picture"}: name an image field of ${view.attach}, or a picture the app holds.`];
}

/** What is wrong with a view's `height`. */
function heightProblems(view: { readonly attach: string; readonly cardinality: string; readonly title?: string; readonly flows?: unknown; readonly present?: unknown; readonly height?: unknown }): readonly string[] {
  if (view.height === undefined) return [];
  if (view.height !== "window") return [`The view's height is ${JSON.stringify(view.height) ?? "nothing"}: it is "window" for a frame as tall as the window that scrolls inside itself, or left out for one as tall as it draws.`];
  if (view.attach !== "home" && !(view.cardinality === "many" && view.title !== undefined)) return ["Only a view that is a place, or the home's, stands as tall as the window: height \"window\" needs a title and cardinality many on a kind."];
  if (view.flows === false) return ['The view says height "window" and flows false: a frame is as tall as the window or stands in its place\'s own frame, one of the two.'];
  if (view.present === true) return ['The view says height "window" and present true: a deck is as tall as the screen already.'];
  return [];
}

/** What a list of names in a manifest says wrongly of its shape, or nothing. */
const namesShape = (said: unknown, key: string, example: string): readonly string[] =>
  said === undefined || (Array.isArray(said) && said.length <= 50 && said.every((one) => typeof one === "string")) ? [] : [`The view's ${key} is a list of at most 50 names: ${example}.`];

/** What is wrong with the file fields a view says it reads the bytes of. */
function filesProblems(manifest: FrameViewManifest, app?: FrameViewApp): readonly string[] {
  const shape = namesShape(manifest.files, "files", '["dataset.source"], a kind and its file field');
  if (shape.length > 0 || !app || !readsWhole(manifest.reads)) return shape;
  const read = new Set<string>([...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])]);
  return (manifest.files ?? []).flatMap((one) => {
    const [kind = "", field = "", ...more] = one.split(".");
    if (field === "" || more.length > 0) return [`The view's files names "${one}": a kind and its field, with a dot between, "dataset.source".`];
    if (!(app.schema.kinds as readonly string[]).includes(kind)) return [`The view's files names "${one}", and ${kind} is no kind of this app.`];
    if (!fileFieldOf(app, kind, field)) return [`The view's files names "${one}", which holds no picture, video or file.`];
    return read.has(kind) ? [] : [`The view's files names "${one}", and the view is handed no ${kind}: add "${kind}" to its reads.kinds.`];
  });
}

/** What is wrong with the visitor forms a view says it opens and sends: a frame view's, or a script view's. */
export function formsProblems(said: unknown, forms: Readonly<Record<string, unknown>> | undefined): readonly string[] {
  const shape = namesShape(said, "forms", '["rsvp"], each a form the app declares');
  if (shape.length > 0 || !forms) return shape;
  return ((said as readonly string[] | undefined) ?? []).filter((name) => !Object.hasOwn(forms, name)).map((name) => `The view's forms names "${name}", which is no visitor form of this app.`);
}

/** What is wrong with the names a view says its slides go by. */
function slidesProblems(view: { readonly present?: unknown; readonly slides?: unknown }): readonly string[] {
  const { slides } = view;
  if (slides === undefined) return [];
  if (view.present !== true) return ["The view names slides and is no deck: slides is for a view that says present true."];
  if (!Array.isArray(slides) || slides.length > 100) return ["The view's slides is a list of at most 100 names its slides go by (data-slide)."];
  return slides.filter((one) => typeof one !== "string" || !SLIDE_NAME.test(one)).map((one) => `The view's slide "${String(one).slice(0, 60)}" is no name for one: lower-case letters, digits and hyphens, at most 40 of them.`);
}

/** A slide's own name, as a view's manifest lists it. */
const SLIDE_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** What is wrong with a view's `present`, a script view's or a frame view's. */
function presentProblems(view: { readonly attach: string; readonly cardinality: string; readonly title?: string; readonly present?: unknown }): readonly string[] {
  if (view.present !== undefined && view.present !== true) return [`The view's present is ${JSON.stringify(view.present)}: it is true for a deck that opens full screen a slide at a time, or left out.`];
  if (view.present === true && !(view.attach !== "home" && view.cardinality === "many" && view.title !== undefined)) return ["Only a view that is a place opens full screen: present true needs a title and cardinality many on a kind."];
  return [];
}

/** What a frame view's manifest is judged against: the app's kinds and edges, its roles, and the visitor forms it declares (`app.forms`, `{}` for none), where they are given. */
export type FrameViewApp = Pick<Store<AnySchema>, "schema"> & { readonly policy?: Store<AnySchema>["policy"]; readonly forms?: Readonly<Record<string, unknown>> | undefined };

/** What an option takes, for a form to draw its control from. */
export type FrameOptionTakes =
  | { readonly type: "text"; readonly max: number }
  /** A kind of the app, or "home". */
  | { readonly type: "attach" }
  /** One of these values; left out, what `unsaid` says happens. */
  | { readonly type: "choice"; readonly choices: readonly { readonly value: string | boolean; readonly title: string }[]; readonly unsaid?: string }
  /** A list of the app's roles, "visitor" among them. */
  | { readonly type: "roles" }
  /** `{ kinds, edges }`, each a list of the app's. */
  | { readonly type: "reads" }
  /** `true`, the kinds, or the fields by kind (`GuestPictures`). */
  | { readonly type: "pictures" }
  /** A list of the app's file fields, "kind.field". */
  | { readonly type: "files" }
  /** A list of the app's visitor forms, by name. */
  | { readonly type: "forms" }
  /** A list of the app's acts it grants `visitor` by name. */
  | { readonly type: "acts" }
  /** An image field of the kind it draws, on a view of one, or a picture the app holds by its address (`/graview/assets/<sha256>.png`). */
  | { readonly type: "poster" };

/** One option of a frame view's manifest (`FRAME_VIEW_OPTIONS`). */
export interface FrameViewOption {
  readonly name: keyof FrameViewManifest;
  readonly title: string;
  /** What it does, in a sentence a form says beside it. */
  readonly says: string;
  readonly takes: FrameOptionTakes;
  readonly required?: true;
  /** "place": only for a view that is a place: a title, and cardinality many on a kind. */
  readonly when?: "place";
  /** What the manifest says of it wrongly, in sentences; with no app, only what can be judged without its kinds and roles. */
  readonly wrong: (manifest: FrameViewManifest, app?: FrameViewApp) => readonly string[];
}

const placeWrong = (name: "bleed" | "heading" | "flows" | "create") => (view: FrameViewManifest) =>
  placeProblems({ attach: view.attach, cardinality: view.cardinality, ...(view.title !== undefined ? { title: view.title } : {}), [name]: view[name] });

const listOfNames = (said: unknown) => said === undefined || (Array.isArray(said) && said.every((one) => typeof one === "string"));
const isPlainObject = (said: unknown): said is Record<string, unknown> => typeof said === "object" && said !== null && !Array.isArray(said);
/** `reads.fields`: by kind, a list of names (Graview HQ feature:f-view-declares-what-it-reads). */
const fieldsWhole = (said: unknown) => said === undefined || (isPlainObject(said) && Object.keys(said).length <= MOST_KINDS_LISTED && Object.values(said).every((list) => Array.isArray(list) && list.length <= MOST_FIELDS_LISTED && list.every((one) => typeof one === "string")));
const readsWhole = (reads: unknown) => reads === undefined || (isPlainObject(reads) && listOfNames(reads["kinds"]) && listOfNames(reads["edges"]) && fieldsWhole(reads["fields"]));
/** The most kinds `reads.fields` lists, and the most fields it lists of one. */
const MOST_KINDS_LISTED = 100;
const MOST_FIELDS_LISTED = 200;
const READS_SHAPE = 'The view\'s reads is { "kinds": [<kinds>], "edges": [<relations>], "fields": { "<kind>": [<fields>] } }, each a list of names.';

/** Whether a relation the view reads links to records of this kind, one the app's host keeps. */
function hostKindRead(schema: AnySchema, edges: readonly string[], target: string): boolean {
  const read = new Set(edges);
  return (schema.kinds as readonly string[]).some((kind) => [...linkedRelations(schema.tryDefinition(kind as never) as never)].some(([name, relation]) => read.has(name) && isHostRelation(relation) && relation.kinds.includes(target)));
}

/** Whether a relation the view reads links to records of this kind of another app: one that names it, or one to any record in any app. */
function farKindRead(schema: AnySchema, edges: readonly string[], target: string): boolean {
  const read = new Set(edges);
  return (schema.kinds as readonly string[]).some((kind) =>
    [...linkedRelations(schema.tryDefinition(kind as never) as never)].some(([name, relation]) => read.has(name) && !isHostRelation(relation) && (isAnyRecordRelation(relation) || relation.kinds.some((one) => linkedTargetOf({ address: relation.address, kind: one }) === target))),
  );
}

/**
 * WHAT IS WRONG WITH THE FIELDS A VIEW SAYS IT READS (Graview HQ
 * feature:f-view-declares-what-it-reads): each kind it lists is one it is
 * handed — the kind it draws, or one in `reads.kinds` — and each name a
 * field of that kind, a value it works out (`computed`), or who made or
 * last changed a record (`createdAt`, `updatedBy`, …). The files it reads
 * the bytes of, and the pictures it chooses, are among those fields.
 */
export function readsFieldsProblems(schema: AnySchema, manifest: Pick<WorkerViewManifest, "attach" | "reads" | "pictures"> & { readonly files?: unknown }): readonly string[] {
  const fields = manifest.reads?.fields;
  if (fields === undefined) return [];
  if (!fieldsWhole(fields)) return [READS_SHAPE];
  const handed = new Set<string>([...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])]);
  const problems: string[] = [];
  for (const [kind, listed] of Object.entries(fields)) {
    // Another app's kind, as a relation names it: the fields of its records the view's records link to by a relation it reads (`linkedHanded`).
    if (isLinkedTarget(kind)) {
      if (!farKindRead(schema, manifest.reads?.edges ?? [], kind)) problems.push(`The view reads the fields of "${kind}", which no relation it reads (reads.edges) links to.`);
      continue;
    }
    const definition = schema.tryDefinition(kind as never) as { readonly fields?: { readonly shape?: object }; readonly computed?: object } | undefined;
    if (!definition) {
      problems.push(`The view reads the fields of "${kind}", which is no kind of this app.`);
      continue;
    }
    // A kind the app's host keeps, its records linked to by a relation the view reads: handed in `props.linked` (`linkedHanded`), named by its label, its line where it lists `describe`.
    const hosted = hostKindRead(schema, manifest.reads?.edges ?? [], kind);
    if (!handed.has(kind) && !hosted) {
      problems.push(`The view reads the fields of "${kind}", whose records it is not handed: add "${kind}" to its reads.kinds.`);
      continue;
    }
    const has = new Set([...Object.keys(definition.fields?.shape ?? {}), ...Object.keys(definition.computed ?? {}), ...TOUCHED_FIELDS, ...(hosted ? ["label", "describe"] : [])]);
    for (const field of listed) if (!has.has(field)) problems.push(`The view reads "${field}" of ${kind}, which is no field of it.`);
  }
  // A file it reads the bytes of, or a picture it chooses, is a field it reads.
  for (const one of Array.isArray(manifest.files) ? manifest.files : []) {
    if (typeof one !== "string" || !one.includes(".")) continue;
    const [kind, field] = [one.slice(0, one.indexOf(".")), one.slice(one.indexOf(".") + 1)];
    if (!readsField(manifest.reads, kind, field)) problems.push(`The view's files names "${one}", and its reads.fields does not list "${field}" of ${kind}: add it there.`);
  }
  const pictures = manifest.pictures;
  if (isPlainObject(pictures))
    for (const [kind, chosen] of Object.entries(pictures)) {
      if (kind === "width" || kind === "thumb" || !Object.hasOwn(fields, kind)) continue;
      for (const field of typeof chosen === "string" ? [chosen] : Array.isArray(chosen) ? chosen : []) if (typeof field === "string" && !readsField(manifest.reads, kind, field)) problems.push(`The view's pictures chooses "${field}" of ${kind}, and its reads.fields does not list it: add it there.`);
    }
  return problems;
}

/**
 * THE OPTIONS OF A FRAME VIEW'S MANIFEST, EACH ONCE (HQ
 * feature:f-frame-view-delivered-whole): its name, what it does, what it
 * takes and what is wrong with it. `checkFrameView` is these in order and
 * nothing else, so a host's settings form drawn from this list offers what
 * the checker takes, the home and every place option among them.
 */
export const FRAME_VIEW_OPTIONS: readonly FrameViewOption[] = [
  {
    name: "name",
    title: "Name",
    says: "What the app knows the view by: the same name again replaces it.",
    takes: { type: "text", max: 63 },
    required: true,
    wrong: ({ name }) => (typeof name === "string" && /^[a-z0-9][a-z0-9-]{0,62}$/.test(name) ? [] : [`The view's name "${inWords(name)}" is not lower-case letters, digits and hyphens.`]),
  },
  {
    name: "title",
    title: "Title",
    says: "What people call it. With one, a view of many records is a place of its own.",
    takes: { type: "text", max: 80 },
    wrong: ({ title }) => (title !== undefined && (typeof title !== "string" || title.trim() === "" || title.length > 80) ? ["The view's title is empty or longer than 80 characters."] : []),
  },
  {
    name: "attach",
    title: "Draws",
    says: "The kind it is a picture of, or the app's home.",
    takes: { type: "attach" },
    required: true,
    wrong: ({ attach }, app) =>
      attach === "home" || (app ? (app.schema.kinds as readonly string[]).includes(attach) : typeof attach === "string" && attach !== "")
        ? []
        : [app ? `The view attaches to "${inWords(attach)}", which is no kind of this app.` : 'The view says nothing it attaches to: a kind of the app, or "home".'],
  },
  {
    name: "cardinality",
    title: "One or many",
    says: "Drawn for one record, or for all of its kind. The home's is many.",
    takes: { type: "choice", choices: [{ value: "many", title: "Many records" }, { value: "one", title: "One record" }] },
    required: true,
    wrong: ({ attach, cardinality }) => [
      ...(cardinality !== "one" && cardinality !== "many" ? [`The view's cardinality is "${inWords(cardinality)}", not one or many.`] : []),
      ...(attach === "home" && cardinality !== "many" ? ["A view of the home draws many records: its cardinality is many."] : []),
    ],
  },
  {
    name: "bleed",
    title: "Width",
    says: "How far across the page it is drawn.",
    takes: { type: "choice", choices: [{ value: true, title: "Edge to edge on a phone" }, { value: "full", title: "The whole page at every width" }], unsaid: "In the page's column" },
    wrong: placeWrong("bleed"),
  },
  {
    name: "heading",
    title: "Heading",
    says: "Whether the view draws its own heading, so its place says the title to a screen reader only.",
    takes: { type: "choice", choices: [{ value: "own", title: "The view draws its own" }], unsaid: "The place says the title and the count" },
    when: "place",
    wrong: placeWrong("heading"),
  },
  {
    name: "flows",
    title: "Height",
    says: "Whether its place is as tall as the view draws.",
    takes: { type: "choice", choices: [{ value: false, title: "A fixed frame, for a map or a chart" }], unsaid: "As tall as it draws" },
    when: "place",
    wrong: placeWrong("flows"),
  },
  {
    name: "create",
    title: "Add forms",
    says: "Whether its place ends with the forms that add one of its kind.",
    takes: { type: "choice", choices: [{ value: false, title: "None under it" }], unsaid: "Under the view" },
    when: "place",
    wrong: placeWrong("create"),
  },
  {
    name: "roles",
    title: "Who sees it",
    says: "The roles it is drawn for, visitors among them; everybody when none is said.",
    takes: { type: "roles" },
    // With no app, the list's shape alone: its own roles stand for the app's.
    wrong: ({ roles }, app) => (app ? rolesProblems(roles, app) : rolesListFindings(roles, Array.isArray(roles) ? roles : [], "The view", "roles").map((finding) => `${finding.message} ${finding.fix}`)),
  },
  {
    name: "present",
    title: "Slides",
    says: "Whether its place opens full screen, one slide at a time.",
    takes: { type: "choice", choices: [{ value: true, title: "Opens as a deck" }], unsaid: "Drawn as any place is" },
    when: "place",
    wrong: presentProblems,
  },
  {
    name: "reads",
    title: "Also reads",
    says: "The other kinds and the relations it is shown, beyond its own kind, and of a kind the only fields it is handed.",
    takes: { type: "reads" },
    wrong: (manifest, app) => {
      const { reads } = manifest;
      if (!readsWhole(reads)) return [READS_SHAPE];
      if (!app) return [];
      const kinds = new Set<string>(app.schema.kinds as readonly string[]);
      const edges = new Set<string>(app.schema.edgeKinds);
      // A relation to another app's kind is read as a script view reads it: each record it links handed as the viewer's reader says it (HQ feature:f-frame-views-get-linked-reader).
      const linkedNames = linkedNamesOf(app.schema);
      return [
        ...(reads?.kinds ?? []).filter((kind) => !kinds.has(kind)).map((kind) => `The view reads "${kind}", which is no kind of this app.`),
        ...(reads?.edges ?? []).filter((edge) => !edges.has(edge) && !linkedNames.has(edge)).map((edge) => `The view reads the edge "${edge}", which no kind of this app declares.`),
        ...readsFieldsProblems(app.schema, manifest),
      ];
    },
  },
  {
    name: "pictures",
    title: "Pictures",
    says: "The pictures on its records it is handed, all of them, those of some kinds, or some fields.",
    takes: { type: "pictures" },
    wrong: (manifest, app) => {
      const { pictures } = manifest;
      if (!app) return pictures === undefined || pictures === true || (typeof pictures === "object" && pictures !== null) ? [] : [PICTURES_SHAPE];
      return readsWhole(manifest.reads) ? picturesProblems(pictures, app, manifest) : [];
    },
  },
  {
    name: "height",
    title: "Window height",
    says: "Whether it is as tall as the window and scrolls inside itself, so what it pins stays put.",
    takes: { type: "choice", choices: [{ value: "window", title: "As tall as the window, scrolling inside" }], unsaid: "As tall as it draws" },
    wrong: heightProblems,
  },
  {
    name: "files",
    title: "Reads files",
    says: "The file fields whose contents it may read: a spreadsheet, a model, a track.",
    takes: { type: "files" },
    wrong: filesProblems,
  },
  {
    name: "forms",
    title: "Sends forms",
    says: "The app's visitor forms it may open, and send when somebody presses.",
    takes: { type: "forms" },
    wrong: ({ forms }, app) => formsProblems(forms, app?.forms),
  },
  {
    name: "visitorActs",
    title: "Visitors' acts",
    says: "The acts it may run for somebody who has not joined, each one the app grants visitors by name, from their press.",
    takes: { type: "acts" },
    wrong: visitorActsProblems,
  },
  {
    name: "poster",
    title: "Still",
    says: "The picture it is drawn as where its 3D cannot be: in a picture of the page, a cover or a share card.",
    takes: { type: "poster" },
    wrong: posterProblems,
  },
];

/**
 * WHAT IS WRONG WITH A FRAME VIEW'S MANIFEST, in sentences: a name that is
 * not a name, a kind or an edge the app does not declare, a place said
 * wrongly. Empty when it is sound. A host keeps none that says anything here.
 * Each option of `FRAME_VIEW_OPTIONS` judged in turn.
 */
export function checkFrameView<S extends AnySchema>(manifest: FrameViewManifest, store: Pick<Store<S>, "schema"> & { readonly policy?: Store<S>["policy"]; readonly forms?: Readonly<Record<string, unknown>> | undefined }): readonly string[] {
  return frameWrong(manifest, store as unknown as FrameViewApp);
}

/** What is wrong with it whatever the app, before its kinds and roles are known: what `graview view push` judges with no declaration to hand. Never a host's whole check. */
export function checkFrameViewAlone(manifest: FrameViewManifest): readonly string[] {
  return frameWrong(manifest);
}

function frameWrong(manifest: unknown, app?: FrameViewApp): readonly string[] {
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) return ['The view\'s manifest is one JSON object: { "name", "attach", "cardinality", … }.'];
  return FRAME_VIEW_OPTIONS.flatMap((option) => option.wrong(manifest as FrameViewManifest, app));
}

/** What a manifest says that is no option of a frame view's, so nothing reads it. */
export function unknownFrameOptions(manifest: unknown): readonly string[] {
  return typeof manifest === "object" && manifest !== null ? Object.keys(manifest).filter((key) => !FRAME_VIEW_OPTIONS.some((option) => option.name === key)) : [];
}

/**
 * THE RELATIONS TO ANOTHER APP'S KINDS A VIEW MAY READ (HQ
 * feature:f-linked-records-in-views), by name: each kept as a field of the
 * record that links, so none is among the schema's edges, and each read in
 * `reads.edges` as a relation of this app is.
 */
export function linkedNamesOf(schema: AnySchema): ReadonlySet<string> {
  return new Set(schema.definitions.flatMap((definition) => [...linkedRelations(definition).keys()]));
}

/** An act of a manifest, said in full. */
export function manifestActs(manifest: WorkerViewManifest): readonly ManifestAct[] {
  return (manifest.acts ?? []).map((one) => (typeof one === "string" ? { act: one } : one));
}

/**
 * WHAT IS WRONG WITH A MANIFEST, in sentences: a kind, an edge or an act the
 * app does not declare, a name that is not a name. Empty when it is sound.
 * A host refuses to mount a view whose manifest says anything here.
 * `forms` are the visitor forms the app declares (`app.forms`, `{}` for
 * none), to judge the manifest's by where they are known.
 */
export function checkManifest<S extends AnySchema>(manifest: WorkerViewManifest, store: Store<S>, forms?: Readonly<Record<string, unknown>>): readonly string[] {
  const findings: string[] = [];
  const kinds = new Set<string>(store.schema.kinds as readonly string[]);
  const edges = new Set<string>(store.schema.edgeKinds);
  const acts = new Set(store.allMutations().map((mutation) => mutation.name));
  if (typeof manifest.name !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(manifest.name)) findings.push(`The view's name "${String(manifest.name)}" is not lower-case letters, digits and hyphens.`);
  if (manifest.title !== undefined && (typeof manifest.title !== "string" || manifest.title.trim() === "" || manifest.title.length > 80)) findings.push("The view's title is empty or longer than 80 characters.");
  if (manifest.attach !== "home" && !kinds.has(manifest.attach)) findings.push(`The view attaches to "${manifest.attach}", which is no kind of this app.`);
  if (manifest.cardinality !== "one" && manifest.cardinality !== "many") findings.push(`The view's cardinality is "${String(manifest.cardinality)}", not one or many.`);
  if (manifest.attach === "home" && manifest.cardinality !== "many") findings.push("A view of the home draws many records: its cardinality is many.");
  if (manifest.replaces !== undefined && manifest.replaces !== "page") findings.push(`The view's replaces is "${String(manifest.replaces)}": the one thing a view replaces is "page", or leave it out to draw the view above the record's own fields.`);
  else if (manifest.replaces === "page" && manifest.attach === "home") findings.push('The home\'s view is the home already: replaces "page" is for a view of a kind, of one record (its page) or of many (its list).');
  if (manifest.gestures !== undefined && typeof manifest.gestures !== "boolean") findings.push(`The view's gestures is "${String(manifest.gestures)}": it is true, or left out.`);
  findings.push(...placeProblems(manifest));
  findings.push(...rolesProblems(manifest.roles, store));
  findings.push(...presentProblems(manifest));
  findings.push(...slidesProblems(manifest));
  findings.push(...sceneProblems(manifest.scene));
  if (manifest.scene !== undefined && (manifest.attach === "home" || manifest.cardinality !== "many")) findings.push("Only a view of a kind's members is drawn on the Scene as a card: scene needs cardinality many on a kind.");
  findings.push(...picturesProblems(manifest.pictures, store, manifest));
  findings.push(...acceptsProblems(manifest.accepts, store));
  findings.push(...formsProblems(manifest.forms, forms));
  for (const kind of manifest.reads?.kinds ?? []) if (!kinds.has(kind)) findings.push(`The view reads "${kind}", which is no kind of this app.`);
  const linkedNames = linkedNamesOf(store.schema);
  for (const edge of manifest.reads?.edges ?? []) if (!edges.has(edge) && !linkedNames.has(edge)) findings.push(`The view reads the edge "${edge}", which no kind of this app declares.`);
  findings.push(...readsFieldsProblems(store.schema, manifest));
  const named = new Set<string>();
  for (const one of manifestActs(manifest)) {
    if (!acts.has(one.act)) findings.push(`The view asks for the act "${one.act}", which this app does not declare.`);
    const as = one.as ?? one.act;
    if (named.has(as)) findings.push(`Two of the view's acts are called "${as}".`);
    named.add(as);
  }
  return findings;
}

/**
 * THE RELATIONS A VIEW USES AND IS NOT HANDED (Roadmap f-reads-edges-warning):
 * a manifest's `reads.kinds` hands a view those records, and only
 * `reads.edges` the links between them, so a view that walks a relation it
 * does not read draws every record beside nothing. Said only of a relation
 * that joins two kinds the view is handed AND that its code names, as a
 * quoted string (`"madeBy"`, `'madeBy'`, `` `madeBy` ``): a view of seasons
 * that reads games and draws no era is never told to read `eras`. A view
 * that names no relation is told of none.
 */
export function unreadEdges<S extends AnySchema>(store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "attach" | "reads">, source: string): readonly string[] {
  const kinds = [...new Set([...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])])];
  if (kinds.length < 2) return [];
  const read = new Set(manifest.reads?.edges ?? []);
  const named = (edge: string) => new RegExp(`(["'\`])${edge.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\1`).test(source);
  return store.schema.edgeKinds.filter((name) => {
    const edge = store.schema.edge(name);
    return !read.has(name) && edge !== undefined && edge.from.some((kind) => kinds.includes(kind)) && (edge.to === "*" || edge.to.some((kind) => kinds.includes(kind))) && named(name);
  });
}

/** "\"models\" names madeBy but does not read it, so …: add \"madeBy\" to its manifest's reads.edges.", or nothing when it reads every relation it names. */
export function unreadEdgesSentence<S extends AnySchema>(store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "name" | "attach" | "reads">, source: string): string | undefined {
  const edges = unreadEdges(store, manifest, source);
  if (edges.length === 0) return undefined;
  const joined = (words: readonly string[], last: string) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} ${last} ${words[words.length - 1]}`);
  return `"${manifest.name}" names ${joined(edges, "and")} but does not read ${edges.length > 1 ? "them" : "it"}, so the view is handed no such links: add ${joined(
    edges.map((edge) => `"${edge}"`),
    "and",
  )} to its manifest's reads.edges.`;
}

/**
 * THE RELATIONS FROM A VIEW'S OWN KIND BACK TO IT THAT IT READS (Roadmap
 * f-view-authoring-friction-2026-11): a rock's page that reads `becomes`
 * (rock → rock) is handed the rocks linked to its rock by it, though it
 * never listed `rock` in `reads.kinds` — the view's own kind is read across
 * a relation that comes back to it. Only on a view of one record: a view of
 * many already holds every member it is handed, and is never handed more of
 * its own kind than the face gave it. None where `reads.kinds` names the
 * kind, which hands every record of it.
 */
export function ownKindRelations<S extends AnySchema>(store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "attach" | "cardinality" | "reads">): readonly string[] {
  const kind = manifest.attach;
  if (kind === "home" || manifest.cardinality !== "one" || (manifest.reads?.kinds ?? []).includes(kind)) return [];
  return (manifest.reads?.edges ?? []).filter((name) => {
    const edge = store.schema.edge(name);
    return edge !== undefined && edge.from.includes(kind) && edge.to !== "*" && edge.to.includes(kind);
  });
}

/**
 * THE RELATIONS A VIEW READS AND IS NEVER HANDED (Roadmap
 * f-view-authoring-friction-2026-11): a relation in `reads.edges` with an
 * end no kind the view is handed is on — neither its own nor one in
 * `reads.kinds` — so no link of it ever reaches the view, and nothing said
 * why its links were missing. Each with the kinds that would hand it; none,
 * where it goes to any kind (`to: "*"`) and a view of one is handed only its
 * own record, since which kinds it links to is the author's to say. Core's
 * check (`unhandedEdges`), which a template's views are judged by too.
 */
export function edgesReadWithoutTheirKinds<S extends AnySchema>(store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "attach" | "cardinality" | "reads">): readonly { readonly edge: string; readonly kinds: readonly string[] }[] {
  return unhandedEdges(store.schema, manifest);
}

/** Each relation a view reads and is never handed, said with what to add to `reads.kinds`; empty when every one can reach it. */
export function edgesReadWithoutTheirKindsSaid<S extends AnySchema>(store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "name" | "attach" | "cardinality" | "reads">): readonly string[] {
  return edgesReadWithoutTheirKindsProblems(store, manifest).map((one) => one.says);
}

/** Each relation a view reads and is never handed, said, with the key a host files it by (`farKindKey`). */
export function edgesReadWithoutTheirKindsProblems<S extends AnySchema>(store: Pick<Store<S>, "schema">, manifest: Pick<WorkerViewManifest, "name" | "attach" | "cardinality" | "reads">): readonly { readonly edge: string; readonly kinds: readonly string[]; readonly says: string; readonly key: string }[] {
  return unhandedEdgeProblems(store.schema, manifest);
}

/**
 * WHAT IS WRONG WITH A VIEW PROPOSED, BEFORE IT IS KEPT (HQ
 * f-view-check-refuses-unread-relation-kind): `checkManifest`'s findings,
 * and each relation it reads whose far kind its manifest never hands it,
 * with the kind to add. A view reading `inPhase` (chunk to step) on the
 * steps without `chunk` in `reads.kinds` was kept, and then said at every
 * open that no link of it reached the view; now it is refused when it is
 * proposed or checked (`runWorkerViewHeadless`, a draft on the page). A
 * relation to any kind (`to: "*"`) names no kind to add, and stays a
 * problem said beside the drawing. A view already kept is still drawn,
 * the fault said to the host with its key (`farKindKey`).
 */
export function checkProposedManifest<S extends AnySchema>(manifest: WorkerViewManifest, store: Store<S>, forms?: Readonly<Record<string, unknown>>): readonly string[] {
  const findings = checkManifest(manifest, store, forms);
  if (findings.length > 0) return findings;
  return farKindsRefused(store.schema, manifest);
}

export interface WorkerViewPropsInput {
  readonly manifest: WorkerViewManifest;
  /** Where the view is drawn: the record, or the members, the face hands it. */
  readonly input?: GuestViewInput;
  readonly theme?: GuestTheme;
  /** The app's named places, which the view may link to (FR-93). */
  readonly places?: readonly GuestPlace[];
  /**
   * A record's computed values, worked out over the graph it is handed —
   * the viewer's (`computedOn`, `@graview/guest/host/computed`). Apart, so
   * registering a view carries no evaluator: the host fetches it before a
   * view whose kinds have computed values starts (`readsComputed`).
   */
  readonly computed?: ComputedOn;
  /** The kinds the store keeps from the seat (`kindsKeptFrom`), where the host asked already for this push. Asked of the store otherwise. */
  readonly kept?: ReadonlySet<string>;
  /**
   * HOW RECORDS OF OTHER APPS ARE READ, AS THE VIEWER (HQ
   * feature:f-linked-records-in-views): the page's reader for this seat
   * (`linkedReads(host, viewer).read`, the provider's `linkedReads`). The far
   * records a relation the view reads links are handed through it, and its
   * records' computed values walk a link through it. Never another seat's:
   * left out, every far record is handed as not read.
   */
  readonly linked?: LinkedReader;
}

/** A record's computed values over the viewer's graph, by name — a link to another app walked through the viewer's reader; none for a kind that has none. */
export type ComputedOn = ((graph: unknown, node: unknown, linked?: LinkedReader) => Readonly<Record<string, unknown>>) & {
  /**
   * The kinds and relations the computed values of `kinds` may read, through
   * every kind they reach (`computedReach`); `undefined` where that cannot be
   * told. Absent, a host takes it that any change may move them.
   */
  readonly reach?: (kinds: Iterable<string>) => { readonly kinds: ReadonlySet<string>; readonly edges: ReadonlySet<string> } | undefined;
  /** Every name one computed value says, the fields it is worked out from among them (`computedSays`). Absent, a view that lists a kind's fields is handed none of its computed values. */
  readonly says?: ComputedSays;
};

/** Whether any kind a view is handed records of has computed values: its own kind's, or one it reads. */
export function readsComputed<S extends AnySchema>(store: Store<S>, manifest: WorkerViewManifest): boolean {
  const kinds = [...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])];
  return kinds.some((kind) => Object.keys((store.schema.tryDefinition(kind as never) as { readonly computed?: object } | undefined)?.computed ?? {}).length > 0);
}

/**
 * WHAT A WORKER VIEW IS HANDED: the viewer's sight, limited to its manifest.
 * For a kind, the record (`one`) or the members (`many`; every member the
 * viewer sees when the face names none); for the home, nothing of its own.
 * Then every record of the kinds it reads, and the edges of the kinds it
 * reads among all of those — every one read through `seenBy(principal)`.
 */
export function workerViewProps<S extends AnySchema>(store: Store<S>, principal: Principal, given: WorkerViewPropsInput): GuestProps {
  return workerViewPage(store, principal, given).props;
}

/** What a page after the first is read past: every record the view was handed already, by id. */
export interface WorkerViewFrom {
  readonly handed: ReadonlySet<string>;
}

/** A page of what a worker view is handed, and whether records are left after it. */
export interface WorkerViewPage {
  readonly props: GuestProps;
  readonly left: boolean;
}

/**
 * THE MOST RECORDS A VIEW IS HANDED AT ONCE, by default (Graview HQ
 * feature:f-guest-views-know-the-cut): as many as an app may hold
 * (`DEFAULT_LIMITS.records`), so no view of an app within the default is
 * cut. A host says fewer (`WorkerViewLimits.records`).
 */
export const VIEW_RECORDS_MOST = 20_000;

/**
 * A PAGE OF WHAT A WORKER VIEW IS HANDED (Graview HQ
 * feature:f-guest-views-know-the-cut): `workerViewProps`, read through the
 * viewer's sight the same way, with `nodes` the `records` (by default
 * `VIEW_RECORDS_MOST`) in the order it is handed them, `total` how many
 * that order holds, `cut` whether fewer were handed, and `asOf` the seq it
 * is as of. A page after the first (`from`) is the first `records` of that
 * order it was not handed yet, so a record that did not change is never
 * handed twice nor skipped, whatever moved before it; with the edges among
 * it and what it was handed, as its seat sees them now.
 */
export function workerViewPage<S extends AnySchema>(store: Store<S>, principal: Principal, given: WorkerViewPropsInput & { readonly records?: number; readonly from?: WorkerViewFrom }): WorkerViewPage {
  const { manifest } = given;
  const input = given.input ?? {};
  const seen = store.seenBy(principal);
  const graph = seen.graph;
  const attached = manifest.attach === "home" ? undefined : manifest.attach;
  const node = attached && manifest.cardinality === "one" && input.node ? graph.getNode(input.node.id) : undefined;
  const own = node && node.kind === attached ? [node] : [];
  const members =
    attached && manifest.cardinality === "many"
      ? input.nodes
        ? input.nodes.flatMap((member) => {
            const found = graph.getNode(member.id);
            return found && found.kind === attached ? [found] : [];
          })
        : graph.nodesOfKind(attached as never)
      : [];
  /* What it reads across kinds (session.ts's `readAcross`, the frame guest's rule too): a view of many never reads more of its own kind than the face handed it. */
  /* Its own kind across a relation back to it (`ownKindRelations`): the records of its kind linked to its record by one it reads, as the viewer sees them. */
  const record = own[0];
  const kin = record
    ? ownKindRelations(store, manifest).flatMap((edge) =>
        [...graph.outEdges(record.id, edge).map((one) => one.to), ...graph.inEdges(record.id, edge).map((one) => one.from)].flatMap((id) => {
          const found = id === record.id ? undefined : graph.getNode(id);
          return found && found.kind === attached ? [found] : [];
        }),
      )
    : [];
  const ownIds = new Set([...own, ...members, ...kin].map((one) => one.id));
  const read = readAcross(graph, ownIds, { kinds: (manifest.reads?.kinds ?? []).filter((kind) => kind !== attached || manifest.cardinality === "one"), edges: manifest.reads?.edges ?? [] });
  const listed = new Map<string, unknown>();
  for (const one of [...members, ...kin, ...(read.nodes as typeof members)]) if (!own.some((mine) => mine.id === one.id)) listed.set(one.id, one);
  /*
   * THE PAGE (f-guest-views-know-the-cut): the order is the one it was
   * always handed in; a page after the first is what of it the view was not
   * handed yet, read as the seat sees the app now.
   */
  const order = [...listed.keys()];
  const most = Math.max(1, Math.floor(given.records ?? VIEW_RECORDS_MOST));
  const before = given.from?.handed;
  const rest = before ? order.filter((id) => !before.has(id)) : order;
  const page = new Set(rest.slice(0, most));
  const left = rest.length > page.size;
  for (const id of order) if (!page.has(id)) listed.delete(id);
  /* What it holds once this page is handed: its own record, what it was handed that the seat still sees, and this page. */
  const holds = new Set([...own.map((one) => one.id), ...(before ? order.filter((id) => before.has(id)) : []), ...page]);
  /* A count is exact where the seat's graph holds every record of the kinds it is handed from: a kind its host keeps whose window was cut holds only the first of them. */
  const handedKinds = [...(attached && manifest.cardinality === "many" && !input.nodes ? [attached] : []), ...(manifest.reads?.kinds ?? [])];
  const exact = !handedKinds.some((kind) => hostWindowStateOf(store.graph, kind)?.cut === true);
  const cutPage = { total: { count: order.length, exact }, cut: left || !exact, asOf: store.servedSeq };
  const shown = new Set([...own.map((one) => one.id), ...listed.keys()]);
  const edges: GuestEdge[] = read.edges.filter((edge) => holds.has(edge.from) && holds.has(edge.to) && (!before || shown.has(edge.from) || shown.has(edge.to)));
  const declared = new Set(manifestActs(manifest).map((one) => one.act));
  // A room act only where a room admits the seat (`roomsOpenToPrincipal`), though the manifest names it.
  const roomed = roomsOpenToPrincipal(store.schema, principal).length > 0;
  const acts: GuestAct[] = store
    .permittedMutations(principal)
    .filter((mutation) => declared.has(mutation.name) && (roomed || !isRoomAct(mutation)))
    .map((mutation) => ({
      name: mutation.name,
      title: mutation.title ?? mutation.name,
      ...(mutation.description !== undefined ? { description: mutation.description } : {}),
      ...(mutation.subject ? { subject: { kinds: mutation.subject.kinds as readonly string[] | "*", arg: mutation.subject.arg } } : {}),
    }));
  const visible = (ids: readonly string[] | undefined) => ids?.filter((id) => shown.has(id));
  /*
   * A RECORD'S COMPUTED VALUES, BESIDE ITS FIELDS (Roadmap f-computed-in-views):
   * what its page shows, so a view need not count again from the edges. Worked
   * out over the viewer's graph (`seenBy`), as every page works them out, so a
   * record or a field the viewer may not see adds nothing to one.
   */
  const plain = handedAs(store, principal, given, graph, manifest.reads);
  /* The records of other apps they link, by a relation to another app it reads, as the viewer's reader says them (HQ feature:f-linked-records-in-views). */
  // A relation to another app's kind is a field: one the view does not read hands nothing (`reads.fields`).
  const far = linkedHanded(store.schema, cutAllToFieldsRead(manifest.reads, [...own, ...listed.values()] as GuestNode[]), new Set(manifest.reads?.edges ?? []), given.linked, manifest.reads);
  edges.push(...far.edges);
  /* Who is looking, as `$me` reads them (`whoIsLooking`, a frame's too). */
  const me = whoIsLooking(store, principal, graph, manifest.reads);
  const props: GuestProps = {
    view: manifest.name,
    ...(own[0] ? { node: plain(own[0]) } : {}),
    nodes: [...listed.values()].map(plain),
    edges,
    ...(manifest.title !== undefined ? { label: manifest.title } : input.label !== undefined ? { label: input.label } : {}),
    cardinality: manifest.cardinality,
    ...(input.fidelity !== undefined ? { fidelity: input.fidelity } : {}),
    ...(input.mode !== undefined ? { mode: input.mode } : {}),
    ...(input.selected !== undefined ? { selected: input.selected } : {}),
    ...(input.implicated ? { implicated: visible(input.implicated) } : {}),
    ...(input.flagged ? { flagged: visible(input.flagged) } : {}),
    acts,
    ...(me ? { me } : {}),
    ...(given.theme ? { theme: given.theme } : {}),
    // The locale and the clock every other surface says a day and a time in (Roadmap f-app-time-zone).
    locale: localeFor(),
    timeZone: timeZoneFor(),
    // The app's today, as its rules read it: a view never pins one (Roadmap f-views-know-today).
    today: store.today() ?? isoToday(),
    // The days each handed record's repeating dates fall on, skips left out (HQ feature:f-views-share-derived-logic).
    ...occurrencesRead(manifest.reads, [...own, ...listed.values()], store.today() ?? isoToday()),
    // Each option of the handed records' choices, by its label (Roadmap f-option-labels).
    ...choicesOf(store.schema, [...own, ...listed.values()]),
    // What cites what, and which handed records hold a value with nothing cited (Roadmap f-field-cites-marker).
    ...citesFor(seen, principal, cutAllToFieldsRead(manifest.reads, [...own, ...listed.values()] as GuestNode[])),
    // A link names a place by its slug, so each slug once: a picture over several kinds is one place to a view.
    ...(given.places ? { places: given.places.filter((place, at, all) => all.findIndex((other) => other.as === place.as) === at).map(({ as, title, kind }) => ({ as, title, kind })) } : {}),
    // What its seat is kept from, of what it reads, and only what the seat may know of it (Roadmap f-view-knows-what-its-seat-cannot-see).
    ...withUnseen(unseenOf(store, principal, viewKinds(manifest), given.kept)),
    ...(Object.keys(far.linked).length > 0 ? { linked: far.linked } : {}),
    ...cutPage,
  };
  return { props, left };
}

/**
 * A RECORD AS A VIEW IS HANDED IT: its fields as the seat is served them
 * (`graph`, the seat's view), who made and touched it as a view is told
 * them, and its computed values worked out over the seat's graph.
 */
export function handedAs<S extends AnySchema>(store: Store<S>, principal: Principal, given: Pick<WorkerViewPropsInput, "computed" | "linked">, graph: unknown = store.seenBy(principal).graph, reads?: ReadsFields): (one: unknown) => GuestNode {
  const computed = given.computed;
  // Never another seat's: with no reader for this one, every link reads as not read — not as the graph's registered reader, which may be the page's seat.
  const reader = given.linked ?? NOT_READ;
  /* Which records the viewer made, and who made each where the seat is told its maker as Activity tells it (HQ feature:f-views-know-who-made-a-record). */
  const made = madeByFor(store, principal);
  // Who made or touched each, as a view is told it: a person's record, or a word, never an account (`touchesSaid`).
  const touches = touchesSaid(store);
  const values = valuesSaid(store);
  return (one: unknown) => {
    const node = touches(plainNode(store, one));
    // Of a kind whose fields the manifest lists, only those (`reads.fields`, Graview HQ feature:f-view-declares-what-it-reads).
    // A computed value is handed only with the fields it is worked out from (`computedRead`).
    return handedAsRead(store, reads, one, { ...node, ...(computed ? computedNamedAsRead(store, reads, graph as { getNode(id: string): unknown }, computedRead(reads, store.schema, computed.says, String(node.kind), values(computed(graph, one, reader)))) : {}), ...made(node) } as GuestNode);
  };
}

/** The days each handed record's repeating dates fall on (`occurrencesFor`), of the fields the view reads alone (`reads.fields`). */
function occurrencesRead(reads: ReadsFields | undefined, nodes: readonly unknown[], today: string): Pick<GuestProps, "occurrences"> {
  const all = occurrencesFor(nodes, today);
  if (!all.occurrences || !listsFields(reads)) return all;
  const kindOf = new Map(nodes.map((node) => [(node as GuestNode).id, String((node as GuestNode).kind)]));
  const out: Record<string, Record<string, readonly string[]>> = {};
  for (const [id, fields] of Object.entries(all.occurrences)) {
    const kept = Object.entries(fields).filter(([field]) => readsField(reads, kindOf.get(id) ?? "", field));
    if (kept.length > 0) out[id] = Object.fromEntries(kept);
  }
  return Object.keys(out).length > 0 ? { occurrences: out } : {};
}

const withUnseen = (unseen: GuestProps["unseen"]): Pick<GuestProps, "unseen"> => (unseen ? { unseen } : {});
