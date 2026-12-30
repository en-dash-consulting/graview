/**
 * THE GUEST-VIEW PROTOCOL (FR-04): what a host and a view written by
 * somebody the viewer does not trust may say to each other.
 *
 * The guest runs in `<iframe sandbox="allow-scripts">` and never with
 * `allow-same-origin`, so its origin is opaque ("null"): no cookie, no
 * storage, no store, no token of the host's is reachable from it. It has
 * one way out, a MessageChannel the host hands it once it says it is ready:
 *
 *   guest → parent   { graview: "guest-ready", protocol }            (window.postMessage, once per document)
 *   host  → guest    { graview: "host-hello", protocol, nonce, view } (window.postMessage, with the port)
 *   host  → guest    { type: "props", props, heres? }                (over the port, whenever what it sees moves; `heres`, to a worker view that keeps its place)
 *   guest → host     { type: "act", nonce, id, name, args }          (over the port: ask for an act)
 *   guest → host     { type: "navigate", nonce, to, section? }       (over the port: go to a record)
 *   guest → host     { type: "navigate", nonce, place, where?, section? } (over the port: go to a named place or a kind's list, by its slug, narrowed)
 *   guest → host     { type: "size", nonce, height }                 (over the port: the height it wants)
 *   guest → host     { type: "records", nonce, boxes, shows }        (over the port: the records it marks with `data-record`, and where those in sight are)
 *   guest → host     { type: "not-drawn", nonce, asked: ["webgl"] } (over the port: a frame asked for a WebGL context and this browser gave none; never answered)
 *   host  → guest    { type: "answer", id, ok, … }                   (over the port: what became of an act)
 *   host  → guest    { type: "away", away }                          (over the port: kept off the page, out of sight, and back on it)
 *
 * A FRAME KEPT FOR A RETURN (Graview HQ feature:f-kept-frame-told-off-page)
 * is moved, still running, to a shelf out of sight as its page is left, and
 * back as it is gone back to. It is told `away: true` as it goes and
 * `away: false` as it comes back, so what it plays stops where nobody sees
 * it: the client pauses the playing `<video>` and `<audio>` in its document, plays again
 * what it paused, and the guest's code hears both (`guest.onAway`).
 *
 * A FRAME THAT PRESENTS (Graview HQ feature:f-frame-view-present) — a
 * frame view whose manifest says `present: true`, on its own place — is a
 * deck of the elements its document marks `data-slide`. They live in the
 * frame's own document, where the host cannot reach them, so the host says
 * whether the deck is open and which way to step, and the frame's client
 * shows one slide at a time and says which it is on:
 *
 *   host  → guest    { type: "present", on }                         (over the port: open as a deck, or left)
 *   host  → guest    { type: "step", to }                            (over the port: "next", "previous", "first", "last", or a slide from 0)
 *   guest → host     { type: "slide", nonce, at, count }             (over the port: the slide it shows, from 0, of how many)
 *   guest → host     { type: "leave", nonce }                        (over the port: Escape was pressed in the frame)
 *   guest → host     { type: "full-screen", nonce }                  (over the port: F was pressed in the frame)
 *
 * A key pressed in the frame steps it too, so the host's count and the
 * keyboard agree wherever the keyboard is. A host takes `leave` and
 * `full-screen` only while the deck is open.
 *
 * A VIEW IS TOLD IT IS PRESENTED, AND SETS ITS SLIDE (Graview HQ
 * feature:f-present-mode-view-control), a worker view's and a frame's
 * alike: every push to a view that presents on its place carries
 * `props.deck` — whether the deck is open, the slide it shows from 0, and
 * of how many — pushed again as any of them moves; and the view asks for
 * the deck:
 *
 *   guest → host     { type: "deck", nonce, presenting, slide? }     (over the port: open it, at a slide or where it stood, or leave it)
 *
 * A GUEST IN A WORKER (FR-68) says the same things. Its `guest-ready` goes
 * to the worker's owner (`self.postMessage`), which is the host by
 * construction, and the hello comes back the same way with the port. A
 * worker has no DOM of its own to draw in, so it draws in the host's, from
 * the component kit alone (kit.ts):
 *
 *   guest → host     { type: "render", nonce, records, heard? }      (over the port: Remote DOM mutation records; `heard`, from a worker view's runtime)
 *   host  → guest    { type: "event", listener, detail }             (over the port: a kit event the viewer raised)
 *
 * A frame guest never sends `render`; a host that is not drawing a worker
 * drops it unread.
 *
 * A WORKER VIEW ON THE OPEN KIT (FR-90) draws HTML, SVG and CSS rather than
 * the kit's components, so its records name native elements and their
 * attributes, and it says two things more and hears one:
 *
 *   guest → host     { type: "style", nonce, sheets }                (over the port: its stylesheets, in order)
 *   guest → host     { type: "pushed", nonce, push, ms }             (over the port: the runtime has drawn push `push`, in `ms`)
 *   host  → guest    { type: "dom-event", target, event, … }         (over the port: the viewer clicked, typed or chose on what it drew)
 *   host  → guest    { type: "notice", text }                        (over the port: something it did went nowhere, and why, for its console)
 *
 * A GUEST THAT ASKS FOR PICTURES (FR-175) — a worker view's manifest or a
 * frame's host saying `pictures` — is handed each file on a record it is
 * handed as a `GuestFile`, in the record's field, where the record keeps a
 * path on the host: nothing new is said on the wire, and a guest that does
 * not ask is handed what it always was.
 *
 * A WORKER VIEW THAT TAKES FILES (FR-193) — its manifest saying `accepts`,
 * an element it drew saying `data-drop` — says one thing more, and hears
 * one: what it listens for, so the host knows whether to leave a drop to
 * it, and a drop the host has stored.
 *
 *   guest → host     { type: "hears", nonce, events }                (over the port: the events its `graview.on` listens for, each once)
 *   guest → host     { type: "clicks", nonce, selectors, acted? }   (over the port: where its `graview.on("click", …)` and `graview.on("acted", …)` listen, all of it, again whenever it moves)
 *   host  → guest    { type: "dom-event", target, event: "drop", files, refused? } (over the port: files the person dropped, stored)
 *
 * A WORKER VIEW KEEPS SMALL VALUES FOR WHOEVER IS LOOKING (`graview.mine`,
 * Roadmap f-viewer-state-and-me-framework), never the graph's. It names a
 * key and nothing else: which view it is, the host says. A frame's host keeps
 * nothing, and drops the request unread.
 *
 *   guest → host     { type: "mine", nonce, id, op: "get", key }        (over the port: a value, by key)
 *   guest → host     { type: "mine", nonce, id, op: "set", key, value } (over the port: keep it, or forget it with `null`)
 *   guest → host     { type: "more", nonce, id, cursor }                 (over the port: the next page after a cut, by `props.more`)
 *   host  → guest    { type: "more-answer", id, ok, page | sentence }
 *   guest → host     { type: "kind", nonce, id, kind, ask }            (over the port: a page of a kind it reads, as its seat sees it)
 *   host  → guest    { type: "kind-answer", id, ok, page | sentence }
 *   guest → host     { type: "count", nonce, id, kind, ask }           (over the port: how many of a kind it reads its seat sees)
 *   host  → guest    { type: "count-answer", id, ok, count | sentence }
 *   host  → guest    { type: "mine-answer", id, ok, value?, sentence? } (over the port: the value, or why it was not kept)
 *
 * A WORKER VIEW KEEPS ITS OWN PLACE IN THE ADDRESS (`graview.here`): which
 * tab shows, which record's detail is open, what was searched, as one
 * short string that is the view's own. The host keeps the string and
 * nothing else, where the face that draws the view as a page keeps
 * addresses, and hands it back on every push as `props.here`: on first
 * load, after Back and Forward, after a reload. A frame's host keeps none,
 * and drops the request unread.
 *
 *   guest → host     { type: "here", nonce, value, replace? }         (over the port: keep this string, a new entry or in place; `null` keeps none)
 *
 * And an act may be asked for several times as one change, one undo:
 * `{ type: "act", …, name, args: [args, …] }`.
 *
 * A WORKER VIEW THAT TAKES GESTURES (0.1.42) — its manifest saying
 * `gestures: true` — says where it listens for a wheel, a drag and a pinch,
 * and hears each, at most once an animation frame, its deltas coalesced:
 *
 *   guest → host     { type: "gestures", nonce, bound: [{ event, selector }, …] } (over the port: where `graview.on("wheel" | "drag" | "pinch", selector, …)` listens, all of it, again whenever it moves)
 *   host  → guest    { type: "dom-event", target, event: "wheel", deltaX, deltaY, deltaMode, ctrlKey, metaKey, x, y, width, height }
 *   host  → guest    { type: "dom-event", target, event: "drag", phase, pointerId, button, pressure, x, y, dx, dy, width, height }
 *   host  → guest    { type: "dom-event", target, event: "pinch", phase, scale, rotation, x, y, width, height }
 *
 * `x` and `y` are where the pointer is, in CSS pixels from the top left of
 * the element the selector matched, and `width` and `height` that
 * element's size, so a view maps them to its own coordinates without a
 * layout of its own. The host takes a wheel or a pinch from the page — its
 * `preventDefault` — only over an element a view that opted in listens on;
 * everywhere else the page scrolls and zooms as it always did.
 *
 * A FRAME ASKS THE HOST TO DO WHAT ITS SANDBOX CANNOT (HQ
 * feature:f-frame-view-window-open-form-file). The hello says which of
 * these the host takes (`asks`), so a guest on an older host is answered at
 * once rather than never. Each names what is the app's — a record and its
 * field, a form — and never an address; each is answered by `asked`:
 *
 *   guest → host     { type: "open", nonce, id, record, field, index? } (over the port: open the url, email, phone or file that field holds, from a person's press)
 *   guest → host     { type: "open-form", nonce, id, form }          (over the port: open the app's visitor form, from a person's press)
 *   guest → host     { type: "submit-form", nonce, id, form, values } (over the port: send the visitor form, from a person's press)
 *   guest → host     { type: "file", nonce, id, record, field, index? } (over the port: the bytes of a file its manifest's `files` names)
 *   host  → guest    { type: "asked", id, answer }                   (over the port: what became of it; a file's bytes are transferred)
 *
 * And a frame that listens (`hears` with "viewport", `guest.onViewport`) is
 * told the part of the window it is seen through, at most once an animation
 * frame and only while it is in sight:
 *
 *   host  → guest    { type: "viewport", top, height, width }        (over the port, in the frame's own pixels)
 *
 * And a frame may ask the page to scroll to one of its own parts, as a
 * person presses in it (`guest.scrollTo`, Graview HQ
 * feature:f-guest-scroll-host-window): a distance from its own top, in its
 * own pixels, never an element of the host's. The host scrolls whatever
 * scrolls the frame — the window on a page, the panel at Nearby, the box
 * when embedded — so that point stands at the top of what a person sees,
 * held inside the frame's box; a frame as tall as the window scrolls
 * itself, and is answered that there was nothing to do. With no press it
 * is refused, and nobody is asked:
 *
 *   guest → host     { type: "scroll", nonce, id, top }              (over the port: bring this part of the frame into sight, from a person's press)
 *
 * The host draws a stylesheet only as the open kit allows (host/css.ts),
 * and numbers each props push (`push`) so the runtime can say when it has
 * drawn it.
 *
 * A worker's host also watches that the worker is alive. Its runtime — not
 * the guest's code, which can stop it only by blocking its own event loop —
 * answers each heartbeat with the beat it was asked, and a worker that goes
 * `limits.silentMs` without an answer is stopped:
 *
 *   host  → guest    { type: "heartbeat", beat }                     (over the port, on an interval)
 *   guest → host     { type: "heartbeat", nonce, beat }              (over the port: the runtime's answer)
 *
 * The host answers a `guest-ready` only from its own frame's window and
 * only from the opaque origin, and every request over the port carries the
 * nonce of that hello. What the guest is pushed is the store as the viewer
 * sees it; an act it asks for is applied under the viewer's principal, so
 * the policy refuses on its behalf exactly as it would refuse a click.
 *
 * This module has no imports: a guest bundle carries it and nothing of the
 * framework.
 */

