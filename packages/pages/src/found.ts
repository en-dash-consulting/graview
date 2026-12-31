/*
 * `@graview/pages/found` — A PUBLIC APP, FOUND BY SEARCH AND AI (Graview HQ
 * feature:f-app-found-by-search-and-ai).
 *
 * What a search engine, an answer engine or an AI assistant is told of an
 * app its host serves to people signed out: each page's title,
 * description, canonical address, share card and schema.org data; a
 * sitemap and robots rules; an `llms.txt` of its public places; and each
 * public page as plain HTML or Markdown, read without running the page.
 * The app says how in one key, `findable` (`AppFindable`, on
 * `@graview/core`): `false` turns it off.
 *
 * READ AS THE SIGNED-OUT SEAT, EVERY TIME. Every output is built from what
 * the seat the host serves signed-out visitors as is served —
 * `store.seenBy(seat)`, the kinds kept from it gone, its fields hidden,
 * and, in an app that publishes, only what is published — never from the
 * whole store. An app its host does not serve signed out is told of
 * nothing, and its pages are not answered here at all.
 *
 * One call answers a request (`answerFound`), so a host serves the same
 * outputs from its own routes: `graview serve` does, and Graview Cloud
 * does from its own host. `foundHead` is the head alone, for a host that
 * draws its own page. No DOM, no React: Node and a Worker alike.
 */
// What only a server serves a seat through (`@graview/core/serving`): every store this opens or serves can serve every seat.
import "@graview/core/serving";
import "@graview/core/publishing";
import {
  fileSrc,
  filesOf,
  isCurrent,
  isFrameworkKind,
  isImage,
  labelOf,
  localeFor,
  OVERVIEW_SLUG,
  recordPath,
  sayingIn,
  Store as GraphStore,
  type AnySchema,
  type AppFindable,
  type AppPlace,
  type FileValue,
  type FindableKind,
  type GraviewApp,
  type Policy,
  type Principal,
  type Store,
} from "@graview/core";
import { FINDABLE_TYPES, findableFieldsOf, findableOfApp, RELATION_PROPERTIES } from "@graview/core/findable";
import { unfoldedApp } from "@graview/core/rooms";
import { headHtml, type HeadTag } from "@graview/core/head";
import { describeNode, readableFields, whoIn } from "@graview/core/words";
import { withComputed } from "@graview/core/blocks";
import { placesOf } from "@graview/core/seat";
import type { DescribedItem, DescribedPart } from "@graview/core/describe";
import { readPlace, relationsOf, sightOf } from "./static-read.js";
import { renderPlace, type StaticFiles, type StaticLook } from "./static.js";

/**
 * The seat a host serves every signed-out visitor as, where it names none of
 * its own: nobody — no id, so no record is ever its own — holding no role.
 * The seat `graview serve` reads a request that names none as.
 */
export const SIGNED_OUT: Principal = { kind: "human", shared: true };

/** The crawlers that read for AI assistants and model training, by the name each says in robots rules; `findable.ai: false` keeps each out. */
export const AI_CRAWLERS: readonly string[] = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Bytespider",
  "Meta-ExternalAgent",
  "Meta-ExternalFetcher",
  "cohere-ai",
  "Amazonbot",
  "DuckAssistBot",
  "MistralAI-User",
];

/** The most addresses one sitemap file holds. */
export const MOST_SITEMAP_URLS = 50_000;
/** The most records of one kind `llms.txt` lists; the sitemap lists every one. */
export const MOST_LLMS_RECORDS = 500;
/** The most records a list page's structured data names. */
const MOST_LISTED = 100;

export interface FoundOptions {
  /**
   * WHERE THE APP'S ROUTED FACE IS, absolute, without a trailing slash:
   * `https://example.com`, or `https://example.com/a/jobs` under a base.
   * Every address an output names is this and the page's path.
   */
  readonly site: string;
  /**
   * WHETHER THE HOST SERVES THE APP TO PEOPLE SIGNED OUT. Not, and nothing
   * is told of it: no sitemap, no `llms.txt`, robots rules that keep every
   * crawler out, and no page answered. Unsaid, whether its policy shows the
   * signed-out seat any record (`servesSignedOut`) — an app with no policy
   * is not known to be meant for strangers, and is not.
   */
  readonly public?: boolean;
  /** The seat every output is read as: the one the host serves signed-out visitors as. `SIGNED_OUT` unsaid. */
  readonly seat?: Principal;
  /** Where the host serves a file a record holds (`HostFiles.src`), for a page's picture. */
  readonly files?: StaticFiles;
  readonly look?: StaticLook;
  readonly locale?: string;
  readonly timeZone?: string;
  readonly today?: string;
}

/** One page search and AI are told of. */
export interface FoundEntry {
  /** Its path on the routed face: `/`, `/tasks`, `/tasks/task-1`. */
  readonly address: string;
  readonly title: string;
  readonly description?: string;
  /** A place's, where it is one; else the record's kind and id. */
  readonly place: boolean;
  readonly kind?: string;
  readonly id?: string;
}

