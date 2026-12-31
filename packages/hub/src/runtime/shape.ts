// What only a server serves a seat through (`@graview/core/serving`): every store this opens or serves can serve every seat.
import "@graview/core/serving";
import "@graview/core/field-sight";
import { chainOf, FRAMEWORK_VERSION, humanizeField, isBounded, isFrameworkKind, seatsOf, isRoomAct, linkedRelations, roomsOfSchema, roomsOpenToPrincipal, seesByRole, sightReaches, Store, withTalk, type AnySchema, type GraviewApp, type Principal, type TalkSwitch, NO_SEAT } from "@graview/core";
import { searchableFields } from "@graview/core/search";
import { placesOf } from "@graview/core/seat";
import { describeArg } from "@graview/core/words";
import { shortHash } from "./hash.js";

/*
 * AN APP'S SHAPE: the words of its declaration and nothing of its records.
 *
 * It is what a host keeps of an app between calls (one per app, never one
 * per seat), what describe_universe says of an app nobody has opened, and
 * what route and find_everywhere match and prune by. It is a superset of the
 * summary Graview Cloud kept for route (`RouteSummary`), so the kept index
 * is one index.
 *
 * Seat-free as kept, it names every kind, field and act, including those a
 * policy keeps from a role. So it carries a small table of what each role of
 * the policy sees (`sights`), worked out from the declaration alone, and is
 * never said to a seat before `shapeSeenBy` has trimmed it to that seat.
 */

/** Bumped when a shape's form changes, or what it says: a shape kept in an older form is rebuilt like a stale one. Cloud's `RouteSummary` was 1; 3 names room acts only to a role a room admits; 4 names the acts of the rooms a host adds. */
export const SHAPE = 4;

export interface KindSummary {
  readonly kind: string;
  readonly noun: string;
  readonly plural: string;
  /** Its fields that hold a day or a moment, in declaration order. */
  readonly dates: readonly string[];
}

export interface ActSummary {
  readonly name: string;
  readonly title: string;
  /** The kinds its subject may be. */
  readonly on: readonly string[];
  /** The argument its subject binds to, when it has one. */
  readonly arg?: string;
  readonly creates: readonly string[];
}

/** What Graview Cloud's route kept of an app; every `AppShape` is one. */
export interface RouteSummary {
  readonly shape: number;
  readonly name: string;
  /** Its description, who it is for, and the questions its people ask, joined. */
  readonly about: string;
  /** The app's own time zone, what its today turns at. */
  readonly zone: string | null;
  readonly kinds: readonly KindSummary[];
  readonly acts: readonly ActSummary[];
}

export interface KindShape extends KindSummary {
  readonly fields: readonly { readonly key: string; readonly reading: string; readonly type: string; readonly choices?: readonly string[]; readonly searchable: boolean }[];
  readonly relations: readonly { readonly name: string; readonly to: readonly string[]; readonly many: boolean }[];
  /** The framework's own kinds (a room's messages): ignored for overlap and for matching a kind's name. */
  readonly supplied: boolean;
  /** Kept by the app's host, not its store (Graview HQ feature:f-host-backed-kinds): read as each seat, and never merged, edited in bulk or moved by a plan. */
  readonly host?: true;
}

/** What one role sees of the declaration: the kinds, the fields kept from it in each, and the acts it may run. */
export interface RoleSight {
  readonly kinds: readonly string[];
  readonly hidden: Readonly<Record<string, readonly string[]>>;
  readonly acts: readonly string[];
}

/** The policy's sights, said per role, so a shape is trimmed to a seat without the app at hand. */
export interface ShapeSights {
  readonly roles: Readonly<Record<string, RoleSight>>;
  /** A seat that holds none of the policy's roles. */
  readonly none: RoleSight;
}