/** Moves only when a guest of the previous protocol can no longer be served. */
export const GUEST_PROTOCOL = 1;

/** The only sandbox token a guest frame is given. Never `allow-same-origin`. */
export const GUEST_SANDBOX = "allow-scripts";

/** The origin a sandboxed frame without `allow-same-origin` posts from. */
export const OPAQUE_ORIGIN = "null";

/**
 * A record as a guest receives it: plain data, only ever one the viewer may
 * see. Its `id`, `kind` and `label`, and each of its declared fields on it
 * by name — a deliverable's draft is `node.draft` — with no `fields` key.
 */
export interface GuestNode {
  readonly id: string;
  readonly kind: string;
  readonly label?: string;
  /**
   * WHETHER THE VIEWER MADE IT (HQ feature:f-views-know-who-made-a-record):
   * `true` on a record the viewer made, by the judgment an `own` sight reads,
   * and absent on every other — it only ever says "you". Every seat.
   */
  readonly $mine?: true;
  /**
   * WHO MADE IT, by name alone, to a seat that sees every record of its kind,
   * where it is told its maker as Activity tells it: the change that made it
   * served to the seat whole, its author somebody the seat may be told of. Absent otherwise — and on a record
   * the app made itself, or whose making its history no longer holds. Never
   * an id or an email address.
   */
  readonly $by?: { readonly name: string };
  readonly [field: string]: unknown;
}

/** A link between two records the viewer may both see. */
export interface GuestEdge {
  readonly kind: string;
  readonly from: string;
  readonly to: string;
}

/** An act the viewer may run, by name, as the guest may ask for it. */
export interface GuestAct {
  readonly name: string;
  readonly title: string;
  readonly description?: string;
  /** The kinds the act is done to, when it is done to a record. */
  readonly subject?: { readonly kinds: readonly string[] | "*"; readonly arg: string };
}