/** What search and AI are told of the app as a whole. */
export interface FoundSite {
  /** Whether anything is told: the app is public and `findable` is not `false`. */
  readonly on: boolean;
  /** Whether the host serves it signed out at all. */
  readonly public: boolean;
  /** Whether AI crawlers may read it. */
  readonly ai: boolean;
  readonly title: string;
  readonly description?: string;
  readonly site: string;
  /** Every page a signed-out visitor may open and the app does not hide, places first; none when it is off. */
  readonly entries: readonly FoundEntry[];
}

/** What a page's head says to search, share cards and AI. */
export interface FoundHead {
  /** Whether the address is a page a signed-out visitor may open. */
  readonly found: boolean;
  /** Whether search may list it: on, and the page one the app does not hide. */
  readonly index: boolean;
  /** The `<title>`. */
  readonly title: string;
  readonly description?: string;
  readonly canonical: string;
  /** The schema.org data, each a JSON-LD object with its `@context`; none where it is not indexed. */
  readonly jsonLd: readonly Record<string, unknown>[];
  /** The tags beside the title: description, canonical, robots, the share card. */
  readonly tags: readonly HeadTag[];
  /** The tags and the structured data as HTML, escaped, for a host to write into its head after its `<title>`. */
  readonly html: string;
}

/** One answer to a request, as plain data: a host makes its own response of it. */
export interface FoundAnswer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
  readonly headers: Readonly<Record<string, string>>;
}

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

/** What the app says, where it has the shape the checker holds it to; a malformed one is off. */
const findableOf = (app: GraviewApp<AnySchema>): AppFindable | false => findableOfApp(app);

/**
 * WHETHER THE APP'S POLICY SHOWS THE SIGNED-OUT SEAT ANY RECORD: how
 * `graview serve` tells a public app from a private one. An app that
 * declares no policy keeps nothing from anybody, so nothing says it is
 * meant for strangers, and it is not counted public.
 */
export function servesSignedOut<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, seat: Principal = SIGNED_OUT): boolean {
  // The policy the app declared, not the one the framework folds in beside its rooms (which lets the app's members do everything where none was declared).
  if (!unfoldedApp(app).policy) return false;
  const { seen, kept } = sightOf(store, seat);
  for (const kind of seen.schema.kinds as readonly string[]) {
    if (kept.has(kind) || isFrameworkKind(seen.schema.tryDefinition(kind))) continue;
    if (seen.graph.nodesOfKind(kind).length > 0) return true;
  }
  return false;
}

const trimSite = (site: string): string => site.replace(/\/+$/, "");

/** The app's own words for a search result: `findable.title`, else its brand's name, else its name; `findable.description`, else who it is for. */
function appWords(app: GraviewApp<AnySchema>): { readonly title: string; readonly description?: string } {
  const findable = findableOf(app);
  const title = (findable && findable.title) || app.brand?.name || app.name;
  const description = (findable && findable.description) || app.purpose?.for;
  return { title, ...(description ? { description } : {}) };
}

/** What the app hides, as sets. */
function hiddenOf(app: GraviewApp<AnySchema>) {
  const findable = findableOf(app);
  const hide = findable ? findable.hide : undefined;
  const places = new Set((hide?.places ?? []).map((place) => place.trim().toLowerCase()));
  return {
    kinds: new Set(hide?.kinds ?? []),
    records: new Set(hide?.records ?? []),
    place: (place: AppPlace) => places.has(place.slug) || places.has(place.address.toLowerCase()) || places.has(place.title.toLowerCase()),
  };
}

const oneLine = (text: string, most = 300): string => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line;
};

/** A record's line: its kind's describe line where it says more than its name, else what a glance at it says — read from what the seat is served. */
function recordLine(seen: Store<AnySchema>, node: Node, title: string, locale: string): string | undefined {
  const definition = seen.schema.tryDefinition(node.kind);
  const said = definition?.describe ? describeNode(definition, node as never) : undefined;
  if (said && said !== title) return oneLine(said, 200);
  const fields = readableFields(node as Record<string, unknown>, definition, { limit: 3, said: [title], glance: true, noReader: true, locale, who: whoIn(seen.graph as never, seen.schema) });
  const line = fields.map((field) => field.alone).join(" · ");
  return line ? oneLine(line, 200) : undefined;
}

/** The locale the outputs say days and numbers in: the reader's, the brand's, else en-US. */
const localeOf = (app: GraviewApp<AnySchema>, options: FoundOptions): string => localeFor(options.locale ?? options.look?.brand?.locale ?? app.brand?.locale);

/** What the reader's options say of a place, for `readPlace`. */
const readOptions = (options: FoundOptions, seat: Principal) => ({ viewer: seat, brand: options.look?.brand, locale: options.locale, today: options.today });

/**
 * WHAT SEARCH AND AI ARE TOLD OF THE APP: whether it is on, its words, and
 * every page a signed-out visitor may open that the app does not hide —
 * each place the seat is drawn that is there for it (the scene, which
 * moves, aside), then each record of a kind it sees that is not set aside.
 */
export function foundSite<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, options: FoundOptions): FoundSite {
  return siteOf(store, app, options, true);
}

/* ------------------------------------------------- what is read, kept */

/**
 * WHAT ONE READING OF THE APP HOLDS, kept until the store changes: the
 * site (each record's line said once asked), `llms.txt`, and the graph
 * the pages are drawn from. Keyed on the store's version and what it last
 * published, and on everything the options say, so a change, a publish or
 * another reader's options is read afresh.
 */
