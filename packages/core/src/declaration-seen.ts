/**
 * `@graview/core/declaration-seen` — THE DECLARATION AS ONE SEAT MAY SEE IT.
 *
 * A host that hands a page, a model or a tool the app's declaration hands
 * each seat the declaration its sight reaches: the kinds it sees some
 * record of, or may begin, and of each the fields some sight that shows it
 * the kind shows — by the same judgment the store serves its records by
 * (`Store.kindsKeptFrom`, `keptOnEveryRecord`). What names only what is
 * left out goes with it, as the studio's own edits take it away
 * (`editDocument`'s `remove-kind` and `remove-field`): the relations to
 * it, its lists and lenses, the acts that make, write or connect it, the
 * computed fields and rules that read it, where the app opens. The result
 * compiles, so a page handed it draws.
 *
 * Whoever keeps the app (`keepsTheDeclaration`, or what the host says) is
 * handed the declaration whole, as is a seat of an app that keeps nothing
 * from anybody — but for who set each workflow, which only the app's
 * owners and the host's own system are shown (`seesWorkflowSetters`).
 *
 * On no page: it edits a document, which a page never does up front.
 */
import { editDocument, type DocumentEdit, type GraviewDocument } from "./document/index.js";
import { upgradeDocument } from "./document/upgrade.js";
import { jobWorldOfDocument } from "./job-findings.js";
import { actingAs, actingSeat, grantReaches, grantsTo, isBounded, isLinkVisitor, isVisitorSeat, seatsOf } from "./permissions/policy.js";
import { roomsOpenTo } from "./rooms/shape.js";
import { withoutWorkflowSetters } from "./workflows/setter.js";
import { seesWorkflowSetters } from "./document/maker-reach.js";
import type { AppRooms } from "./rooms/shape.js";
import { keptOnEveryRecord } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import type { AnySchema } from "./schema/schema.js";
import type { Store } from "./store.js";

/** What judging a seat's declaration reads of a store: its sight, its policy, its modules and who may administer them. */
export type SeenDeclarationStore = Pick<Store<AnySchema>, "policy" | "modules" | "kindsKeptFrom" | "mayAdminister">;

export interface DeclarationSeenOptions {
  /**
   * Whether the seat keeps the app — whoever may change its declaration —
   * and so is handed it whole: the host's own judgment where it has one
   * (an owner it keeps outside the policy). `keepsTheDeclaration`, unsaid.
   */
  readonly keeps?: boolean;
  /**
   * Whether the seat is shown who set each workflow (`setBy`): the host's
   * own judgment where it has one (an owner it keeps outside the policy).
   * Unsaid, the app's owners and the host's own system are
   * (`seesWorkflowSetters`); every other seat's declaration says none,
   * handed whole or not.
   */
  readonly seesSetters?: boolean;
}

type Doc = { kinds?: Record<string, { fields?: Record<string, unknown>; computed?: Record<string, unknown> }>; [key: string]: unknown };

/**
 * WHETHER A SEAT KEEPS THE APP, by its declaration: whoever administers
 * every module that is administered, and with a policy, may do every act on
 * every kind; with neither, whoever is here. Never a seat bounded by another's, a visitor, the seat
 * signed-out visitors share, or a person on the link who is not a member.
 */
export function keepsTheDeclaration(store: SeenDeclarationStore, seat: Principal): boolean {
  if (isBounded(seat) || isVisitorSeat(seat) || isLinkVisitor(seat)) return false;
  // Whatever is administered, each module of it: the declaration names them all.
  const administered = [...store.modules.administered.keys()];
  if (administered.length > 0 && !administered.every((name) => store.mayAdminister(name, seat))) return false;
  const policy = store.policy;
  if (!policy) return true;
  const acting = actingAs(seat);
  return policy.grants.some((grant) => grant.mutations === "*" && !grant.self && !grant.ownEnd && !grant.heldIn && (grant.kinds === undefined || grant.kinds === "*") && grantReaches(grant, acting));
}