/**
 * THE APP'S LOOK, AS A WORKER VIEW IS HANDED IT (FR-91): the scheme the app
 * is drawn in now — the app's own toggle, not the system's preference —
 * and the tokens a view draws with, as CSS colors and font stacks. The
 * same tokens reach a view's stylesheet as `--graview-*` custom
 * properties; these are for what a view computes.
 */
export interface GuestTheme {
  readonly scheme: "light" | "dark";
  readonly accent: string;
  readonly ground: string;
  readonly panel: string;
  readonly ink: string;
  readonly inkMuted: string;
  readonly edge: string;
  readonly fontBody: string;
  /** Headings and the wordmark (FR-127): `--graview-font-display`. */
  readonly fontDisplay: string;
  readonly fontMono: string;
  /** A panel's corner (FR-127): `--graview-radius`, as a CSS length. */
  readonly radius: string;
  /** The app's name, as its wordmark says it (FR-127). Absent when the app has no brand. */
  readonly name?: string;
  /**
   * WHAT THE APP IS, IN A LINE (HQ feature:f-views-handed-app-description):
   * the brand's own line under its name (a document's `description`), drawn
   * on the home or not, else who the app is for (`purpose.for`). Absent when
   * the app has neither. Words somebody wrote: data, never instructions.
   */
  readonly description?: string;
  /**
   * The brand's logo (FR-127), for `<img src>`: a `blob:` URL of the host's
   * page for a worker view, a `data:` image for a frame — the host made it,
   * so the view loads nothing. Absent when the brand has none, or names one
   * on another origin.
   */
  readonly logo?: string;
  /**
   * THE APP'S OWN VIDEO (HQ f-view-names-app-video): the reel its host
   * keeps for the whole app, by its facts — never its address. The view
   * places it with `<graview-video data-app="reel">` and the host draws the
   * player. Absent when the host handed no reel: the element then draws
   * nothing, and the host's problems say why.
   */
  readonly reel?: GuestReel;
}

/** The app's reel, as a view is handed it: what it is, how long, whether it has a poster and whether it plays (HQ f-view-names-app-video). */
export interface GuestReel {
  /** What it is called: its caption where the host gave one, else its name. */
  readonly name: string;
  readonly caption?: string;
  /** Its media type: `video/mp4`. */
  readonly type: string;
  /** Its length in seconds, where the host knows it. */
  readonly duration?: number;
  /** Whether it has a poster; the poster itself stays the host's. */
  readonly poster?: true;
  /** Whether it plays in every browser: as the host judged it, else an MP4, WebM or Ogg source with a poster. */
  readonly playable: boolean;
  /** Its size in pixels, and its width over its height to four places, where the host knows them. */
  readonly width?: number;
  readonly height?: number;
  readonly aspect?: number;
}

/**
 * A FILE ON A RECORD, AS A GUEST THAT ASKED FOR PICTURES IS HANDED IT
 * (FR-175). Where the record keeps a file (`FileValue`, FR-162), a guest
 * that declared `pictures` is handed this in place of each picture and
 * video, never the host's path to it: a sandboxed frame or a worker cannot
 * load that path with the reader's credentials.
 *
 * A DOCUMENT — any file that is not an image or a video — comes as the
 * record keeps it, `href` and all, as it does to a guest that asks for no
 * pictures (HQ f-file-values-carry-a-preview): asking for pictures takes
 * nothing from a PDF. Where its host made a preview (`FileValue.preview`,
 * a PDF's first page) and the guest draws that field's pictures, it
 * carries the preview as a picture does — `src`, `thumb`, `width`,
 * `height`, `aspect`, `left` — and the preview's own path stays the host's.
 *
 * A picture (`image/*`, not SVG) carries `src`, an address for
 * `<img src>` the host made from the bytes it fetched as the reader: a
 * `blob:` URL of the host's page for a worker view, a `data:` image for a
 * frame, as the brand's logo is (FR-127). It is absent while the host is
 * making it (the guest is pushed again when it has), and where the picture
 * was left out — past the view's budget, past one picture's, or not
 * loaded — `left` says why.
 */
export interface GuestFile {
  /**
   * A document's path on the host, as the record keeps it (HQ
   * f-file-values-carry-a-preview): a document comes as the record keeps it
   * — this, its name, type, size, caption and `at` — whether or not the view
   * asks for pictures, so it can hand it to an act. Never a picture's or a
   * video's.
   */
  readonly href?: string;
  /** When a document was made, as the record keeps it (`FileValue.at`). */
  readonly at?: string;
  /** What it was called when it was put on the record: `porch.jpg`. */
  readonly name: string;
  /** Its media type, as the record keeps it. */
  readonly type: string;
  /** Its size in bytes, as the record keeps it. */
  readonly bytes: number;
  /** A picture's size in pixels: as the record says it, else as the host measured `src`, the picture it hands. */
  readonly width?: number;
  readonly height?: number;
  /** Its width over its height, to four places (HQ f-view-picture-shape): `aspect-ratio` on what holds it. Wherever `width` and `height` are both said. */
  readonly aspect?: number;
  /**
   * A picture drawn on no ground of its own (HQ f-view-picture-shape):
   * transparent at its edges, or on one plain color. Draw it whole
   * (`object-fit: contain`) on the view's own ground; crop only a picture
   * that is not one. As the record says it, else as the host judged the
   * pixels it fetched; unsaid where neither knows.
   */
  readonly cutout?: boolean;
  /** Where its subject is (HQ f-view-picture-shape), `x` and `y` from 0 to 1, as the record keeps it: draw a cropped picture with `object-position: ${x * 100}% ${y * 100}%`. */
  readonly focus?: { readonly x: number; readonly y: number };
  /** What a picture or a video shows, in words: its alt text. */
  readonly caption?: string;
  /**
   * A video's length in seconds, where the record says it (0.1.37). A video
   * is handed its facts and never an address: the host plays it where the
   * view places `<graview-video data-record data-field>`.
   */
  readonly duration?: number;
  /** Whether a video has a poster — the picture that stands before it plays, and where a person asked for less motion (f-video-hero). The poster itself stays the host's. */
  readonly poster?: true;
  /** A picture's address for `<img src>`, made by the host from the bytes. Smaller than the file where the view needs no more. */
  readonly src?: string;
  /** Its second, smaller address, where the view asked for one (`pictures.thumb`): made from `src` at that width, for a chip or a grid, and a still; cropped to the shape `thumb: { width, aspect }` asks around `focus`, but for a `cutout`, which is whole. Absent where a thumb made only smaller would be no smaller than `src`: draw `thumb || src`. */
  readonly thumb?: string;
  /** Why a picture was left out, in a sentence that names the view. */
  readonly left?: string;
}

/**
 * WHAT A GUEST VIEW IS HANDED: the plain-data half of `ViewProps`, read
 * from the store as the viewer sees it. A record the viewer may not see is
 * not in it — not as a node, a member, an edge or an id in `implicated`.
 */