interface Reading {
  readonly key: string;
  readonly app: object;
  readonly look: unknown;
  readonly files: unknown;
  site?: FoundSite;
  lined?: FoundSite;
  llms?: { readonly body: string | undefined };
  shown?: Store<AnySchema>;
}
const READINGS = new WeakMap<object, Reading[]>();
/** The readings kept of one store at once: one per reader's options, the newest first. */
const MOST_READINGS = 4;

function readingOf<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, options: FoundOptions): Reading {
  const key = JSON.stringify([store.version, store.publishedSeq ?? null, trimSite(options.site), options.public ?? null, options.seat ?? SIGNED_OUT, options.locale ?? null, options.timeZone ?? null, options.today ?? null]);
  const held = READINGS.get(store) ?? [];
  const kept = held.find((one) => one.key === key && one.app === app && one.look === options.look && one.files === options.files);
  if (kept) return kept;
  const reading: Reading = { key, app, look: options.look, files: options.files };
  READINGS.set(store, [reading, ...held.filter((one) => one.key.startsWith(`[${store.version},`))].slice(0, MOST_READINGS));
  return reading;
}

/** The site as last read, lines said where asked: a reading with them serves one that needs none. */
function siteOf<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, options: FoundOptions, lines: boolean): FoundSite {
  const reading = readingOf(store, app, options);
  if (reading.lined) return reading.lined;
  if (!lines && reading.site) return reading.site;
  const site = readSite(store, app, options, lines);
  if (lines) reading.lined = site;
  else reading.site = site;
  return site;
}

/**
 * THE GRAPH A PAGE IS DRAWN FROM: what the seat is served, less what the
 * app hides, so a page's lists, its relations and the home's counts hold
 * to `hide` as the sitemap does. Where nothing is hidden, the store itself.
 */
function shownOf<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, options: FoundOptions): Store<S> {
  const reading = readingOf(store, app, options);
  if (reading.shown) return reading.shown as unknown as Store<S>;
  const declared = app as unknown as GraviewApp<AnySchema>;
  const hidden = hiddenOf(declared);
  if (hidden.kinds.size === 0 && hidden.records.size === 0) return store;
  const seat = options.seat ?? SIGNED_OUT;
  const { seen, kept } = sightOf(store, seat);
  const snapshot = seen.graph.snapshot();
  const gone = (node: { readonly id: string; readonly kind: string }) => kept.has(node.kind) || hidden.kinds.has(node.kind) || hidden.records.has(node.id);
  const nodes = snapshot.nodes.filter((node) => !gone(node));
  const there = new Set(nodes.map((node) => node.id));
  const edges = snapshot.edges.filter((edge) => there.has(edge.from) && there.has(edge.to));
  // Served already, so every kind left is seen whole, and a hidden or kept one by nobody: kept from the seat, it is drawn nowhere.
  const shownKinds = (seen.schema.kinds as readonly string[]).filter((kind) => !kept.has(kind) && !hidden.kinds.has(kind));
  const policy: Policy = { grants: store.policy?.grants ?? [], ...(store.policy?.roles ? { roles: store.policy.roles } : {}), sees: [{ roles: "*", kinds: shownKinds }] };
  const shown = new GraphStore<AnySchema>({
    schema: store.schema as unknown as AnySchema,
    snapshot: { nodes, edges } as never,
    policy,
    validate: false,
    ...(declared.modules ? { modules: declared.modules, enabledModules: [...store.modules.enabled] } : {}),
  });
  reading.shown = shown;
  return shown as unknown as Store<S>;
}

/** The site as read now, each record's line said only where asked (`lines`): what `llms.txt` reads, and the sitemap and one page do not. */
function readSite<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, options: FoundOptions, lines: boolean): FoundSite {
  const seat = options.seat ?? SIGNED_OUT;
  const declared = app as unknown as GraviewApp<AnySchema>;
  const isPublic = options.public ?? servesSignedOut(store, app, seat);
  const findable = findableOf(declared);
  const on = isPublic && findable !== false;
  const ai = on && (findable ? findable.ai !== false : false);
  const words = appWords(declared);
  const site = trimSite(options.site);
  if (!on) return { on, public: isPublic, ai, ...words, site, entries: [] };
  return sayingIn({ readerTimeZone: options.timeZone, appTimeZone: options.look?.brand?.timeZone ?? app.brand?.timeZone }, () => {
    const hidden = hiddenOf(declared);
    const { seen, kept } = sightOf(store, seat);
    const entries: FoundEntry[] = [];
    const locale = localeOf(declared, options);
    // Each place the seat is drawn that is not over a kind kept from it: what the static page finds there (`readPlace`'s `there`).
    for (const place of placesOf(app, { principal: seat })) {
      if (place.slug === OVERVIEW_SLUG || hidden.place(place)) continue;
      if (place.kind !== null && (kept.has(place.kind) || hidden.kinds.has(place.kind))) continue;
      const home = place.address === "/";
      const definition = place.kind !== null ? seen.schema.tryDefinition(place.kind) : undefined;
      const description = home ? words.description : (definition?.description ?? undefined);
      entries.push({ address: place.address, title: home ? words.title : place.title, ...(description ? { description: oneLine(description, 200) } : {}), place: true, ...(place.kind !== null ? { kind: place.kind } : {}) });
    }
    for (const kind of seen.schema.kinds as readonly string[]) {
      if (kept.has(kind) || hidden.kinds.has(kind)) continue;
      const definition = seen.schema.tryDefinition(kind);
      if (isFrameworkKind(definition)) continue;
      for (const node of seen.graph.nodesOfKind(kind) as readonly Node[]) {
        if (hidden.records.has(node.id) || !isCurrent(definition, node as never)) continue;
        const title = labelOf(definition, node as never);
        const description = lines ? recordLine(seen as Store<AnySchema>, node, title, locale) : undefined;
        entries.push({ address: recordPath(seen.schema, kind, node.id), title, ...(description ? { description } : {}), place: false, kind, id: node.id });
      }
    }
    return { on, public: isPublic, ai, ...words, site, entries };
  });
}