export interface AppShape extends RouteSummary {
  readonly shape: typeof SHAPE;
  /**
   * The address the declaration claims, if any. Said, never routed by: the
   * host's `ReachedApp.address` is the app's address in every answer.
   */
  readonly declaredAddress: string | null;
  /** Which declaration it was built from: the host's version or hash. */
  readonly declared: string;
  /** The framework version that built it. */
  readonly framework: string;
  readonly description: string;
  readonly kinds: readonly KindShape[];
  readonly acts: readonly ActSummary[];
  /** Relations whose targets are other apps: the edges between apps, and what a far step reaches. */
  readonly reachesOut: readonly { readonly kind: string; readonly field: string; readonly address: string; readonly kinds: readonly string[] }[];
  readonly places: readonly { readonly as: string; readonly title: string; readonly kind?: string; readonly roles?: readonly string[] }[];
  /** Declares rooms: what is said in them is found as records. */
  readonly rooms: boolean;
  readonly workflows: readonly string[];
  /** Per role, what the policy shows; absent when the app declares no policy. Never said to a seat. */
  readonly sights?: ShapeSights;
}

/** The most acts a shape keeps (a large app derives many; the rest are found when the app is opened). */
const MOST_ACTS = 120;

const SYSTEM: Principal = { kind: "system", id: "route" };

/**
 * What a table keyed by a kind or a role holds under that name, and only
 * under it: a kind named `constructor` is a name like any other, never what
 * every object answers to.
 */
export function own<T>(table: Readonly<Record<string, T>> | undefined, name: string): T | undefined {
  return table !== undefined && Object.hasOwn(table, name) ? table[name] : undefined;
}

/**
 * A table kept by name, handed out as plain data: each key its own, and its
 * prototype Object's, so what a host is handed crosses a Workers RPC call
 * (Graview HQ feature:f-public-values-cross-workerd-rpc). It is read with `own`.
 */
export function plainTable<T>(table: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(Object.entries(table));
}

/** The app's store with no records: what its declaration alone says about a seat. */
const empty = new WeakMap<object, Store<AnySchema>>();
export function declarationStore(app: GraviewApp): Store<AnySchema> {
  let store = empty.get(app);
  if (!store) {
    store = new Store<AnySchema>({
      schema: app.schema,
      mutations: (app.mutations ?? []) as never,
      ...(app.policy ? { policy: app.policy } : {}),
      ...(app.publishing ? { publishing: app.publishing } : {}),
    });
    empty.set(app, store);
  }
  return store;
}

/** Every act the app has, the derived ones with the declared, as its store lists them to the system seat. */
export function actsOf(app: GraviewApp): ActSummary[] {
  const all = [...app.schema.kinds] as string[];
  return declarationStore(app)
    .permittedMutations(SYSTEM)
    .map((m) => {
      const subject = m.subject as { kinds: readonly string[] | "*"; arg: string } | undefined;
      return {
        name: m.name,
        title: m.title ?? m.name,
        on: subject ? (subject.kinds === "*" ? all : [...subject.kinds]) : [],
        ...(subject ? { arg: subject.arg } : {}),
        creates: [...((m.creates ?? []) as readonly string[])],
      };
    });
}

type Doc = {
  readonly name?: string;
  readonly address?: string;
  readonly description?: string;
  readonly purpose?: { readonly for?: string; readonly jobs?: readonly { readonly ask?: string }[] };
};