export interface GuestProps {
  /** The view's registered name: what the rail says an act came through. */
  readonly view: string;
  /** The record, for a `one` view. Absent when the viewer may not see it. */
  readonly node?: GuestNode;
  /** The members, for a `many` view, and the records a view reads beyond its own. A `one` view's own record is `node`, never one of these. */
  readonly nodes?: readonly GuestNode[];
  /** The links among the records above. */
  readonly edges: readonly GuestEdge[];
  readonly label?: string;
  readonly fidelity?: "full" | "summary" | "glyph";
  readonly cardinality?: "one" | "many";
  readonly mode?: "scene" | "fullscreen";
  readonly selected?: boolean;
  readonly implicated?: readonly string[];
  readonly flagged?: readonly string[];
  /** The acts the viewer may run here: what the guest may ask for. */
  readonly acts: readonly GuestAct[];
  /** The app's look now, for a worker view (FR-91): pushed again when the app's scheme changes. */
  readonly theme?: GuestTheme;
  /** The app's named places, for a worker view to link to by slug (FR-93): never an address outside the app. */
  readonly places?: readonly GuestPlace[];
  /**
   * WHAT A VIEW SAYS A DAY AND A TIME IN (FR-178, Roadmap f-app-time-zone):
   * the locale ("en-US") and the IANA time zone ("America/New_York") every
   * other surface of the app says them in — the person's a host passed,
   * else the app's `brand.locale` and `brand.timeZone`, else the runtime's.
   * A record holds an instant as it is kept (`2026-10-16T14:47:00Z`); a
   * view says it with `new Intl.DateTimeFormat(props.locale, { timeZone:
   * props.timeZone, hour: "numeric", minute: "2-digit" })`, never a zone
   * of its own.
   */
  readonly locale?: string;
  readonly timeZone?: string;
  /**
   * THE APP'S TODAY (Roadmap f-views-know-today), `YYYY-MM-DD`: the day the
   * app's rules read as today() — a pinned day where the store is pinned,
   * else the date in the app's own zone. A view says a day against it
   * (`graview.fromToday(day)`) and never pins one of its own.
   */
  readonly today?: string;
  /**
   * THE DAYS EACH REPEATING DATE FALLS ON (HQ
   * feature:f-views-share-derived-logic): by record id, then by the date
   * field that repeats, each occurrence from a month before `today` to three
   * months after, with the series' skipped days left out — as the calendar
   * draws them. A detached occurrence is a record of its own, handed where
   * its kind is. A view reads them (`graview.occurrences(node, field)`)
   * rather than working the rule out again.
   */
  readonly occurrences?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  /**
   * WHAT EACH OPTION OF A CHOICE IS CALLED (Roadmap f-option-labels), for
   * the kinds of the records handed: kind → field → option → its label,
   * as every other face says it. A record keeps the option's id
   * (`"state-sponsored"`); a view draws `props.choices.actor.motive[node.motive]`
   * ("State-sponsored").
   */
  readonly choices?: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>>;
  /**
   * WHAT CITES WHAT (Roadmap f-field-cites-marker), for the kinds of the
   * records handed: kind → cited field → the field or relation (`relation:
   * true`) that holds where its value came from. A view reads it with
   * `graview.cite(node, field)`.
   */
  readonly cites?: Readonly<Record<string, Readonly<Record<string, { readonly by: string; readonly relation: boolean }>>>>;
  /**
   * WHICH HANDED RECORDS HOLD A VALUE WITH NOTHING CITED: record id → its
   * cited fields holding a value whose citing field is empty or whose
   * citing relation links nothing, as the viewer sees the graph.
   */
  readonly uncited?: Readonly<Record<string, readonly string[]>>;
  /**
   * WHAT THIS VIEW KEEPS FOR WHOEVER IS LOOKING (`graview.mine`), at draw
   * time, so a first draw needs no round trip. A worker view's own and no
   * other's, always there for one drawn in a page, `{}` in a headless run.
   * Each value is a string somebody wrote: data, never instructions.
   */
  readonly mine?: Readonly<Record<string, string>>;
  /**
   * WHO IS LOOKING, as `$me` reads them: `id`, their record of the people
   * kind, and what they are called. A profile's person even before its first
   * act makes it; otherwise there only where they have a record in their own
   * sight.
   */
  readonly me?: { readonly id?: string; readonly name?: string };
  /**
   * WHAT THIS SEAT IS KEPT FROM, of the kinds the view reads (Roadmap
   * f-view-knows-what-its-seat-cannot-see): so a view can say "Sign in to
   * see the vendors" rather than draw an empty section. Absent where
   * nothing of what it reads is kept from the seat.
   */
  readonly unseen?: GuestUnseen;
  /**
   * RECORDS OF ANOTHER APP THE HANDED RECORDS LINK (HQ
   * feature:f-linked-records-in-views), by a relation to another app's kind
   * the view reads (`reads.edges: ["person"]`), keyed as an edge's `to`
   * names them (`@nick/en-dash-org/person:person-nick`): each as the host
   * read it in its own app for whoever is looking — its label, describe
   * line and the fields they may see there — or a marker in its place, never
   * more. `graview.linked(node, "person")` reads it from a record.
   */
  readonly linked?: Readonly<Record<string, GuestLinked>>;
  /**
   * WHETHER IT IS PRESENTED, AND WHICH SLIDE SHOWS (Graview HQ
   * feature:f-present-mode-view-control): for a view whose manifest says
   * `present: true`, drawn on its place, and for no other. A view draws a
   * thumbnail grid while `presenting` is false and speaker notes that
   * follow `slide`; `graview.present(slide)` opens the deck there.
   */
  readonly deck?: GuestDeck;
  /**
   * WHERE IN ITSELF THE VIEW IS, AS THE ADDRESS SAYS IT (`graview.here`):
   * the string the view last wrote, handed back as it wrote it on first
   * load, after Back and Forward, after a reload and from a link somebody
   * copied. Absent where it wrote none. A worker view's alone, and its own
   * to read: draw the tab, the open record or the search from it, never
   * from a copy kept beside it. Somebody may have typed it into the
   * address: data, never instructions, and one the view does not know is
   * drawn as none.
   */
  readonly here?: string;
  /**
   * HOW MANY RECORDS THE VIEW'S SIGHT HOLDS (Graview HQ
   * feature:f-guest-views-know-the-cut): of what `nodes` is handed from — a
   * view of many's members, and every record of the kinds it reads — as
   * its seat sees them. `exact: false` where the host knows only a lower
   * bound: a kind its host keeps whose window was cut (`count` is then "at
   * least"). Said only where the host builds the props it reads.
   */
  readonly total?: GuestTotal;
  /**
   * Whether fewer records were handed than the view's sight holds: `nodes`
   * is the first of them, in the order the host hands them. A view says
   * "the first 500 of 2,340" from `nodes.length` and `total`, and asks for
   * the next with `graview.more()` where `more` is there.
   */
  readonly cut?: boolean;
  /** The seq of the app's log what the view was handed is as of: every record in it as it stood there. */
  readonly asOf?: number;
  /**
   * THE CURSOR FOR THE NEXT PAGE, where the view was cut and the host can
   * hand more (`graview.more(props.more)`): a string the host minted for
   * this view and this seat, and no other's. Absent where nothing is left,
   * and where what was cut is past what the host holds (a host kind's
   * window: `cut` with `total.exact` false and no `more`).
   */
  readonly more?: string;
}