/* ------------------------------------------------------------ the files */

const xml = (text: string): string => text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]!);

/** Every address, absolute and spelled as a URL may be. */
const urlOf = (site: string, address: string): string => `${site}${address.split("/").map((part) => encodeURIComponent(safeDecode(part))).join("/")}`;
function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The path robots rules say the app is under: the site's own path, with its slash. */
const pathOfSite = (site: string): string => {
  try {
    return `${new URL(site).pathname.replace(/\/+$/, "")}/`;
  } catch {
    return "/";
  }
};

/**
 * THE ROBOTS RULES: on, every crawler may read the app and is told where
 * its sitemap is — except, with `ai: false`, each of `AI_CRAWLERS`. Turned
 * off, every crawler may still read it, so each page's noindex is seen; not
 * public, every crawler is kept out. Said for the app's own path,
 * so a host of many apps under one origin puts each app's lines in its one
 * file.
 */
export function robotsTxt(found: FoundSite): string {
  const under = pathOfSite(found.site);
  // Not served signed out: nothing to read. Served but turned off: read, so each page's noindex is seen and an address listed before is let go.
  if (!found.public) return `User-agent: *\nDisallow: ${under}\n`;
  if (!found.on) return `User-agent: *\nAllow: ${under}\n`;
  const lines = ["User-agent: *", `Allow: ${under}`, ""];
  if (!found.ai) for (const crawler of AI_CRAWLERS) lines.push(`User-agent: ${crawler}`, `Disallow: ${under}`, "");
  lines.push(`Sitemap: ${found.site}/sitemap.xml`);
  return `${lines.join("\n")}\n`;
}

