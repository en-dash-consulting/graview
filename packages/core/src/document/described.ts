/*
 * WHAT `describePlace` SAYS A PLACE SHOWS, as shapes: its parts, the
 * records in a list, its problems, the home's masthead and facts. A module
 * of their own, so what says one kind of part — a coverage grid in words —
 * reads them without importing the describer that calls it.
 */
import type { FileValue } from "../schema/files.js";

/** One record in a list, as its card or row says it. */
export interface DescribedItem {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  /** What its card or row says beyond its title, in order. */
  readonly parts: readonly DescribedPart[];
}

export type DescribedPart =
  | { readonly t: "heading"; readonly level: number; readonly text: string }
  /** `mono`: set in the brand's mono face, as the block said (a path, a version). */
  | { readonly t: "text"; readonly text: string; readonly tone?: string; readonly mono?: true }
  | { readonly t: "badge"; readonly text: string }
  /**
   * `long`: prose, drawn the record's width with its lines kept (FR-147); `markdown`: written in Markdown, drawn as prose (FR-180);
   * `files`: the pictures, videos or documents the field holds (FR-162), where it holds any. `text` says them by name; a page that
   * draws (`@graview/pages/static`) draws them from these, each `href` a path on the host as the record keeps it.
   */
  | { readonly t: "field"; readonly label: string; readonly text: string; readonly mono?: true; readonly long?: true; readonly markdown?: true; readonly files?: readonly FileValue[] }
  | { readonly t: "figure"; readonly text: string; readonly label?: string }
  | { readonly t: "progress"; readonly label: string; readonly text: string }
  | {
      readonly t: "list";
      readonly as: "card" | "row" | "name";
      /** The columns a card list makes at this width; a row list is one. */
      readonly columns: number;
      /** `count`: how many records a group with a heading holds, every one listed — drawn beside its heading. */
      readonly groups: readonly { readonly heading?: string; readonly count?: number; readonly items: readonly DescribedItem[] }[];
      /** What it says when it lists nothing. */
      readonly empty?: string;
      readonly more?: number;
    }
  /**
   * A view the host keeps, where a record's page draws it, or the whole of
   * a titled view's own place (`DescribePlaceOptions.views`): by its
   * manifest's name, with what it drew when the host said (`parts`, a
   * headless run's). `replaces`: it is the whole page, and nothing of the
   * record's own — or, on a kind's list page (FR-203), no list — is drawn
   * beside it. `flows`: on its own place, whether it
   * flows with the page (`true`) or keeps a frame of its own (`false`), as
   * the host said; unsaid when the host did not. `asked`: what the view
   * asked for that a picture of the place could not draw (`"webgl"`), with
   * `notDrawn`, the sentence that says so, and `poster` where the view
   * names a still that is drawn in its place (Graview HQ
   * feature:f-frame-view-poster-for-pictures).
   */
  | {
      readonly t: "view";
      readonly name: string;
      readonly title?: string;
      readonly replaces?: true;
      readonly flows?: boolean;
      readonly parts?: readonly DescribedPart[];
      readonly asked?: readonly DescribedNotDrawn[];
      readonly notDrawn?: string;
      readonly poster?: true;
    };

/** What a view may ask for that a picture of its place cannot draw: a WebGL context. */
export type DescribedNotDrawn = "webgl";

/**
 * A VIEW THE HOST KEEPS, as `describePlace` is told of it: its manifest's
 * `name`, `title`, `attach`, `cardinality`, `replaces` and `flows` — and,
 * where the host ran it headless, what it drew (`parts`). A titled view of
 * many is a place of its own (`/places/<its title as a slug>`), which
 * `describePlace` describes by its slug or title.
 */
export interface DescribedHostView {
  readonly name: string;
  readonly title?: string;
  readonly attach: string;
  readonly cardinality: "one" | "many";
  readonly replaces?: "page";
  /** Whether its place flows with the page (`true`) or keeps a frame (`false`), when the manifest says. */
  readonly flows?: boolean;
  /** Kept off the lists by the host; its place is still at its address. */
  readonly hidden?: boolean;
  /** The roles it is drawn for (its manifest's `roles`): a seat holding none of them is told nothing of it. Everybody where unsaid. */
  readonly roles?: readonly string[];
  readonly parts?: readonly DescribedPart[];
  /**
   * What it asked for that the browser picturing it could not draw, as the
   * host heard it (`["webgl"]`: its frame's `webgl-not-drawn`, Graview HQ
   * feature:f-frame-view-poster-for-pictures). Its part then says so, and
   * is not described as drawn.
   */
  readonly asked?: readonly DescribedNotDrawn[];
  /** The still its manifest names (`poster`), where the host drew it in its place (its frame's `img[data-guest-view-poster]` loaded): left out where it named none or drew none. */
  readonly poster?: string;
}

export interface DescribedProblem {
  /** Where: the block's path in the declaration (`views.home.3`, `lenses.1.options.blocks.0`, `views.offer.card.5`), with the record it was about. */
  readonly at: string;
  readonly says: string;
  /** What kind of fault it is, where it has a code: one of the codes a view's host says the same fault with on a page (`VIEW_PROBLEM_CODES`, @graview/guest). `embed-refused`: a video on a provider that is not on the list, or no id of one. */
  readonly code?: string;
  /** What names this one fault, the same in every version of the app and whatever `says` says, where it has one: a host files it once by this. A worker view's relation read without its far kind (`far-kind-not-handed:<view>:<relation>:<kinds joined by |>`). */
  readonly key?: string;
  /**
   * The pictures it left out, where it is a view over its pictures budget
   * (`pictures-over-budget`): each by its record, field and file name, and
   * the bytes it was reckoned at drawn, in the order the view's records are
   * handed.
   */
  readonly pictures?: readonly DescribedPictureLeft[];
}