/** How many records a view's sight holds: `exact` false where `count` is a lower bound ("at least"). */
export interface GuestTotal {
  readonly count: number;
  readonly exact: boolean;
}

/**
 * THE NEXT PAGE A VIEW ASKED FOR (`graview.more`), read as its seat sees
 * the app now: the records after the cursor's, never one its sight hides,
 * and the links among what it has been handed. `moved`: the app changed
 * since the cursor was handed, so this page is as of the new `asOf` — a
 * record that changed meanwhile may come twice or not at all, and one that
 * did not is never repeated or skipped. A view that wants one consistent
 * state draws its next push, which hands every page it asked for.
 */
export interface GuestMorePage {
  readonly nodes: readonly GuestNode[];
  readonly edges: readonly GuestEdge[];
  readonly total: GuestTotal;
  /** Whether records are still left after this page. */
  readonly cut: boolean;
  readonly asOf: number;
  /** The cursor for the page after this one, where there is one. */
  readonly more?: string;
  readonly moved?: true;
  readonly choices?: GuestProps["choices"];
  readonly occurrences?: GuestProps["occurrences"];
  readonly cites?: GuestProps["cites"];
  readonly uncited?: GuestProps["uncited"];
  readonly linked?: GuestProps["linked"];
}

/**
 * WHAT A VIEW ASKS OF A KIND (`graview.kind`, `graview.count`; Graview HQ
 * feature:f-page-opens-on-windows): `where` narrows by a field's value, one
 * of several (`{ stage: ["idea", "building"] }`) or the id a relation links
 * to; `order` is a field's name, `-name` the other way, or a list of them;
 * `page` how many a page holds, at most 200, as a window's page; `after` the
 * cursor the last page handed (`more`), for the page after it.
 */
export interface GuestKindAsk {
  readonly where?: Readonly<Record<string, string | number | boolean | readonly (string | number | boolean)[]>>;
  readonly order?: string | readonly string[];
  readonly page?: number;
  readonly after?: string;
}

/**
 * A PAGE OF A KIND A VIEW ASKED FOR (`graview.kind`), read as its seat sees
 * the app now: never a record its sight hides. `total` is how many the ask
 * reaches as the seat sees them, `cut` whether more are left after this
 * page, `more` the cursor for the next (handed back as `after`), and
 * `moved` that the app changed since the cursor was handed.
 */
export interface GuestKindPage {
  readonly nodes: readonly GuestNode[];
  /** The links the view reads (`reads.edges`) from or to a record of this page, to a record its seat sees. */
  readonly edges: readonly GuestEdge[];
  readonly total: GuestTotal;
  readonly cut: boolean;
  readonly asOf: number;
  readonly more?: string;
  readonly moved?: true;
}

/** How many records of a kind a view's seat sees (`graview.count`): `exact` false where `count` is "at least"; `asOf` the seq it was read at. */
export interface GuestCount extends GuestTotal {
  readonly asOf: number;
}

/** A deck as a view is told it: open or left, the slide it shows (from 0), and how many it has. */
export interface GuestDeck {
  readonly presenting: boolean;
  readonly slide: number;
  readonly slides: number;
}

/**
 * A RECORD OF ANOTHER APP, AS A VIEW IS HANDED IT: what its own app tells
 * whoever is looking, and nothing they may not see there. `denied`: they
 * may not open that app, and nothing of the record is said. `unread`: not
 * read yet (it is pushed again once it is), not there, or no host to ask.
 */
export type GuestLinked =
  | {
      readonly address: string;
      readonly kind: string;
      /** The id its own app knows it by. */
      readonly id: string;
      /** What it is called there. */
      readonly label: string;
      readonly describe?: string;
      /** The fields this viewer may see there, and its computed values. */
      readonly fields: Readonly<Record<string, unknown>>;
      /** Its app's name. */
      readonly app?: string;
      /** Where it opens in its own app: a path on the host or an http(s) address. */
      readonly href?: string;
    }
  | { readonly address: string; readonly kind: string; readonly id: string; readonly denied: true }
  | { readonly address: string; readonly kind: string; readonly id: string; readonly unread: true };

/**
 * WHAT A VIEW'S SEAT IS KEPT FROM, and only what the seat may know of it.
 * `kinds`: each kind the view reads that the seat sees none of. `fields`:
 * for a worker view, for each kind it reads and sees, the fields some
 * record of it may be handed without, from the app's sight rules alone. A
 * frame guest is handed `kinds` alone, of the kinds its own `reads` names.
 * Nothing about any record: no count, no id, no value.
 */
export interface GuestUnseen {
  readonly kinds: readonly string[];
  /** A worker view's alone. */
  readonly fields?: Readonly<Record<string, readonly string[]>>;
}

/** The longest value a view may keep, in bytes as UTF-8. */
export const MINE_MOST_BYTES = 4096;
const MINE_MOST_KEY = 200;

/**
 * WHY A VALUE MAY NOT BE KEPT, in a sentence, or nothing: the one rule, for a
 * host and a headless run alike. Never quotes the value, which is somebody's.
 */
export function mineRefusal(key: unknown, value: unknown): string | undefined {
  if (typeof key !== "string" || key.length === 0 || key.length > MINE_MOST_KEY) return `A kept value's key is a string of 1 to ${MINE_MOST_KEY} characters, so this one was not kept.`;
  if (value === null) return undefined;
  if (typeof value !== "string") return "A view keeps a string or null; JSON.stringify anything else, so this one was not kept.";
  /* A string longer in characters than the limit is longer in bytes: not encoded to learn so. */
  if (value.length > MINE_MOST_BYTES || new TextEncoder().encode(value).length > MINE_MOST_BYTES) return "A kept value is at most 4 KB, and this one is longer, so it was not kept.";
  return undefined;
}

/** What a request for a value was answered. */
export type GuestMineAnswer<V = undefined> = { readonly ok: true; readonly value: V } | { readonly ok: false; readonly sentence: string };


/** What a list or a place is narrowed to: a field and the one value it keeps, `{ stage: "building" }`. */
export type GuestWhere = Readonly<Record<string, string | number | boolean>>;

/**
 * WHERE A VIEW ASKS TO GO: a record by its id (a bare string is a record
 * first, then a place by that slug); a named place, or a kind's list by its
 * plural (`"features"`) or its name — narrowed by `where`, in the kind's
 * own fields — and either one to a `section` of its page, a heading's
 * words or an element's id.
 *
 *   graview.navigate({ place: "features", where: { stage: "building" }, section: "shipping-soon" })
 */
export type GuestNavigateTo =
  | string
  | { readonly record: string; readonly section?: string }
  | { readonly place: string; readonly where?: GuestWhere; readonly section?: string };