/** The sitemap: every page found, at its address — or none at all, when it is off. */
export function sitemapXml(found: FoundSite): string | undefined {
  if (!found.on) return undefined;
  const urls = found.entries.slice(0, MOST_SITEMAP_URLS).map((entry) => `  <url><loc>${xml(urlOf(found.site, entry.address))}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** Markdown's own characters in a line of text, said as text. */
const md = (text: string): string => text.replace(/([\\`*_{}[\]<>#|!])/g, "\\$1").replace(/\s*\n\s*/g, " ");

/** Where a page's Markdown is: its address with `.md`, the home's `/index.md`. */
export const markdownAddress = (address: string): string => (address === "/" ? "/index.md" : `${address.replace(/\/+$/, "")}.md`);

/**
 * `llms.txt` (llmstxt.org): the app's name, its line, and its public pages
 * by place and by kind, each linked to its Markdown — or none, when it is
 * off or AI may not read it.
 */
export function llmsTxt<S extends AnySchema>(found: FoundSite, app: GraviewApp<S>): string | undefined {
  if (!found.on || !found.ai) return undefined;
  const out = [`# ${md(found.title)}`, ""];
  if (found.description) out.push(`> ${md(found.description)}`, "");
  out.push(`Each page below is also plain HTML at its address without the \`.md\`.`, "");
  const item = (entry: FoundEntry) => `- [${md(entry.title)}](${urlOf(found.site, markdownAddress(entry.address))})${entry.description ? `: ${md(entry.description)}` : ""}`;
  const places = found.entries.filter((entry) => entry.place);
  if (places.length > 0) out.push("## Places", "", ...places.map(item), "");
  const byKind = new Map<string, FoundEntry[]>();
  for (const entry of found.entries) if (!entry.place) byKind.set(entry.kind!, [...(byKind.get(entry.kind!) ?? []), entry]);
  for (const [kind, entries] of byKind) {
    const definition = app.schema.tryDefinition(kind) as { plural?: string } | undefined;
    out.push(`## ${md(definition?.plural ?? places.find((place) => place.kind === kind)?.title ?? kind)}`, "", ...entries.slice(0, MOST_LLMS_RECORDS).map(item));
    if (entries.length > MOST_LLMS_RECORDS) out.push(`- ${entries.length - MOST_LLMS_RECORDS} more, each in the sitemap: ${found.site}/sitemap.xml`);
    out.push("");
  }
  return `${out.join("\n").trimEnd()}\n`;
}

/* ------------------------------------------------------- a page's head */

/** The page an address names, as found: its entry where it has one, and whether a signed-out visitor may open it at all. */
function pageAt<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, found: FoundSite, address: string, options: FoundOptions) {
  const seat = options.seat ?? SIGNED_OUT;
  const read = readPlace(shownOf(store, app, options), app, address, readOptions(options, seat));
  const there = read.there && read.described.ok;
  const description = there ? read.described.description : undefined;
  const canonicalPath = description ? (description.drawnBy === "record" ? recordPath(read.seen.schema, description.place.kind!, description.place.slug) : description.place.address) : address;
  const listed = found.entries.find((one) => one.address === canonicalPath);
  // A record's line, said for its own page where the site was read without them.
  const node = listed && !listed.place && listed.description === undefined ? (read.seen.graph.getNode(listed.id!) as Node | undefined) : undefined;
  const line = node ? recordLine(read.seen, node, listed!.title, read.locale) : undefined;
  const entry = line ? { ...listed!, description: line } : listed;
  return { read, there, description, canonicalPath, entry };
}

/** A record's value for one property, read from what the seat is served: a field's value, or the names of the records a relation reaches. */
function valueOf(seen: Store<AnySchema>, shows: (other: { readonly id: string; readonly kind: string }) => boolean, node: Node, field: string, property: string): unknown {
  if (RELATION_PROPERTIES.has(property) && !(field in node)) {
    const names = seen.graph
      .out(node.id, field)
      .filter(shows)
      .map((other) => labelOf(seen.schema.tryDefinition(other.kind), other as never));
    return names.length === 0 ? undefined : names.length === 1 ? names[0] : names;
  }
  return node[field];
}

/** A picture's absolute address, from a record's files or a link it keeps. */
function pictureOf(value: unknown, site: string, files: StaticFiles | undefined): string | undefined {
  const picture = filesOf(value).find((file: FileValue) => isImage(file));
  const href = picture ? fileSrc(files as never, picture.href) : typeof value === "string" && /^https?:\/\//i.test(value) ? value : undefined;
  if (!href) return undefined;
  try {
    return new URL(href, `${site}/`).href;
  } catch {
    return undefined;
  }
}

const said = (value: unknown): string | undefined => (typeof value === "string" ? (value.trim() === "" ? undefined : value.trim()) : typeof value === "number" && Number.isFinite(value) ? String(value) : undefined);

/** One record's schema.org object, its type's properties filled from the fields the declaration says or the framework guesses. */
function entityOf(seen: Store<AnySchema>, kept: ReadonlySet<string>, app: GraviewApp<AnySchema>, stored: Node, url: string, options: FoundOptions, locale: string): Record<string, unknown> {
  const definition = seen.schema.tryDefinition(stored.kind);
  // A relation names only what the seat sees and the app does not hide.
  const hidden = hiddenOf(app);
  const shows = (other: { readonly id: string; readonly kind: string }) => !kept.has(other.kind) && !hidden.kinds.has(other.kind) && !hidden.records.has(other.id);
  // Its computed fields too, worked out over what the seat is served.
  const node = ((definition as { computed?: object } | undefined)?.computed ? withComputed(seen.schema, seen.graph as never, stored as never) : stored) as Node;
  const findable = findableOf(app);
  const kindSays: FindableKind | undefined = findable ? findable.kinds?.[node.kind] : undefined;
  const type = kindSays?.is;
  const fields = findableFieldsOf(definition as never, kindSays);
  const title = labelOf(definition, node as never);
  const name = said(fields["name"] !== undefined ? valueOf(seen, shows, node, fields["name"], "name") : undefined) ?? title;
  const out: Record<string, unknown> = { "@type": type ? FINDABLE_TYPES[type] : "WebPage", name, url };
  const description = said(fields["description"] !== undefined ? valueOf(seen, shows, node, fields["description"], "description") : undefined) ?? recordLine(seen, node, title, locale);
  if (description) out["description"] = oneLine(description, 500);
  if (type === "article") out["headline"] = oneLine(name, 110);
  for (const [property, field] of Object.entries(fields)) {
    if (property === "name" || property === "description") continue;
    const value = valueOf(seen, shows, node, field, property);
    if (value === undefined || value === null || value === "") continue;
    const one = Array.isArray(value) && property !== "image" ? said(value[0]) : said(value);
    switch (property) {
      case "image": {
        const picture = pictureOf(value, options.site, options.files);
        if (picture) out["image"] = picture;
        break;
      }
      case "location":
        if (one) out["location"] = { "@type": "Place", name: one, address: one };
        break;
      case "organizer":
      case "worksFor":
        if (one) out[property] = { "@type": "Organization", name: one };
        break;
      case "author":
        if (one) out["author"] = { "@type": "Person", name: one };
        break;
      case "brand":
        if (one) out["brand"] = { "@type": "Brand", name: one };
        break;
      case "geo": {
        const point = value as { lat?: unknown; lng?: unknown };
        if (typeof point.lat === "number" && typeof point.lng === "number") out["geo"] = { "@type": "GeoCoordinates", latitude: point.lat, longitude: point.lng };
        break;
      }
      case "price": {
        // A number, or text that is one and nothing else ("12.50"); "Call us" and "12,50" fill nothing.
        const amount = typeof value === "number" ? value : typeof value === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(value) ? Number(value) : (value as { amount?: unknown }).amount;
        const currency = (value as { currency?: unknown }).currency ?? app.brand?.currency;
        if (typeof amount === "number" && Number.isFinite(amount)) out["offers"] = { "@type": "Offer", price: amount, ...(typeof currency === "string" ? { priceCurrency: currency } : {}), url };
        break;
      }
      case "answer":
        if (one) out["acceptedAnswer"] = { "@type": "Answer", text: one };
        break;
      default:
        if (one) out[property] = one;
    }
  }
  return out;
}

/** A page's schema.org data, read as the seat is served. */
function jsonLdOf<S extends AnySchema>(page: ReturnType<typeof pageAt<S>>, app: GraviewApp<S>, found: FoundSite, options: FoundOptions): Record<string, unknown>[] {
  const { read, description } = page;
  if (!description) return [];
  const seen = read.seen;
  const declared = app as unknown as GraviewApp<AnySchema>;
  const url = urlOf(found.site, page.canonicalPath);
  const context = { "@context": "https://schema.org" };
  if (description.drawnBy === "record") {
    const node = seen.graph.getNode(description.place.slug) as Node | undefined;
    if (!node) return [];
    const entity = entityOf(seen, read.kept, declared, node, url, options, read.locale);
    // A question is said on its own page as a page of one question and its answer.
    return [entity["@type"] === "Question" ? { ...context, "@type": "FAQPage", url, mainEntity: [entity] } : { ...context, ...entity }];
  }
  if (page.canonicalPath === "/") return [{ ...context, "@type": "WebSite", name: found.title, ...(found.description ? { description: found.description } : {}), url: `${found.site}/` }];
  const kind = description.place.kind;
  const all = kind === null ? [] : found.entries.filter((entry) => !entry.place && entry.kind === kind);
  const listed = all.slice(0, MOST_LISTED);
  const findable = findableOf(declared);
  if (kind !== null && findable && findable.kinds?.[kind]?.is === "faq") {
    const questions = listed.map((entry) => entityOf(seen, read.kept, declared, seen.graph.getNode(entry.id!) as Node, urlOf(found.site, entry.address), options, read.locale));
    return [{ ...context, "@type": "FAQPage", name: description.place.title, url, mainEntity: questions }];
  }
  return [
    {
      ...context,
      "@type": kind === null ? "WebPage" : "CollectionPage",
      name: description.place.title,
      ...(page.entry?.description ? { description: page.entry.description } : {}),
      url,
      ...(listed.length > 0 ? { mainEntity: { "@type": "ItemList", numberOfItems: all.length, itemListElement: listed.map((entry, index) => ({ "@type": "ListItem", position: index + 1, url: urlOf(found.site, entry.address), name: entry.title })) } } : {}),
    },
  ];
}

/** Structured data as a script's text: nothing in it can end the script. */
const jsonInHtml = (value: unknown): string => JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/**
 * WHAT ONE PAGE'S HEAD SAYS TO SEARCH, SHARE CARDS AND AI, at an address
 * on the routed face (`/`, `/tasks`, `/tasks/task-1`, `/places/the-week`).
 * Off, not public, or a page the app hides, it says `noindex` and nothing
 * else: no description, no share card, no structured data.
 */
export function foundHead<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, address: string, options: FoundOptions, found: FoundSite = foundSite(store, app, options)): FoundHead {
  return sayingIn({ readerTimeZone: options.timeZone, appTimeZone: options.look?.brand?.timeZone ?? app.brand?.timeZone }, () => {
    const page = pageAt(store, app, found, address, options);
    const index = found.on && page.there && page.entry !== undefined;
    const canonical = urlOf(found.site, page.canonicalPath);
    const placeTitle = page.description ? (page.canonicalPath === "/" ? found.title : page.description.place.title) : "Nothing lives at this address.";
    const title = placeTitle === found.title ? found.title : `${placeTitle} — ${found.title}`;
    const tags: HeadTag[] = [];
    if (!index) {
      tags.push({ tag: "meta", attributes: { name: "robots", content: "noindex, nofollow" } });
      return { found: page.there, index, title, canonical, jsonLd: [], tags, html: headHtml(tags) };
    }
    const description = page.entry?.description;
    const jsonLd = jsonLdOf(page, app, found, options);
    const image = typeof jsonLd[0]?.["image"] === "string" ? (jsonLd[0]["image"] as string) : undefined;
    if (description) tags.push({ tag: "meta", attributes: { name: "description", content: description } });
    tags.push({ tag: "link", attributes: { rel: "canonical", href: canonical } });
    tags.push({ tag: "meta", attributes: { name: "robots", content: "index, follow" } });
    tags.push({ tag: "meta", attributes: { property: "og:type", content: page.description?.drawnBy === "record" && jsonLd[0]?.["@type"] === "Article" ? "article" : "website" } });
    tags.push({ tag: "meta", attributes: { property: "og:site_name", content: found.title } });
    tags.push({ tag: "meta", attributes: { property: "og:title", content: placeTitle } });
    if (description) tags.push({ tag: "meta", attributes: { property: "og:description", content: description } });
    tags.push({ tag: "meta", attributes: { property: "og:url", content: canonical } });
    if (image) tags.push({ tag: "meta", attributes: { property: "og:image", content: image } });
    tags.push({ tag: "meta", attributes: { name: "twitter:card", content: image ? "summary_large_image" : "summary" } });
    if (found.ai) tags.push({ tag: "link", attributes: { rel: "alternate", type: "text/markdown", href: urlOf(found.site, markdownAddress(page.canonicalPath)) } });
    const html = headHtml(tags) + jsonLd.map((one) => `<script type="application/ld+json">${jsonInHtml(one)}</script>`).join("");
    return { found: page.there, index, title, ...(description ? { description } : {}), canonical, jsonLd, tags, html };
  });
}