/** A picture a view's pictures budget left out, as a problem names it. */
export interface DescribedPictureLeft {
  /** The record's id. */
  readonly record: string;
  /** The record's name, where it has one. */
  readonly label?: string;
  readonly field: string;
  /** The file's name. */
  readonly name: string;
  /** What it was reckoned at, drawn as wide as the view draws a picture. */
  readonly bytes: number;
}

/**
 * THE APP'S MASTHEAD, as the home draws it on both faces (FR-124, FR-125):
 * its name, the line under it, and its logo — said by its alt text, and
 * whether it is drawn from SVG written inline or from a path.
 */
export interface DescribedMasthead {
  readonly name: string;
  readonly subtitle?: string;
  readonly logo?: { readonly alt: string; readonly drawn: "inline SVG" | "image"; readonly src?: string };
}

/** One fact of the whole graph (a document's top-level `computed`), as this seat's graph works it out. */
export interface DescribedFact {
  readonly name: string;
  readonly label: string;
  /** Its value as words: yes or no, a number, a record's name, names joined; absent when it could not be worked out. */
  readonly value?: string;
  /** Why it could not be worked out. */
  readonly refused?: string;
}

/**
 * ONE FIELD OF A FORM, as the form asks it: its label, whether it must be
 * answered (drawn with a star), what it takes — "text", "long text",
 * "date", "date and time", "number", "amount", "choice", "yes or no",
 * "record", "picture", "list of …", "group" and the rest — and, for a
 * choice, its choices in the words the form offers them.
 */
export interface DescribedFormField {
  /** The argument it answers. */
  readonly name: string;
  readonly label: string;
  readonly required: boolean;
  readonly input: string;
  readonly choices?: readonly string[];
  /** The kinds a record picker picks from. */
  readonly kinds?: readonly string[];
  readonly min?: number;
  readonly max?: number;
  /** A group's own fields. */
  readonly fields?: readonly DescribedFormField[];
}

/**
 * A FORM A PLACE OFFERS: an act that makes a record where its kind's
 * records are listed ("Add a threat"), or a visitor's form (`forms.<name>`,
 * at `/forms/<name>`) — its fields in the order it asks them.
 */
export interface DescribedForm {
  /** The act it runs. */
  readonly act: string;
  readonly title: string;
  /** The words on its button. */
  readonly submit: string;
  /** The visitor form's name, where it is one. */
  readonly visitor?: string;
  readonly fields: readonly DescribedFormField[];
}

/**
 * A VIDEO A WORKER VIEW PLACES (Roadmap f-video-hero), as a headless run
 * says it: which record's field it is (or the app's reel, HQ
 * f-view-names-app-video), what the browser is handed, and
 * whether it will play — so an agent that wrote a hero can confirm the
 * video plays without opening a browser. `playable` is a source a browser
 * plays (MP4, WebM or Ogg: what a host's upload transcodes to) with a
 * poster to show before it plays and under reduced motion; `why` says
 * what is missing when it is not.
 */
export interface DescribedVideo {
  /** The record whose field holds it, for `<graview-video data-record data-field>`; absent for the app's own video. */
  readonly record?: string;
  readonly field?: string;
  /** The app's own video it names (`<graview-video data-app="reel">`, HQ f-view-names-app-video): `"reel"`. */
  readonly app?: "reel";
  /** The provider it is played from (`<graview-video data-provider data-video>` or `data-watch`, HQ f-view-video-embeds): `name` is its id there, `source` the provider's name. */
  readonly provider?: "youtube" | "vimeo";
  /** Where it is watched on the provider's own site. */
  readonly link?: string;
  /** What it shows: its caption, else its name. */
  readonly text: string;
  readonly name: string;
  /** Its media type: `video/mp4`. */
  readonly source: string;
  readonly duration?: number;
  readonly poster: boolean;
  /** `<graview-video autoplay>`: muted, looping, inline, with no controls — a background. */
  readonly autoplay: boolean;
  /** `<graview-video cover>`: it fills its box. */
  readonly cover: boolean;
  readonly playable: boolean;
  readonly why?: string;
}

export interface PlaceDescription {
  /** On the home: what its masthead says (FR-125). */
  readonly masthead?: DescribedMasthead;
  /**
   * On the home, which is about no one record: the app's facts of the whole
   * graph, worked out over what this seat sees — what any block may say
   * with `fact('<name>')`, whether or not a block on this place does.
   */
  readonly facts?: readonly DescribedFact[];
  readonly place: { readonly slug: string; readonly title: string; readonly kind: string | null; readonly address: string };
  /** Who it was described for: the seat's roles, or "the system". */
  readonly seat: string;
  readonly width: number;
  readonly variant: "phone" | "wide";
  /** What draws it: the app's blocks, the framework's derived page, a shipped lens, a record's page, or a worker view run headless (FR-95). */
  readonly drawnBy: "blocks" | "derived" | "record" | "form" | `lens:${string}` | `view:${string}`;
  readonly parts: readonly DescribedPart[];
  /** The forms it offers this seat, each with its fields in the order asked: a kind's list its creating acts', a visitor form's place its own. */
  readonly forms?: readonly DescribedForm[];
  /** The videos a worker view places (`<graview-video>`), each with whether it plays; absent where it places none. */
  readonly videos?: readonly DescribedVideo[];
  readonly problems: readonly DescribedProblem[];
  /** The same, as plain text a chat can quote. */
  readonly text: string;
}

export type DescribePlaceResult = { readonly ok: true; readonly description: PlaceDescription } | { readonly ok: false; readonly error: string; readonly places: readonly string[] };