/** A kind's own facts from its definition: its noun and plural as Cloud's summary read them, its date fields, its fields and its relations. */
function kindShape(app: GraviewApp, kind: string): KindShape {
  const definition = app.schema.tryDefinition(kind) as
    | { readonly noun?: string; readonly plural?: string; readonly host?: string; readonly fields: { readonly shape?: Record<string, unknown> }; readonly edges?: Readonly<Record<string, { readonly to: readonly string[] | "*"; readonly cardinality?: string }>>; readonly display?: { readonly labels?: Readonly<Record<string, string>> } }
    | undefined;
  const noun = definition?.noun ?? kind;
  const plural = definition?.plural ?? `${noun}s`;
  const searchable = new Set(searchableFields(app.schema as AnySchema, kind).map((field) => field.key));
  const linked = linkedRelations(definition as never);
  const fields: KindShape["fields"][number][] = [];
  const dates: string[] = [];
  for (const [key, field] of Object.entries(definition?.fields.shape ?? {})) {
    if (key === "id" || key === "kind" || linked.has(key)) continue;
    const arg = describeArg(field);
    if (arg.type === "date") dates.push(key);
    fields.push({
      key,
      reading: own(definition?.display?.labels, key) ?? humanizeField(key),
      type: arg.type,
      ...(arg.type === "choice" ? { choices: [...arg.options] } : {}),
      searchable: searchable.has(key),
    });
  }
  const all = [...app.schema.kinds] as string[];
  const relations = Object.entries(definition?.edges ?? {})
    .filter(([, edge]) => edge.to === "*" || !edge.to.some((target) => target.startsWith("@")))
    .map(([name, edge]) => ({ name, to: edge.to === "*" ? all : [...edge.to], many: edge.cardinality !== "one" }));
  return { kind, noun, plural, dates, fields, relations, supplied: isFrameworkKind(definition), ...(definition?.host !== undefined ? { host: true as const } : {}) };
}