/* ---------------------------------------------------------- the pages */

/** A public page as plain HTML: the static page (`renderPlace`) read as the signed-out seat, its head saying what `foundHead` says. */
export function foundHtml<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, address: string, options: FoundOptions, found: FoundSite = foundSite(store, app, options)): { readonly html: string; readonly found: boolean; readonly index: boolean } {
  const head = foundHead(store, app, address, options, found);
  const site = new URL(`${found.site}/`);
  const rendered = renderPlace(shownOf(store, app, options), app, address, {
    viewer: options.seat ?? SIGNED_OUT,
    base: site.pathname.replace(/\/+$/, ""),
    head: { title: head.title, html: head.html },
    ...(options.look ? { look: options.look } : {}),
    ...(options.locale ? { locale: options.locale } : {}),
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
    ...(options.today ? { today: options.today } : {}),
    ...(options.files ? { files: options.files } : {}),
  });
  return { html: rendered.html, found: rendered.found, index: head.index };
}

/** Parts as Markdown: headings, lines, facts as a list, lists of records linked to their pages. */
function partsMarkdown(parts: readonly DescribedPart[], depth: number, link: (item: DescribedItem) => string | undefined, out: string[]): void {
  for (const part of parts) {
    switch (part.t) {
      case "heading":
        out.push(`${"#".repeat(Math.min(6, Math.max(2, part.level + depth - 1)))} ${md(part.text)}`, "");
        break;
      case "text":
      case "badge":
        out.push(md(part.text), "");
        break;
      case "field":
      case "progress":
        out.push(`- **${md(part.label)}:** ${md(part.text)}`);
        break;
      case "figure":
        out.push(`**${md(part.text)}**${part.label ? ` ${md(part.label)}` : ""}`, "");
        break;
      case "list":
        for (const group of part.groups) {
          if (group.heading) out.push("", `${"#".repeat(Math.min(6, depth + 2))} ${md(group.heading)}`, "");
          for (const item of group.items) {
            // A record the app hides is not told of.
            if (link(item) === undefined) continue;
            const glance = item.parts.flatMap((one) => (one.t === "field" || one.t === "progress" ? [`${one.label}: ${one.text}`] : one.t === "text" || one.t === "badge" ? [one.text] : []));
            out.push(`- [${md(item.title)}](${link(item)})${glance.length > 0 ? ` — ${md(glance.join(" · "))}` : ""}`);
          }
        }
        if (part.groups.length === 0 && part.empty) out.push(md(part.empty));
        if (part.more) out.push(`- and ${part.more} more`);
        out.push("");
        break;
      case "view":
        if (part.parts) partsMarkdown(part.parts, depth, link, out);
        break;
    }
  }
}