/** An edit `editDocument` names in a refusal's way out, in its own words: `{"op": "remove-view", "title": "…"}`. */
function editsNamedIn(fix: string | undefined): DocumentEdit[] {
  if (!fix) return [];
  const out: DocumentEdit[] = [];
  for (const match of fix.matchAll(/\{"op": "remove-view", "title": ("(?:[^"\\]|\\.)*")\}/g)) {
    try {
      out.push({ op: "remove-view", title: JSON.parse(match[1]!) as string });
    } catch {
      // Not one to apply.
    }
  }
  return out;
}

/** One edit applied, and the edits its refusal names as its way out first where it names any; the document as it was where neither takes. */
function applied(document: GraviewDocument, edit: DocumentEdit): GraviewDocument | undefined {
  const once = editDocument(document, [edit]);
  if (once.ok) return once.document;
  const first = once.findings.flatMap((finding) => editsNamedIn(finding.fix));
  if (first.length === 0) return undefined;
  const again = editDocument(document, [...first, edit]);
  return again.ok ? again.document : undefined;
}

/** The declaration with nothing of the app's kinds in it: what a seat that sees no kind of it is handed. */
function nothingSeen(document: Doc): GraviewDocument {
  const keep = ["format", "formatVersion", "name", "description", "address", "brand"] as const;
  const out: Record<string, unknown> = {};
  for (const key of keep) if (document[key] !== undefined) out[key] = document[key];
  const brand = out["brand"] as Record<string, unknown> | undefined;
  // A hue is said per kind: none is left to say it of.
  if (brand && "accents" in brand) {
    const { accents: _accents, ...rest } = brand;
    out["brand"] = rest;
  }
  // A document declares a kind: one of nobody's, holding nothing, in place of the app's.
  return { ...out, kinds: { [NOTHING_KIND]: { noun: "record", plural: "records", label: "{name}", fields: { name: { type: "string", required: true } } } } } as unknown as GraviewDocument;
}

/** The one kind a declaration handed to a seat that sees none of the app's declares: no record is ever of it. */
export const NOTHING_KIND = "record";

/**
 * THE DECLARATION AS `seat` MAY SEE IT, from the document `store` was
 * compiled from: without the kinds the store keeps from the seat (and those
 * its modules have off), without the fields every sight that shows the seat
 * a kind keeps from it, and without what names only those. Handed whole to
 * whoever keeps the app and where nothing is kept from anybody, without who
 * set each workflow but to the seats `DeclarationSeenOptions.seesSetters`
 * names. Written in the current format.
 */
export function declarationSeenBy(document: GraviewDocument, store: SeenDeclarationStore, seat: Principal, options: DeclarationSeenOptions = {}): GraviewDocument {
  const setters = options.seesSetters ?? seesWorkflowSetters(seat, document as unknown as Record<string, unknown>);
  const handed = setters ? document : withoutWorkflowSetters(document);
  const keeps = options.keeps ?? keepsTheDeclaration(store, seat);
  if (keeps) return handed;
  const policy = store.policy;
  const off = store.modules.disabledKinds;
  const administered = store.modules.administered.size > 0;
  if (!policy?.sees?.length && off.size === 0 && !administered) return handed;
  const current = upgradeDocument(document).document as Doc;
  const kinds = Object.keys(current.kinds ?? {});
  const kept = store.kindsKeptFrom(seat);
  const hidden = kinds.filter((kind) => kept.has(kind) || off.has(kind));
  if (hidden.length === kinds.length) return nothingSeen(current);
  // Of what is left, the fields — and the worked-out values — every sight that shows the seat the kind keeps from it.
  const fields: [string, string][] = [];
  for (const kind of kinds) {
    if (hidden.includes(kind)) continue;
    const spec = current.kinds![kind]!;
    for (const field of Object.keys(spec.fields ?? {})) if (keptOnEveryRecord(policy, seat, kind, field)) fields.push([kind, field]);
  }
  const sees = ((current["policy"] as { sees?: { roles?: unknown }[] } | undefined)?.sees ?? []);
  const nobodys = sees.length > 0 && !sees.some((sight) => reaches(sight, seat));
  let seen = withPolicyOfTheSeat(current, seat) as unknown as GraviewDocument;
  // The acts no grant left reaches: the seat may run none of them.
  for (const act of actsForOthers(seen)) seen = applied(seen, { op: "remove-act", act }) ?? seen;
  // The views drawn for roles the seat holds none of.
  for (const title of viewsForOthers(seen, seat)) seen = applied(seen, { op: "remove-view", title }) ?? withoutView(seen, title);
  const dropKind = (kind: string): boolean => {
    const next = applied(seen, { op: "remove-kind", kind });
    if (next === undefined) return false;
    seen = next;
    return true;
  };
  const also: string[] = [];
  for (const [kind, field] of fields) {
    if (also.includes(kind)) continue;
    const left = Object.keys((seen as unknown as Doc).kinds?.[kind]?.fields ?? {});
    const next = left.length > 1 ? applied(seen, { op: "remove-field", kind, field }) : undefined;
    // A field that cannot go alone — the kind's last, or one a sight reads to say who sees what — takes its kind with it: never said to a seat it is kept from.
    if (next === undefined) also.push(kind);
    else seen = next;
  }
  for (const [kind, spec] of Object.entries((seen as unknown as Doc).kinds ?? {})) {
    if (also.includes(kind) || hidden.includes(kind)) continue;
    for (const name of Object.keys(spec.computed ?? {})) {
      if (!keptOnEveryRecord(policy, seat, kind, name)) continue;
      const next = applied(seen, { op: "set-computed", kind, name, expr: null });
      if (next === undefined) also.push(kind);
      else seen = next;
    }
  }
  for (const kind of [...hidden, ...also]) {
    if (!(seen as unknown as Doc).kinds?.[kind]) continue;
    if (Object.keys((seen as unknown as Doc).kinds ?? {}).length === 1 || !dropKind(kind)) return nothingSeen(current);
  }
  return withSightsOfWhatIsLeft(withoutWhatNamesTheGone(seen, current, seat), nobodys);
}

/** The roles a seat is judged by: its own, as it acts, and each seat's that bounds it. */
const judgedAs = (seat: Principal): readonly Principal[] => seatsOf(seat).map((one) => actingAs(one));

/** Whether a grant's or a sight's roles reach the seat: every seat it is judged as, where it is bounded. */
const reaches = (said: { readonly roles?: unknown }, seat: Principal): boolean =>
  judgedAs(seat).every((one) => grantsTo({ roles: said.roles === "*" ? "*" : Array.isArray(said.roles) ? (said.roles as string[]) : [] }, one));

/**
 * The policy as it reads to the seat: the grants and the sights that reach
 * it, and no other seat's. What it may run and see is judged by these alone.
 */
function withPolicyOfTheSeat(document: Doc, seat: Principal): Doc {
  const policy = document["policy"] as { grants?: Record<string, unknown>[]; sees?: Record<string, unknown>[] } | undefined;
  if (!policy) return document;
  const out: Record<string, unknown> = { ...policy };
  if (Array.isArray(policy.grants)) out["grants"] = policy.grants.filter((grant) => reaches(grant, seat));
  if (Array.isArray(policy.sees) && policy.sees.length > 0) {
    const sees = policy.sees.filter((sight) => reaches(sight, seat));
    // Where none reaches the seat, the policy still says who sees what: one sight of a role the seat does not hold, of whatever kinds are left (`withSightsOfWhatIsLeft`).
    const other = policy.sees.find((sight) => Array.isArray(sight["roles"]) && (sight["roles"] as string[]).length > 0);
    out["sees"] = sees.length > 0 || !other ? sees : [{ roles: [(other["roles"] as string[])[0]], kinds: other["kinds"] }];
    if ((out["sees"] as unknown[]).length === 0) delete out["sees"];
  }
  return { ...document, policy: out };
}

/** The acts the document declares that no grant it holds names: where it holds a policy, nobody it is handed to may run them. */
function actsForOthers(document: GraviewDocument): string[] {
  const doc = document as unknown as { acts?: Record<string, unknown>; policy?: { grants?: { mutations?: unknown }[] } };
  const grants = doc.policy?.grants;
  if (!grants) return [];
  if (grants.some((grant) => grant.mutations === "*")) return [];
  const named = new Set(grants.flatMap((grant) => (Array.isArray(grant.mutations) ? (grant.mutations as string[]) : [])));
  return Object.keys(doc.acts ?? {}).filter((act) => !named.has(act));
}

/** The titles of the views and lists said to be for roles the seat holds none of. */
function viewsForOthers(document: GraviewDocument, seat: Principal): string[] {
  const items = ((document as unknown as { views?: { items?: Record<string, unknown>[] } }).views?.items ?? []) as Record<string, unknown>[];
  const held = new Set(judgedAs(seat).flatMap((one) => one.roles ?? []));
  return items.filter((item) => Array.isArray(item["roles"]) && !(item["roles"] as string[]).some((role) => held.has(role))).map((item) => String(item["title"] ?? item["id"] ?? item["of"] ?? ""));
}

/** A view taken out of the list where no edit takes it. */
function withoutView(document: GraviewDocument, title: string): GraviewDocument {
  const views = (document as unknown as { views?: { items?: Record<string, unknown>[] } }).views;
  if (!views?.items) return document;
  return { ...document, views: { ...views, items: views.items.filter((item) => String(item["title"] ?? item["id"] ?? item["of"] ?? "") !== title) } } as unknown as GraviewDocument;
}

/** Whether an expression names one of these kinds, quoted as `all('kind')` names one. */
const quotesAKind = (expr: unknown, kinds: ReadonlySet<string>): boolean =>
  typeof expr === "string" && [...kinds].some((kind) => expr.includes(`'${kind}'`) || expr.includes(`"${kind}"`));

/**
 * What only the host runs goes from a seat's declaration — its workflows,
 * connections, migrations and screens — and what names a kind or an act that
 * is gone goes with it: a form whose act is gone, a room on a kind that is
 * gone or for roles the seat holds none of, a module's share of what is
 * gone, a value worked out over a kind that is gone, a kind's search entry.
 */
function withoutWhatNamesTheGone(document: GraviewDocument, whole: Doc, seat: Principal): GraviewDocument {
  const doc = document as unknown as Doc;
  const kinds = new Set(Object.keys(doc.kinds ?? {}));
  const acts = new Set(Object.keys((doc["acts"] as object | undefined) ?? {}));
  const goneKinds = new Set(Object.keys(whole.kinds ?? {}).filter((kind) => !kinds.has(kind)));
  const out: Record<string, unknown> = { ...doc };
  for (const part of ["workflows", "connections", "migrations", "devices"] as const) delete out[part];
  const forms = doc["forms"] as Record<string, { act?: string }> | undefined;
  if (forms) {
    // A form is its visitor's: handed to a seat that holds its role, whose act is left.
    const held = new Set(judgedAs(seat).flatMap((one) => one.roles ?? []));
    const left = Object.fromEntries(Object.entries(forms).filter(([, form]) => typeof form?.act === "string" && acts.has(form.act) && held.has((form as { role?: string }).role ?? "visitor")));
    if (Object.keys(left).length > 0) out["forms"] = left;
    else delete out["forms"];
  }
  const rooms = doc["rooms"] as AppRooms | undefined;
  if (rooms) {
    const open = new Set(roomsOpenTo(rooms, actingSeat(seat)));
    const left = Object.fromEntries(Object.entries(rooms).filter(([id, room]) => open.has(id) && (room.about === undefined || room.about === "*" || kinds.has(room.about))));
    if (Object.keys(left).length > 0) out["rooms"] = left;
    else delete out["rooms"];
  }
  const modules = doc["modules"] as Record<string, { kinds?: string[]; mutations?: string[]; invariants?: string[]; requires?: string[] }> | undefined;
  if (modules && typeof modules === "object") {
    const rules = new Set(Object.keys((doc["rules"] as object | undefined) ?? {}));
    const trimmed = Object.entries(modules).flatMap(([name, module]): [string, Record<string, unknown>][] => {
      const kept = { ...module, ...(module.kinds ? { kinds: module.kinds.filter((kind) => kinds.has(kind)) } : {}), ...(module.mutations ? { mutations: module.mutations.filter((act) => acts.has(act)) } : {}), ...(module.invariants ? { invariants: module.invariants.filter((rule) => rules.has(rule)) } : {}) };
      const had = (module.kinds?.length ?? 0) + (module.mutations?.length ?? 0) + (module.invariants?.length ?? 0);
      const has = (kept.kinds?.length ?? 0) + (kept.mutations?.length ?? 0) + (kept.invariants?.length ?? 0);
      return had > 0 && has === 0 ? [] : [[name, kept]];
    });
    const names = new Set(trimmed.map(([name]) => name));
    const left = Object.fromEntries(trimmed.map(([name, module]) => [name, Array.isArray(module["requires"]) ? { ...module, requires: (module["requires"] as string[]).filter((one) => names.has(one)) } : module]));
    if (Object.keys(left).length > 0) out["modules"] = left;
    else delete out["modules"];
  }
  const computed = doc["computed"] as Record<string, unknown> | undefined;
  if (computed && goneKinds.size > 0) {
    const left = Object.fromEntries(Object.entries(computed).filter(([, one]) => !quotesAKind(typeof one === "string" ? one : (one as { expr?: unknown })?.expr, goneKinds)));
    if (Object.keys(left).length > 0) out["computed"] = left;
    else delete out["computed"];
  }
  const gonePlace = placesGone(doc, whole);
  const findable = doc["findable"] as { kinds?: Record<string, { fields?: Record<string, unknown> }>; hide?: { kinds?: unknown; places?: unknown } } | false | undefined;
  if (findable && typeof findable === "object") {
    const next: Record<string, unknown> = { ...findable };
    if (findable.kinds) {
      next["kinds"] = Object.fromEntries(
        Object.entries(findable.kinds)
          .filter(([kind]) => kinds.has(kind))
          .map(([kind, one]) => {
            if (!one || typeof one !== "object" || !one.fields) return [kind, one];
            const now = namesOfKind(doc.kinds?.[kind]);
            const gone = new Set([...namesOfKind(whole.kinds?.[kind])].filter((name) => !now.has(name)));
            const fields = Object.fromEntries(Object.entries(one.fields).filter(([, field]) => typeof field !== "string" || !gone.has(field)));
            const { fields: _fields, ...rest } = one;
            return [kind, Object.keys(fields).length > 0 ? { ...rest, fields } : rest];
          }),
      );
    }
    if (findable.hide && typeof findable.hide === "object") {
      const hide: Record<string, unknown> = { ...findable.hide };
      if (Array.isArray(findable.hide.kinds)) hide["kinds"] = (findable.hide.kinds as unknown[]).filter((kind) => typeof kind === "string" && kinds.has(kind));
      if (Array.isArray(findable.hide.places)) hide["places"] = (findable.hide.places as unknown[]).filter((place) => typeof place === "string" && !gonePlace(place));
      for (const key of ["kinds", "places"] as const) if (Array.isArray(hide[key]) && (hide[key] as unknown[]).length === 0) delete hide[key];
      if (Object.keys(hide).length > 0) next["hide"] = hide;
      else delete next["hide"];
    }
    out["findable"] = next;
  }
  const pages = doc["pages"] as Record<string, unknown> | undefined;
  if (pages && typeof pages === "object") {
    const next: Record<string, unknown> = { ...pages };
    for (const key of ["order", "hide", "primary"] as const) {
      if (!Array.isArray(pages[key])) continue;
      const left = (pages[key] as unknown[]).filter((place) => typeof place !== "string" || !gonePlace(place));
      if (left.length > 0) next[key] = left;
      else delete next[key];
    }
    if (typeof pages["first"] === "string" && gonePlace(pages["first"])) delete next["first"];
    out["pages"] = next;
  }
  const purpose = doc["purpose"] as { jobs?: Record<string, unknown>[] } | undefined;
  if (purpose && typeof purpose === "object" && Array.isArray(purpose.jobs)) {
    // A job is its roles': handed to a seat that holds one of them, said as the seat's, of a kind that is left, with its act where that is left.
    const held = new Set(judgedAs(seat).flatMap((one) => one.roles ?? []));
    const world = jobWorldOfDocument(doc as unknown as GraviewDocument);
    const jobs = purpose.jobs.flatMap((job): Record<string, unknown>[] => {
      if (!job || typeof job !== "object") return [];
      if (typeof job["kind"] === "string" && !kinds.has(job["kind"])) return [];
      const out: Record<string, unknown> = { ...job };
      if (Array.isArray(job["roles"]) && job["roles"].length > 0) {
        const theirs = (job["roles"] as unknown[]).filter((role): role is string => typeof role === "string" && held.has(role));
        if (theirs.length === 0) return [];
        const said = theirs.filter((role) => world.roles.has(role));
        if (said.length > 0) out["roles"] = said;
        else delete out["roles"];
      }
      if (typeof job["act"] === "string" && world.actOn(job["act"]) === undefined) delete out["act"];
      return [out];
    });
    const { jobs: _jobs, ...rest } = purpose;
    if (jobs.length > 0) out["purpose"] = { ...rest, jobs };
    else if (Object.keys(rest).length > 0) out["purpose"] = rest;
    else delete out["purpose"];
  }
  return out as unknown as GraviewDocument;
}

/** The names a kind's record is read by: its fields, a place field's point, its worked-out values and its relations. */
function namesOfKind(spec: { fields?: Record<string, unknown>; computed?: Record<string, unknown>; edges?: unknown } | undefined): Set<string> {
  const fields = Object.keys(spec?.fields ?? {});
  return new Set([...fields, ...fields.map((name) => `${name}Geo`), ...Object.keys(spec?.computed ?? {}), ...Object.keys((spec?.edges as object | undefined) ?? {})]);
}

/** A place's own name in an address: its title, lower-cased and hyphenated (`placeSlug`). */
const slugOf = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The words a place is named by — its id, its title, its slug, its address — of the kinds and views of a document. */
function placeWords(document: Doc): { readonly kinds: Map<string, Set<string>>; readonly views: Map<string, Set<string>> } {
  const say = (...words: unknown[]): Set<string> => {
    const out = new Set<string>();
    for (const word of words) if (typeof word === "string" && word !== "") for (const one of [word.toLowerCase(), slugOf(word)]) if (one !== "") out.add(one);
    return out;
  };
  const kinds = new Map<string, Set<string>>();
  for (const [kind, spec] of Object.entries(document.kinds ?? {})) {
    const words = spec as { plural?: unknown; noun?: unknown };
    kinds.set(kind, say(kind, words.plural, words.noun, `${kind}s`));
  }
  const views = new Map<string, Set<string>>();
  const items = ((document["views"] as { items?: Record<string, unknown>[] } | undefined)?.items ?? []) as Record<string, unknown>[];
  for (const item of items) {
    const key = String(item["id"] ?? item["title"] ?? item["of"] ?? "");
    if (key !== "") views.set(key, say(item["id"], item["title"]));
  }
  return { kinds, views };
}

/** Whether a place a document names is one only of what is gone from it: a kind's list or a view the whole declares and the seat's does not. */
function placesGone(document: Doc, whole: Doc): (place: string) => boolean {
  const now = placeWords(document);
  const was = placeWords(whole);
  const left = new Set<string>();
  for (const words of [...now.kinds.values(), ...now.views.values()]) for (const word of words) left.add(word);
  const gone = new Set<string>();
  for (const [kind, words] of was.kinds) if (!now.kinds.has(kind)) for (const word of words) gone.add(word);
  for (const [view, words] of was.views) if (!now.views.has(view)) for (const word of words) gone.add(word);
  return (place) => {
    const said = place.trim().replace(/^\/+/, "");
    const words = [said.toLowerCase(), slugOf(said)];
    return words.some((word) => gone.has(word)) && !words.some((word) => left.has(word));
  };
}

/**
 * The sights as they read of what is left: a field one hides or shows that
 * the declaration no longer has is not named, and a sight that showed only
 * such fields — another seat's — goes.
 */
function withSightsOfWhatIsLeft(document: GraviewDocument, nobodys: boolean): GraviewDocument {
  const doc = document as unknown as Doc & { policy?: { sees?: Record<string, unknown>[] } };
  const sees = doc.policy?.sees;
  if (!sees) return document;
  const kinds = Object.keys(doc.kinds ?? {});
  // The sight of nobody's a seat no sight reaches is handed names one kind that is left.
  if (nobodys) return { ...document, policy: { ...doc.policy, sees: [{ ...sees[0], kinds: kinds.slice(0, 1) }] } } as unknown as GraviewDocument;
  const has = (kinds: readonly string[], field: string) => kinds.some((kind) => doc.kinds?.[kind]?.fields?.[field] !== undefined || doc.kinds?.[kind]?.computed?.[field] !== undefined);
  const left = sees.flatMap((sight) => {
    const kinds = (sight["kinds"] as string[] | undefined) ?? [];
    const out = { ...sight };
    if (Array.isArray(sight["hide"])) {
      const hide = (sight["hide"] as string[]).filter((field) => has(kinds, field));
      if (hide.length > 0) out["hide"] = hide;
      else delete out["hide"];
    }
    if (Array.isArray(sight["fields"])) {
      const fields = (sight["fields"] as string[]).filter((field) => has(kinds, field));
      if (fields.length === 0) return [];
      out["fields"] = fields;
    }
    return [out];
  });
  return { ...document, policy: { ...doc.policy, sees: left } } as unknown as GraviewDocument;
}
