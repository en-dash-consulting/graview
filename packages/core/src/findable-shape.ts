/*
 * HOW AN APP IS FOUND BY SEARCH AND AI, as a shape (Graview HQ
 * feature:f-app-found-by-search-and-ai): the one key of the declaration
 * that says whether search engines, answer engines and AI assistants are
 * told of a public app, what it is called there, what is kept out of it,
 * and what each kind is in schema.org's words.
 *
 * Types only, on the main entry, so `GraviewApp` can name it; what reads
 * it (`@graview/core/findable` for the checker and the defaults,
 * `@graview/pages/found` for the outputs) is on no page.
 */

/** What a kind's record is, in schema.org's words: an event, a place, a product, an article, a person, or a question and its answer. */
export type FindableType = "event" | "place" | "product" | "article" | "person" | "faq";

/** One kind, as search and AI are told of it. */
export interface FindableKind {
  /** What each record is. Unsaid, a record's page is said as a web page about it, with its name and its describe line. */
  readonly is?: FindableType;
  /**
   * Which field fills which property, by the property's name
   * (`{ startDate: "at", location: "venue" }`). A property left out is
   * filled from the field the framework guesses for it, where it guesses
   * one; a field a signed-out visitor may not see fills nothing.
   */
  readonly fields?: Readonly<Record<string, string>>;
}

/** What is kept out of search and AI, though a visitor may still open it. */
export interface FindableHide {
  /** Kinds whose list and records are left out, and their pages said `noindex`. */
  readonly kinds?: readonly string[];
  /** Places, by their address word, address or title. */
  readonly places?: readonly string[];
  /** Records, by id. */
  readonly records?: readonly string[];
}

/**
 * HOW THE APP IS FOUND (`findable` in a declaration and a document). On
 * for an app its host serves to people signed out; `false` turns it off,
 * and every page says `noindex`. Nothing a signed-out visitor may not
 * see is ever in it, whatever this says.
 *
 *   findable: { description: "Saturday games for the under-tens", ai: false, hide: { kinds: ["note"] }, kinds: { game: { is: "event", fields: { startDate: "kickoff", location: "pitch" } } } }
 */
export interface AppFindable {
  /** The app's name in a search result, where it should say more than its name. */
  readonly title?: string;
  /** The line under it. Unsaid, who the app is for (`purpose.for`). */
  readonly description?: string;
  /** Whether AI crawlers and assistants may read it (`llms.txt`, the Markdown pages, robots rules for their crawlers). Unsaid, they may. */
  readonly ai?: boolean;
  readonly hide?: FindableHide;
  readonly kinds?: Readonly<Record<string, FindableKind>>;
}