/**
 * A PUBLIC PAGE AS MARKDOWN, for an assistant that reads without running
 * the page: the same reading the static page writes — `describePlace` as
 * the signed-out seat, a record's facts and the records it relates to —
 * in Markdown, every link absolute. A page a signed-out visitor may not
 * open is answered as one that does not exist.
 */
export function foundMarkdown<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, address: string, options: FoundOptions, found: FoundSite = foundSite(store, app, options)): { readonly markdown: string; readonly found: boolean } {
  return sayingIn({ readerTimeZone: options.timeZone, appTimeZone: options.look?.brand?.timeZone ?? app.brand?.timeZone }, () => {
    const page = pageAt(store, app, found, address, options);
    // A page the app hides, or one it does not list (a record set aside), is told of no more than one that is not there.
    if (!page.there || !page.description || !page.entry) return { markdown: "# Nothing lives at this address.\n", found: false };
    const { read, description } = page;
    const seen = read.seen;
    const hidden = hiddenOf(app as unknown as GraviewApp<AnySchema>);
    const told = (kind: string, id: string) => !hidden.kinds.has(kind) && !hidden.records.has(id);
    const link = (item: DescribedItem) => (told(item.kind, item.id) ? urlOf(found.site, recordPath(seen.schema, item.kind, item.id)) : undefined);
    const out: string[] = [];
    const title = page.canonicalPath === "/" ? found.title : description.place.title;
    out.push(`# ${md(title)}`, "");
    const lede = page.entry?.description ?? (page.canonicalPath === "/" ? found.description : undefined);
    if (lede) out.push(`> ${md(lede)}`, "");
    const parts = description.parts.filter((part, index) => !(index === 0 && part.t === "heading" && part.level === 1));
    partsMarkdown(parts, 1, link, out);
    if (description.drawnBy === "record") {
      for (const group of relationsOf(seen, description.place.slug, read.kept)) {
        const targets = group.targets.filter((one) => told(one.kind, one.id));
        if (targets.length === 0) continue;
        out.push("", `## ${md(group.heading)}`, "");
        for (const target of targets) out.push(`- [${md(target.label)}](${urlOf(found.site, recordPath(seen.schema, target.kind, target.id))})`);
      }
    }
    if (description.facts && description.facts.length > 0) {
      out.push("", "## Facts", "");
      for (const fact of description.facts) out.push(`- **${md(fact.label)}:** ${md(fact.value ?? "—")}`);
    }
    out.push("", `Source: ${urlOf(found.site, page.canonicalPath)}`);
    return { markdown: `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`, found: true };
  });
}