/** What a role (or none) sees of the declaration, judged as the store judges a seat with no records yet. */
function roleSight(app: GraviewApp, principal: Principal): RoleSight {
  const store = declarationStore(app);
  const kept = store.kindsKeptFrom(principal);
  const kinds = ([...app.schema.kinds] as string[]).filter((kind) => !kept.has(kind));
  const sights = app.policy?.sees ?? [];
  const hidden: Record<string, string[]> = Object.create(null) as Record<string, string[]>;
  if (sights.length > 0) {
    const roles = principal.roles ?? [];
    for (const kind of kinds) {
      const mine = sights.filter((sight) => sight.kinds.includes(kind) && (sight.roles === "*" || roles.some((role) => sight.roles.includes(role))) && sightReaches(app.policy, sight, principal, kind));
      const shape = (app.schema.tryDefinition(kind)?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
      const keys = [...Object.keys(shape), ...linkedRelations(app.schema.tryDefinition(kind) as never).keys()];
      // Sights add up: a field is the seat's to read when one sight of its roles shows it, on some record.
      const shows = (field: string) => mine.length === 0 || mine.some((sight) => (sight.fields === undefined || sight.fields.includes(field)) && !(sight.hide ?? []).includes(field));
      const kept = [...new Set(keys)].filter((field) => field !== "id" && field !== "kind" && !shows(field));
      if (kept.length > 0) hidden[kind] = kept;
    }
  }
  // A room act only to a role some room admits (`roomsOpenToPrincipal`): a grant alone would name `post-message` to a seat every room refuses.
  const roomed = roomsOpenToPrincipal(store.schema, principal).length > 0;
  // Kept by name, handed out as plain data: a host keeps a shape and hands it across a Workers RPC call.
  return { kinds, hidden: plainTable(hidden), acts: store.permittedMutations(principal).flatMap((m) => (roomed || !isRoomAct(m) ? [m.name] : [])) };
}

function sightsOf(app: GraviewApp): ShapeSights | undefined {
  const policy = app.policy;
  if (!policy) return undefined;
  const named = new Set<string>(policy.roles ?? []);
  for (const grant of policy.grants ?? []) if (grant.roles !== "*") for (const role of grant.roles) named.add(role);
  for (const sight of policy.sees ?? []) if (sight.roles !== "*") for (const role of sight.roles) named.add(role);
  // No prototype: a role is only ever one the policy names.
  const roles: Record<string, RoleSight> = Object.create(null) as Record<string, RoleSight>;
  for (const role of [...named].sort()) roles[role] = roleSight(app, { kind: "human", id: "~shape", roles: [role] });
  return { roles: plainTable(roles), none: roleSight(app, { kind: "human", id: "~shape", roles: [] }) };
}

/**
 * AN APP'S SHAPE, from its compiled declaration (and its document's text,
 * when it was written as one: its description). Nothing of its records is
 * read, so a host may keep it once per app and hand it to every seat after
 * `shapeSeenBy`.
 */
export function shapeOf(app: GraviewApp, options: { readonly document?: string; readonly declared?: string; readonly talk?: TalkSwitch | undefined } = {}): AppShape {
  let doc: Doc = {};
  if (options.document) {
    try {
      doc = JSON.parse(options.document) as Doc;
    } catch {
      doc = {};
    }
  }
  const purpose = app.purpose ?? doc.purpose;
  const description = doc.description ?? "";
  const about = [description, purpose?.for ?? "", ...(purpose?.jobs ?? []).map((job) => job.ask ?? "")].filter(Boolean).join(" ").slice(0, 2_000);
  const kinds = ([...app.schema.kinds] as string[]).map((kind) => kindShape(app, kind));
  const reachesOut = kinds.flatMap((kind) => [...linkedRelations(app.schema.tryDefinition(kind.kind) as never)].map(([field, relation]) => ({ kind: kind.kind, field, address: relation.address, kinds: [...relation.kinds] })));
  let places: AppShape["places"] = [];
  try {
    // With the roles it is drawn for, so a seat outside them is told nothing of it (Graview HQ feature:f-places-and-views-by-role).
    places = placesOf(app).map((place) => ({ as: place.slug, title: place.title, ...(place.kind ? { kind: place.kind } : {}), ...(place.roles ? { roles: place.roles } : {}) }));
  } catch {
    places = [];
  }
  const declaredAddress = (app as { readonly address?: unknown }).address ?? doc.address;
  // The app as its store holds it, with the rooms its host adds (`talk`) where it says so: its acts, whether it keeps rooms, and what each role may run (a room act named only to a role a room admits).
  const talked = options.talk ? withTalk(app, options.talk) : app;
  const sights = sightsOf(talked);
  const body = {
    shape: SHAPE,
    name: app.name || doc.name || "",
    about,
    zone: typeof app.brand?.timeZone === "string" ? app.brand.timeZone : null,
    kinds,
    acts: actsOf(talked).slice(0, MOST_ACTS),
    declaredAddress: typeof declaredAddress === "string" ? declaredAddress : null,
    framework: FRAMEWORK_VERSION,
    description,
    reachesOut,
    places,
    rooms: Object.keys(roomsOfSchema(talked.schema as AnySchema) ?? app.rooms ?? {}).length > 0,
    workflows: Object.keys(app.workflows ?? {}),
    ...(sights ? { sights } : {}),
  } as const;
  return { ...body, declared: options.declared ?? shortHash(options.document ?? JSON.stringify(body)) };
}

/** A kept shape read back, or null when it is unreadable or in an older form (rebuild it). */
export function shapeRead(text: string): AppShape | null {
  try {
    const s = JSON.parse(text) as AppShape;
    return s && s.shape === SHAPE && Array.isArray(s.kinds) && Array.isArray(s.acts) ? s : null;
  } catch {
    return null;
  }
}

/** What a principal sees of a declaration, from the shape's own table: the roles it holds add up, and an agent sees what both it and its person may. */
function sightFor(sights: ShapeSights, principal: Principal): RoleSight {
  // A seat bounded by another's sight (Graview HQ feature:f-seat-bounded-by-another-seat): the kinds both see, the fields either keeps, and no act.
  if (isBounded(principal)) {
    // A bound that cannot be read whole (`NO_SEAT`) is shown nothing.
    const each = seatsOf(principal).map((seat) => (seat === NO_SEAT ? { kinds: [], hidden: {}, acts: [] } : seat.kind === "system" && !seat.onBehalfOf ? undefined : sightFor(sights, seat))).filter((one): one is RoleSight => one !== undefined);
    const kinds = each.reduce<string[]>((all, one) => all.filter((kind) => one.kinds.includes(kind)), [...(each[0]?.kinds ?? [])]);
    return { kinds, hidden: Object.fromEntries(kinds.map((kind) => [kind, [...new Set(each.flatMap((one) => own(one.hidden, kind) ?? []))]])), acts: [] };
  }
  // A role the table does not know (a host's own, or none the declaration names) grants nothing beyond what every seat is granted.
  const held = (principal.roles ?? []).map((role) => own(sights.roles, role) ?? sights.none);
  const mine: RoleSight =
    held.length === 0
      ? sights.none
      : {
          kinds: [...new Set(held.flatMap((one) => one.kinds))],
          // A field is kept from a seat only when every role of it that sees the kind is kept from it.
          hidden: Object.fromEntries(
            [...new Set(held.flatMap((one) => one.kinds))].flatMap((kind) => {
              const seeing = held.filter((one) => one.kinds.includes(kind));
              const kept = (seeing[0] ? (own(seeing[0].hidden, kind) ?? []) : []).filter((field) => seeing.every((one) => (own(one.hidden, kind) ?? []).includes(field)));
              return kept.length > 0 ? [[kind, kept]] : [];
            }),
          ),
          acts: [...new Set(held.flatMap((one) => one.acts))],
        };
  if (!principal.onBehalfOf) return mine;
  // Each seat down the chain of agents in turn: what every one of them may. A chain deeper than `MOST_AGENTS` is shown nothing.
  const chain = chainOf(principal);
  if (!chain) return { kinds: [], hidden: {}, acts: [] };
  return chain.slice(1).reduce((sight, seat) => {
    const { onBehalfOf: _for, ...alone } = seat;
    const theirs = sightFor(sights, alone);
    const kinds = sight.kinds.filter((kind) => theirs.kinds.includes(kind));
    return {
      kinds,
      hidden: Object.fromEntries(kinds.map((kind) => [kind, [...new Set([...(own(sight.hidden, kind) ?? []), ...(own(theirs.hidden, kind) ?? [])])]])),
      acts: sight.acts.filter((act) => theirs.acts.includes(act)),
    };
  }, mine);
}

/**
 * A KEPT SHAPE AS ONE SEAT MAY READ IT: only the kinds its policy shows it,
 * without the fields its sights keep from it, with only the acts it may run.
 * Every answer that says a shape (describe, find's pruning, route's matching
 * and its sentences) says this, never the shape as kept. The policy's table
 * itself is never said.
 */
export function shapeSeenBy(shape: AppShape, principal: Principal): Omit<AppShape, "sights"> {
  const { sights, ...held } = shape;
  // Only the places this seat is drawn: one said for roles it holds none of is no place of the app's to it.
  const rest = held.places.some((place) => place.roles !== undefined) ? { ...held, places: held.places.filter((place) => seesByRole(place.roles, principal)) } : held;
  if (!sights || (principal.kind === "system" && !principal.onBehalfOf && !isBounded(principal))) return rest;
  const seen = sightFor(sights, principal);
  const kinds = new Set(seen.kinds);
  const acts = new Set(seen.acts);
  const hides = (kind: string, field: string) => (own(seen.hidden, kind) ?? []).includes(field);
  return {
    ...rest,
    kinds: rest.kinds
      .filter((kind) => kinds.has(kind.kind))
      .map((kind) => ({
        ...kind,
        dates: kind.dates.filter((field) => !hides(kind.kind, field)),
        fields: kind.fields.filter((field) => !hides(kind.kind, field.key)),
        relations: kind.relations.filter((relation) => !hides(kind.kind, relation.name) && relation.to.some((to) => kinds.has(to))).map((relation) => ({ ...relation, to: relation.to.filter((to) => kinds.has(to)) })),
      })),
    acts: rest.acts.filter((act) => acts.has(act.name)).map((act) => ({ ...act, on: act.on.filter((kind) => kinds.has(kind)), creates: act.creates.filter((kind) => kinds.has(kind)) })),
    reachesOut: rest.reachesOut.filter((out) => kinds.has(out.kind) && !hides(out.kind, out.field)),
    places: rest.places.filter((place) => place.kind === undefined || kinds.has(place.kind)),
  };
}

/** The shape as route's matching reads it: the app's own kinds, never the framework's. */
export function routable(shape: Omit<AppShape, "sights">): RouteSummary {
  return { ...shape, kinds: shape.kinds.filter((kind) => !kind.supplied) };
}