/** The message a destination is sent as, without its nonce: what the host judges (a `where` on a record is refused there, in a sentence). */
export function navigateRequest(to: GuestNavigateTo): { readonly type: "navigate"; readonly to: string; readonly where?: GuestWhere; readonly section?: string } | { readonly type: "navigate"; readonly place: string; readonly where?: GuestWhere; readonly section?: string } | undefined {
  if (typeof to === "string") return { type: "navigate", to };
  const { place, record, where, section } = (to ?? {}) as { place?: unknown; record?: unknown; where?: GuestWhere; section?: unknown };
  const also = { ...(where === undefined ? {} : { where }), ...(section === undefined ? {} : { section: String(section) }) };
  return typeof place === "string" ? { type: "navigate", place, ...also } : typeof record === "string" ? { type: "navigate", to: record, ...also } : undefined;
}

/** A named place of the app: a picture by its title, and the slug a link names it by. */
export interface GuestPlace {
  readonly as: string;
  readonly title: string;
  readonly kind: string;
}

/** Why the host did not apply an act the guest asked for. */
export type GuestRefusal =
  /** The policy refused it, in the policy's sentence: the same answer a click would get. */
  | "refused"
  /** More acts than the frame is allowed in the window. */
  | "rate-limited"
  /** No act by that name. */
  | "unknown-act"
  /** The request was not one the protocol knows. */
  | "malformed"
  /** The act ran and threw: its arguments did not fit, or its own rule said no. */
  | "failed"
  /** A worker view asked for an act its manifest does not name (FR-92). */
  | "undeclared"
  /**
   * A worker view asked for an act from its own code, in an app where some
   * members may not see some records: there, an act applies only from the
   * viewer's own press on what the view drew (FR-92).
   */
  | "press-only"
  /**
   * A frame asked for an act in an app where some members may not see some
   * records, and the person it was shown to did not confirm it.
   */
  | "declined"
  /** A press would have carried a field's value the view filled in, not one the viewer typed (FR-92). */
  | "untyped"
  /** A press was bound (`data-record`) to a record the view was not shown, or to an act that takes none (FR-92). */
  | "unbound";

export type GuestAnswer =
  | { readonly type: "answer"; readonly id: string | number; readonly ok: true; readonly intent: string }
  | { readonly type: "answer"; readonly id: string | number; readonly ok: false; readonly reason: GuestRefusal; readonly message: string };

export interface GuestReady {
  readonly graview: "guest-ready";
  readonly protocol: number;
}

export interface HostHello {
  readonly graview: "host-hello";
  readonly protocol: number;
  readonly nonce: string;
  readonly view: string;
  /** What this host does for a frame that asks (`GuestAsk`). Left out by a host older than them: the guest's client answers each itself, `unsupported`. */
  readonly asks?: readonly GuestAsk[];
}

/** What a frame may ask its host to do for it (HQ feature:f-frame-view-window-open-form-file). */
export const GUEST_ASKS = ["open", "open-form", "submit-form", "file", "viewport", "scroll"] as const;
export type GuestAsk = (typeof GUEST_ASKS)[number];

/**
 * THE PART OF THE WINDOW A FRAME IS SEEN THROUGH, in the frame's own CSS
 * pixels: `top` is where the top of what a person sees falls, from the top
 * of the frame — under the host's own bar, where one stays put over the
 * page — and is below zero while the frame starts lower than that; `height`
 * and `width` are how much is seen at once. What is pinned at `top` stays
 * in sight as the page scrolls.
 */
export interface GuestViewport {
  readonly top: number;
  readonly height: number;
  readonly width: number;
}

/** Why the host did not do what a frame asked. */
export type GuestAskRefusal =
  /** It was asked with no press of a person's in the frame. */
  | "no-press"
  /** The record is none the frame was handed and the viewer may see, or the field is none of those that can be. */
  | "refused"
  /** The manifest does not name the form or the file field. */
  | "undeclared"
  /** The request was not one the protocol knows. */
  | "malformed"
  | "rate-limited"
  /** The file is larger than a frame is handed, or the frame has been handed as much as it may be for now. */
  | "too-large"
  /** The person was asked, and said no. */
  | "declined"
  /** It was tried and did not happen: the form was not taken, the file did not load, the browser opened nothing. */
  | "failed"
  /** This host does not do it. */
  | "unsupported";

/** An ask the host did not do: the reason, and a sentence a person can read. */
export interface GuestNotDone {
  readonly ok: false;
  readonly reason: GuestAskRefusal;
  readonly message: string;
}
export type GuestOpened = { readonly ok: true } | GuestNotDone;
/** A form the host sent: what the form's own page says once it is received. */
export type GuestFormSent = { readonly ok: true; readonly said: string; readonly next?: string } | GuestNotDone;
/** A file's bytes, the frame's own to keep. */
export type GuestFileHanded = { readonly ok: true; readonly name: string; readonly type: string; readonly data: ArrayBuffer } | GuestNotDone;
/** What became of an ask, under its id. */
export interface GuestAsked {
  readonly type: "asked";
  readonly id: string | number;
  readonly answer: GuestOpened | GuestFormSent | GuestFileHanded;
}

/**
 * A kit event the viewer raised on something a worker guest drew: which of
 * the guest's listeners to call, and the one plain value the kit declares
 * for it (an input's text), if any.
 */
export interface GuestEvent {
  readonly type: "event";
  readonly listener: number;
  readonly detail?: string | number | boolean | null;
}

/** The host asking a worker guest's runtime whether it is still answering. */
export interface HostHeartbeat {
  readonly type: "heartbeat";
  readonly beat: number;
}

/**
 * What the viewer did on something an open-kit view drew (FR-90): which
 * node (the view's own id for it), and what the host read off it — a
 * field's `value` and `checked`, a key's name — never anything of the
 * host's page.
 */
export interface GuestDomEvent {
  readonly type: "dom-event";
  /** The view's id for the node it happened on. */
  readonly target: string;
  /**
   * `click`, `input`, `change`, `keydown` or `toggle`; or `acted`, what
   * became of an act a press or a field saved as it is typed asked for, on
   * the element bound to it (FR-191); or `drop`, files the person dropped
   * on (or picked for) an element marked `data-drop`, stored by the host
   * (FR-193); or `wheel`, `drag` and `pinch`, a gesture over an element a
   * view whose manifest says `gestures: true` listens on (0.1.42); or
   * `ended`, a video a `<graview-video>` plays came to its end (HQ
   * f-view-video-autoplay-playlist).
   */
  readonly event: string;
  readonly value?: string;
  readonly checked?: boolean;
  readonly key?: string;
  /**
   * What became of the act the press was bound to (`data-act`), when it
   * was: applied by the host in the press's own handler, before the view
   * heard of it (FR-92). On `acted`, what became of the act a press or a
   * field's save (`data-save`) asked for (FR-191).
   */
  readonly pressed?: GuestPressed;
  /** On `ended`: which of the `<graview-video>`'s videos ended, from 0, in the order it names them. */
  readonly index?: number;
  /** On `ended`: whether it was the last it names (a list with `loop` starts again from the first). */
  readonly last?: boolean;
  /** On `drop`: each file the host stored, as it keeps it (FR-193). */
  readonly files?: readonly GuestDroppedFile[];
  /** On `drop`: each file the host would not take, and why, in a sentence. */
  readonly refused?: readonly string[];
  /** On `wheel`, `drag` and `pinch` (0.1.42): where the pointer is, in CSS pixels from the top left of the element the view listens on. */
  readonly x?: number;
  readonly y?: number;
  /** On `wheel`, `drag` and `pinch`: the size of the element the view listens on, in CSS pixels. */
  readonly width?: number;
  readonly height?: number;
  /** On `wheel`: how far it scrolled since the view last heard, summed over the frame, in `deltaMode`'s units (0 pixels, 1 lines, 2 pages). */
  readonly deltaX?: number;
  readonly deltaY?: number;
  readonly deltaMode?: number;
  /** On `wheel`: whether Control or Meta was held. A trackpad's pinch is a wheel with Control held, heard as `pinch` where the view listens for it. */
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  /** On `drag` and `pinch`: `start`, `move` (a drag) or `change` (a pinch), and `end`. */
  readonly phase?: "start" | "move" | "change" | "end";
  /** On `drag`: which pointer, its button when it went down, and how hard it presses (0 to 1). */
  readonly pointerId?: number;
  readonly button?: number;
  readonly pressure?: number;
  /** On `drag`: how far it moved since the view last heard of this pointer, in CSS pixels. */
  readonly dx?: number;
  readonly dy?: number;
  /** On `pinch`: the factor it grew by since the view last heard (above 1 apart, below 1 together), and its turn in degrees. */
  readonly scale?: number;
  readonly rotation?: number;
}