/* --------------------------------------------------------- the answer */

const TEXT = "text/plain; charset=utf-8";
const answer = (status: number, type: string, body: string, headers: Record<string, string> = {}): FoundAnswer => ({ status, type, body, headers: { "cache-control": "no-cache", ...headers } });

/**
 * ANSWER ONE REQUEST, at a path under the app's base: `/robots.txt`,
 * `/sitemap.xml`, `/llms.txt`, a page's Markdown (`/tasks/task-1.md`, the
 * home's `/index.md`), and — with `pages` — a page's plain HTML at its own
 * address. Undefined for a path that is none of these, for a page a
 * signed-out visitor may not open, and for every one but the robots rules
 * when the app is not public: a host answers those as it always did.
 * `path` is the path as it arrived, still percent-encoded.
 *
 * Every answer is read as the signed-out seat, whoever asked: a host never
 * hands this the asking seat.
 */
export function answerFound<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, path: string, options: FoundOptions & { readonly pages?: boolean }): FoundAnswer | undefined {
  // The route first: a path that is none of these, or names no page the app could have, is not read at all.
  const decoded = safeDecode(path);
  if (decoded.startsWith("/graview/") || decoded.startsWith("/api/")) return undefined;
  const seat = options.seat ?? SIGNED_OUT;
  const fixed = path === "/robots.txt" || path === "/sitemap.xml" || path === "/llms.txt";
  // A record whose id ends in `.md` is its page before it is anything's Markdown.
  const asPage = !fixed && options.pages === true && mayBePage(store, app, path, seat);
  const markdownOf = !fixed && path.endsWith(".md") ? (path === "/index.md" ? "/" : path.slice(0, -3)) : undefined;
  const markdown = markdownOf !== undefined && mayBePage(store, app, markdownOf, seat);
  if (!fixed && !asPage && !markdown) return undefined;
  const found = siteOf(store, app, options, path === "/llms.txt");
  const noindex = { "x-robots-tag": "noindex" };
  if (path === "/robots.txt") return answer(200, TEXT, robotsTxt(found));
  if (!found.public) return undefined;
  if (path === "/sitemap.xml") {
    const body = sitemapXml(found);
    return body === undefined ? answer(404, TEXT, "No sitemap: this app is not offered to search.\n", noindex) : answer(200, "application/xml; charset=utf-8", body);
  }
  if (path === "/llms.txt") {
    const reading = readingOf(store, app, options);
    reading.llms ??= { body: llmsTxt(found, app) };
    const body = reading.llms.body;
    return body === undefined ? answer(404, TEXT, "Nothing here for AI assistants: this app is not offered to them.\n", noindex) : answer(200, "text/markdown; charset=utf-8", body, { "x-robots-tag": "noindex" });
  }
  if (asPage) {
    // A page a signed-out visitor may not open is the host's to answer, as it answers any address it does not know.
    const page = foundHtml(store, app, path, options, found);
    if (page.found) return answer(200, "text/html; charset=utf-8", page.html, page.index ? {} : noindex);
  }
  if (!markdown) return undefined;
  if (!found.ai) return answer(404, TEXT, "Nothing here for AI assistants: this app is not offered to them.\n", noindex);
  const page = foundMarkdown(store, app, markdownOf!, options, found);
  return answer(page.found ? 200 : 404, "text/markdown; charset=utf-8", page.markdown, { "x-robots-tag": "noindex" });
}

/** The addresses a page of the app could be at, for one seat: each place's, and each kind's word for its records. */
const SHAPES = new WeakMap<object, Map<string, { readonly places: ReadonlySet<string>; readonly kinds: ReadonlySet<string> }>>();

/** Whether a path, as it arrived, could name a page at all, read from the declaration alone: a place's address, or `/<kind's word>/<id>`. */
function mayBePage<S extends AnySchema>(store: Store<S>, app: GraviewApp<S>, path: string, seat: Principal): boolean {
  const byApp = SHAPES.get(app) ?? new Map();
  SHAPES.set(app, byApp);
  const seatKey = JSON.stringify(seat);
  let shape = byApp.get(seatKey);
  if (!shape) {
    const places = new Set(placesOf(app, { principal: seat }).map((place) => place.address.replace(/\/+$/, "") || "/"));
    const kinds = new Set((store.schema.kinds as readonly string[]).map((kind) => recordPath(store.schema, kind, "x").split("/")[1]!));
    shape = { places, kinds };
    byApp.set(seatKey, shape);
  }
  const bare = path.split(/[?#]/)[0]!;
  if (shape.places.has(safeDecode(bare.replace(/\/+$/, "") || "/"))) return true;
  const parts = bare.split("/").map(safeDecode);
  // `/<word>/<id>`: an id may hold a slash only spelled as %2F, so the path as it arrived has two parts.
  return parts.length === 3 && parts[0] === "" && shape.kinds.has(parts[1]!) && parts[2] !== "";
}