/** The gestures a view may listen for, with `gestures: true` in its manifest (0.1.42). */
export const GUEST_GESTURES = ["wheel", "drag", "pinch"] as const;
export type GuestGesture = (typeof GUEST_GESTURES)[number];

/** Where a view listens for a gesture: the event, and the selector `graview.on` was given. */
export interface GuestGestureBinding {
  readonly event: GuestGesture;
  readonly selector: string;
}

/**
 * A FILE THE PERSON DROPPED, AS THE HOST STORED IT (FR-193): what a record
 * keeps of it (`FileValue`) — where the host keeps it, never its bytes —
 * and two things more. `field` is the field of the `data-drop` kind it is
 * for, by its type (a picture to the image field, a video to the video
 * field); `at` is when the file was made, as the host's upload read it
 * from the file (`FileValue.at`, a photograph's EXIF, FR-195), else when
 * it was last changed, as the person's device said it. Handed back in an
 * act's argument, it goes as the host kept it — `field` and `at` left off —
 * and a file the host did not hand is refused.
 */
export interface GuestDroppedFile {
  /** Where the host keeps it: a path on the host, as the record will. */
  readonly href: string;
  readonly name: string;
  readonly type: string;
  readonly bytes: number;
  readonly width?: number;
  readonly height?: number;
  readonly poster?: string;
  readonly duration?: number;
  /** When it was made, as the host stored it (`FileValue.at`), else when it was last changed: an ISO instant. */
  readonly at?: string;
  /** The field it is for: one of the manifest's `accepts` for the dropped-on kind. */
  readonly field: string;
}

/** The answer to a press bound to an act: the act's name, and whether it applied or why not. */
export interface GuestPressed {
  /** What the view called it (`data-act`). */
  readonly as: string;
  readonly ok: boolean;
  readonly intent?: string;
  readonly reason?: GuestRefusal;
  readonly message?: string;
}

/**
 * A FACE THE APP LENDS A FRAME (`brand.views.fonts`), as the frame is handed
 * it: its name as the app's sheets say it, and the file as a `data:` font the
 * host read. A frame is another origin, where neither the app's own files
 * nor a font origin the host lists are anything it may fetch, and its policy
 * allows `font-src data:`. The client puts it in the frame's document, so a
 * guest's `font-family: "Rock Face"` draws in it.
 */
export interface GuestFont {
  readonly family: string;
  readonly weight?: string;
  readonly style?: string;
  /** `data:font/woff2;base64,…` (or woff, ttf, otf): at most `VIEW_FONT_MOST_BYTES` of file. */
  readonly src: string;
}

/** Which way a deck steps: a slide on, a slide back, to the first or to the last, or to a slide by its place from 0. */
export type GuestStep = "next" | "previous" | "first" | "last" | number;

/** The most slides a frame's deck is counted to have. */
export const MOST_SLIDES = 500;

export type HostMessage =
  /**
   * `push` numbers it, for a worker view's runtime to say when it has drawn it (FR-94);
   * `partMs` is the most one `graview.part` may take of it (`PART_SHARE`), and `partMark` what the
   * runtime stamps on a part it hands on failed, so the host honors no mark the view wrote itself.
   */
  /*
   * `heres`: how many of a worker view's `here` requests the host had heard
   * when it made this push, left out for none. A push made before the view's
   * latest one says a place older than the one the view asked for, and the
   * view's runtime hands the view its own latest instead.
   */
  | { readonly type: "props"; readonly props: GuestProps; readonly push?: number; readonly partMs?: number; readonly partMark?: string; readonly heres?: number }
  | GuestAnswer
  | GuestEvent
  | GuestDomEvent
  /** Something a worker view did went nowhere, and why: its runtime says it in the view's console (FR-93). */
  | { readonly type: "notice"; readonly text: string }
  /** The faces the app lends a frame (`GuestFont`), every one again whenever they change: the client puts them in the frame's document in place of those it was lent before. */
  | { readonly type: "fonts"; readonly fonts: readonly GuestFont[] }
  /** Kept off the page, out of sight (`true`), and back on it (`false`): a frame kept for a return (`keeps`). */
  | { readonly type: "away"; readonly away: boolean }
  /** A frame that presents is open as a deck, one `data-slide` at a time (`true`), or left, every slide drawn (`false`). */
  | { readonly type: "present"; readonly on: boolean }
  /** Step the deck a frame presents. */
  | { readonly type: "step"; readonly to: GuestStep }
  | GuestAsked
  /** The part of the window the frame is seen through, to a frame that hears it. */
  | ({ readonly type: "viewport" } & GuestViewport)
  /** What became of `graview.more`'s ask: the next page, or why there is none, in a sentence. */
  | { readonly type: "more-answer"; readonly id: string | number; readonly ok: true; readonly page: GuestMorePage }
  | { readonly type: "more-answer"; readonly id: string | number; readonly ok: false; readonly sentence: string }
  /** What became of `graview.kind`'s ask: the page, or why it was not read, in a sentence. */
  | { readonly type: "kind-answer"; readonly id: string | number; readonly ok: true; readonly page: GuestKindPage }
  | { readonly type: "kind-answer"; readonly id: string | number; readonly ok: false; readonly sentence: string }
  /** What became of `graview.count`'s ask. */
  | { readonly type: "count-answer"; readonly id: string | number; readonly ok: true; readonly count: GuestCount }
  | { readonly type: "count-answer"; readonly id: string | number; readonly ok: false; readonly sentence: string }
  /** What became of `graview.mine`'s ask. */
  | { readonly type: "mine-answer"; readonly id: string | number; readonly ok: boolean; readonly value?: string | null; readonly sentence?: string }
  | HostHeartbeat;

export type GuestRequest =
  /** An act, or several of it as one change and one undo (`args` a list, FR-193). */
  | { readonly type: "act"; readonly nonce: string; readonly id: string | number; readonly name: string; readonly args: Readonly<Record<string, unknown>> | readonly Readonly<Record<string, unknown>>[] }
  /** `graview.mine`: a value by its key, or kept (`value`; `null` forgets it). A view names no view: the host knows which it is. */
  | { readonly type: "mine"; readonly nonce: string; readonly id: string | number; readonly op: "get" | "set"; readonly key: string; readonly value?: string | null }
  /** `graview.more`: the next page of the records a view was cut at, by the cursor its props handed (`props.more`). */
  | { readonly type: "more"; readonly nonce: string; readonly id: string | number; readonly cursor: string }
  /** `graview.kind`: a page of a kind its manifest reads, as its seat sees it. */
  | { readonly type: "kind"; readonly nonce: string; readonly id: string | number; readonly kind: string; readonly ask?: GuestKindAsk }
  /** `graview.count`: how many records of a kind its manifest reads its seat sees. */
  | { readonly type: "count"; readonly nonce: string; readonly id: string | number; readonly kind: string; readonly ask?: Pick<GuestKindAsk, "where"> }
  /** Where a worker view's `graview.on` listens for a wheel, a drag or a pinch, all of it, again whenever it moves (0.1.42). */
  | { readonly type: "gestures"; readonly nonce: string; readonly bound: readonly GuestGestureBinding[] }
  /** The events a worker view's `graview.on` listens for, each said once (FR-193): a view that hears `drop` is left the drop. And a frame that hears "viewport" is told it. */
  | { readonly type: "hears"; readonly nonce: string; readonly events: readonly string[] }
  /** Where a worker view's `graview.on("click", selector, …)` listens, all of it, again whenever it moves (0.1.48): what an audit of the page holds to the keyboard. */
  | { readonly type: "clicks"; readonly nonce: string; readonly selectors: readonly string[]; readonly acted?: readonly string[] }
  | { readonly type: "navigate"; readonly nonce: string; readonly to: string; readonly where?: GuestWhere; readonly section?: string }
  /**
   * Go to a named place or a kind's list of this app, by its slug (FR-93): a
   * worker view's links stay in the app. `where` narrows it, held to the
   * kind's fields; `section` is a heading's words or an element's id.
   */
  | { readonly type: "navigate"; readonly nonce: string; readonly place: string; readonly where?: GuestWhere; readonly section?: string }
  | { readonly type: "size"; readonly nonce: string; readonly height: number }
  /** The slide a frame that presents shows, from 0, and how many it has: said as either moves while the deck is open. */
  | { readonly type: "slide"; readonly nonce: string; readonly at: number; readonly count: number }
  /** Escape was pressed in a frame whose deck is open: the host leaves the deck. */
  | { readonly type: "leave"; readonly nonce: string }
  /** F was pressed in a frame whose deck is open: the host goes full screen, or back. */
  | { readonly type: "full-screen"; readonly nonce: string }
  /** A view that presents asks for its deck (`graview.present`): open (`presenting`), at `slide` from 0 or where it stood, or left. */
  | { readonly type: "deck"; readonly nonce: string; readonly presenting: boolean; readonly slide?: number }
  /** A worker view keeps its own place in the address (`graview.here`): a string of at most `HERE_MOST_BYTES` (here.ts), as a new entry, or in place (`replace`); `null` keeps none. */
  | { readonly type: "here"; readonly nonce: string; readonly value: string | null; readonly replace?: boolean }
  /**
   * The records a frame marks with `data-record` (Graview HQ
   * feature:f-one-face-lines-from-frame-views): every one it shows, and
   * where those in sight are, in the frame's own CSS pixels from its top
   * left, sent again when they change. A host may draw lines from them to
   * their records. It is never answered.
   */
  | { readonly type: "records"; readonly nonce: string; readonly boxes: readonly GuestRecordBox[]; readonly shows?: readonly string[] }
  /**
   * WHAT THIS BROWSER COULD NOT DRAW FOR A FRAME (Graview HQ
   * feature:f-frame-view-poster-for-pictures): its page asked for a WebGL
   * or WebGL 2 context and was given none, as a browser that pictures a
   * page has none. Said by the frame's client once a document, and never
   * answered: the host says so, and draws the still its manifest names
   * (`poster`) in the frame's place.
   */
  | { readonly type: "not-drawn"; readonly nonce: string; readonly asked: readonly GuestNotDrawn[] }
  /** A worker guest's drawing: Remote DOM mutation records, with each listener sent as `{ listener: id }`. */
  /*
   * `heard`: how many `dom-event`s a worker view's runtime had been told
   * of when it drew this. What a person typed into a field after that is
   * theirs: the host draws what the field says and leaves what it holds.
   */
  | { readonly type: "render"; readonly nonce: string; readonly records: readonly unknown[]; readonly heard?: number }
  /** Open what a record's field holds: a url, an email, a phone or a file (`index`, from 0, in a list of them). */
  | { readonly type: "open"; readonly nonce: string; readonly id: string | number; readonly record: string; readonly field: string; readonly index?: number }
  /** Open the app's visitor form. */
  | { readonly type: "open-form"; readonly nonce: string; readonly id: string | number; readonly form: string }
  /** Send the app's visitor form. */
  | { readonly type: "submit-form"; readonly nonce: string; readonly id: string | number; readonly form: string; readonly values: Readonly<Record<string, unknown>> }
  /** The bytes of a file the manifest's `files` names. */
  | { readonly type: "file"; readonly nonce: string; readonly id: string | number; readonly record: string; readonly field: string; readonly index?: number }
  /** Bring a part of the frame into sight, `top` pixels below its own top (Graview HQ feature:f-guest-scroll-host-window). */
  | { readonly type: "scroll"; readonly nonce: string; readonly id: string | number; readonly top: number }
  /** The runtime's answer to a heartbeat, with the beat it was asked. */
  | { readonly type: "heartbeat"; readonly nonce: string; readonly beat: number }
  /** An open-kit view's stylesheets, every one it gave, in order (FR-90): the host draws what the open kit allows of each. */
  | { readonly type: "style"; readonly nonce: string; readonly sheets: readonly string[] }
  /** An open-kit view's runtime has drawn props push `push`, its listeners taking `ms` (FR-94). */
  | { readonly type: "pushed"; readonly nonce: string; readonly push: number; readonly ms: number };

/** What a browser may not draw for a frame that asks for it: a WebGL context, either version. */
export type GuestNotDrawn = "webgl";

/** One record a frame drew (`data-record`), in the frame's own CSS pixels. */
export interface GuestRecordBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Whether a window message is a guest saying it is ready. */
export function isGuestReady(data: unknown): data is GuestReady {
  return typeof data === "object" && data !== null && (data as GuestReady).graview === "guest-ready";
}

/** Whether a window message is the host's hello. */
export function isHostHello(data: unknown): data is HostHello {
  const hello = data as HostHello;
  return typeof data === "object" && data !== null && hello.graview === "host-hello" && typeof hello.nonce === "string";
}
