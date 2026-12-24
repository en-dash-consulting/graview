import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { declarationSeenBy, keepsTheDeclaration, NOTHING_KIND } from "../../src/declaration-seen.js";
import type { GraviewDocument } from "../../src/document/index.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/**
 * A SEAT READS THE DECLARATION AS IT MAY SEE IT: the kinds its sight shows
 * it, the fields some sight that shows it each kind shows, and nothing
 * that names only what is left out — by the judgment its records are served
 * by. Whoever keeps the app reads it whole, and what is handed compiles.
 */
const club = {
  format: "graview-document",
  formatVersion: 2,
  name: "Club",
  kinds: {
    team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } } },
    person: { noun: "person", plural: "people", people: true, label: "{name}", fields: { name: { type: "string", required: true } } },
    player: {
      noun: "player",
      plural: "players",
      label: "{name}",
      fields: { name: { type: "string", required: true }, phone: { type: "string" }, medical: { type: "text" } },
      edges: { team: { to: ["team"] }, ailments: { to: ["ailment"] } },
      computed: { ailmentCount: { expr: "count(out('ailments'))", label: "Ailments" } },
    },
    ailment: {
      noun: "ailment",
      plural: "ailments",
      label: "{note}",
      fields: { note: { type: "string", required: true }, stage: { type: "enum", options: ["open", "healed"] } },
    },
  },
  acts: {
    "add-team": { title: "Add a team", creates: "team" },
    "add-player": { title: "Add a player", creates: "player" },
    "log-ailment": { title: "Log an ailment", creates: "ailment" },
  },
  rules: {
    "few-ailments": { title: "A player has few ailments", over: "player", require: "count(out('ailments')) < 5" },
  },
  views: {
    items: [{ id: "ailment-board", draws: "columns", of: "ailment", title: "Ailment board", bindings: { ailment: { column: "stage" } } }],
  },
  roles: ["owner", "coach", "parent", "helper"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["coach"], mutations: ["add-player", "log-ailment"] },
      { roles: ["parent", "helper"], mutations: ["add-player"] },
    ],
    sees: [
      { roles: "*", kinds: ["team"] },
      { roles: ["owner", "coach"], kinds: ["player", "person", "ailment"] },
      { roles: ["parent"], kinds: ["player"], hide: ["phone", "medical"] },
      { roles: ["helper"], kinds: ["player"], hide: ["medical"] },
      { roles: ["parent", "helper"], kinds: ["person"] },
    ],
  },
} as unknown as GraviewDocument;

const owner: Principal = { kind: "human", id: "user:olu", roles: ["owner"] };
const coach: Principal = { kind: "human", id: "user:cam", roles: ["coach"] };
const parent: Principal = { kind: "human", id: "user:pat", roles: ["parent"] };
const parentAndHelper: Principal = { kind: "human", id: "user:hal", roles: ["parent", "helper"] };
const signedOut: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const onTheLink: Principal = { kind: "human", id: "user:lin", roles: ["parent"], linkVisitor: true };

function storeOf(document: GraviewDocument): Store<AnySchema> {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
}

const store = storeOf(club);
const seen = (seat: Principal) => declarationSeenBy(club, store, seat);
const text = (seat: Principal) => JSON.stringify(seen(seat));

describe("a seat reads the declaration as it may see it", () => {
  it("hands a member the kinds its sight reaches, with the relations, places, acts and rules of those alone", () => {
    const said = text(parent);
    for (const name of ["ailment", "Ailment", "note", "stage", "ailments", "ailmentCount", "log-ailment", "few-ailments", "Ailment board"]) expect(said).not.toContain(name);
    expect(Object.keys((seen(parent) as unknown as { kinds: object }).kinds).sort()).toEqual(["person", "player", "team"]);
  });

  it("hands a member the fields some sight that shows it the kind shows", () => {
    const fieldsOf = (seat: Principal) => Object.keys((seen(seat) as unknown as { kinds: Record<string, { fields: object }> }).kinds["player"]!.fields).sort();
    expect(fieldsOf(parent)).toEqual(["name"]);
    expect(fieldsOf(parentAndHelper)).toEqual(["name", "phone"]);
    expect(fieldsOf(coach)).toEqual(["medical", "name", "phone"]);
  });

  it("hands the seat signed-out visitors share, and a person on the link, the declaration their sight reaches", () => {
    expect(Object.keys((seen(signedOut) as unknown as { kinds: object }).kinds)).toEqual(["team"]);
    expect(text(signedOut)).not.toContain("player");
    expect(text(signedOut)).not.toContain("medical");
    const linked = text(onTheLink);
    for (const name of ["ailment", "medical", "phone"]) expect(linked).not.toContain(name);
    expect(keepsTheDeclaration(store, { ...owner, linkVisitor: true })).toBe(false);
  });

  it("hands whoever keeps the app the declaration whole", () => {
    expect(keepsTheDeclaration(store, owner)).toBe(true);
    expect(seen(owner)).toBe(club);
    expect(keepsTheDeclaration(store, coach)).toBe(false);
  });

  it("hands a seat a declaration that compiles and checks clean", () => {
    for (const seat of [coach, parent, parentAndHelper, signedOut, onTheLink]) {
      const compiled = compileDocument(seen(seat));
      expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings)).toBe(true);
      if (!compiled.ok) continue;
      const errors = checkApp(compiled.app as never).findings.filter((finding) => finding.severity === "error");
      expect(errors).toEqual([]);
    }
  });

  it("hands every seat the declaration whole where nothing is kept from anybody", () => {
    const open = { ...club, policy: { grants: [{ roles: "*", mutations: "*" }] } } as unknown as GraviewDocument;
    expect(declarationSeenBy(open, storeOf(open), signedOut)).toEqual(open);
  });
});

describe("a seat that sees no kind of the app", () => {
  it("is handed its name and none of its kinds, and that compiles", () => {
    const closed = { ...club, policy: { ...(club as unknown as { policy: { grants: unknown[] } }).policy, sees: (club as unknown as { policy: { sees: { roles: unknown }[] } }).policy.sees.filter((sight) => sight.roles !== "*") } } as unknown as GraviewDocument;
    const handed = declarationSeenBy(closed, storeOf(closed), signedOut);
    expect(Object.keys((handed as unknown as { kinds: object }).kinds)).toEqual([NOTHING_KIND]);
    for (const name of ["team", "person", "ailment", "policy"]) expect(JSON.stringify(handed)).not.toContain(name);
    expect(JSON.stringify(handed)).not.toContain("player");
    const compiled = compileDocument(handed);
    expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings)).toBe(true);
  });
});

describe("a declaration with rooms, modules, values over the app and views for some roles", () => {
  const base = club as unknown as Record<string, unknown> & { kinds: Record<string, { fields: Record<string, unknown> }>; policy: { sees: unknown[]; grants: unknown[] }; views: { items: unknown[] } };
  const fuller = {
    ...base,
    kinds: { ...base.kinds, player: { ...base.kinds["player"], fields: { ...base.kinds["player"]!.fields, cleared: { type: "boolean" } } } },
    rooms: { "ailment-talk": { title: "Ailment talk", about: "ailment" }, lounge: { title: "Lounge" }, staff: { title: "Staff room", read: ["coach"] } },
    modules: { health: { kinds: ["ailment"], mutations: ["log-ailment"] }, squad: { kinds: ["player", "team"] } },
    computed: { ailmentsAll: { expr: "count(all('ailment'))", label: "Ailments" }, teamsAll: { expr: "count(all('team'))", label: "Teams" } },
    views: { items: [...base.views.items, { id: "coach-desk", draws: "columns", of: "player", title: "Coach desk", roles: ["coach"], bindings: { player: { column: "name" } } }] },
    policy: { ...base.policy, sees: [...(base.policy.sees as { roles: unknown; hide?: string[] }[]).map((sight) => (sight.hide ? { ...sight, hide: [...sight.hide, "cleared"] } : sight)), { roles: ["helper"], kinds: ["player"], where: { field: "cleared", is: [true] } }] },
  } as unknown as GraviewDocument;
  const fullStore = storeOf(fuller);

  it("hands each seat a declaration that compiles", () => {
    for (const seat of [coach, parent, parentAndHelper, signedOut, onTheLink]) {
      const compiled = compileDocument(declarationSeenBy(fuller, fullStore, seat));
      expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings)).toBe(true);
    }
  });

  it("hands a parent the kinds it sees, its rooms, and no other role's sights or views", () => {
    const handed = declarationSeenBy(fuller, fullStore, parent) as unknown as Record<string, unknown> & { kinds: object; rooms: object };
    expect(Object.keys(handed.kinds).sort()).toEqual(["person", "player", "team"]);
    expect(Object.keys(handed.rooms)).toEqual(["lounge"]);
    const said = JSON.stringify(handed);
    for (const name of ["ailment", "Ailment", "cleared", "medical", "phone", "Coach desk", "Staff room", "health"]) expect(said).not.toContain(name);
    expect(said).toContain("teamsAll");
  });
});

describe("a declaration that names its kinds, places and fields in every section", () => {
  const base = club as unknown as Record<string, unknown>;
  const named = {
    ...base,
    findable: {
      description: "The club",
      hide: { kinds: ["ailment"], places: ["ailments", "Ailment board"] },
      kinds: { player: { is: "person", fields: { name: "name", telephone: "phone", description: "medical", worksFor: "team" } }, ailment: { is: "article" } },
    },
    pages: { order: ["teams", "players", "ailments", "ailment-board"], hide: ["ailments"], primary: ["ailments", "teams"], first: "ailments" },
    purpose: {
      for: "A club",
      jobs: [
        { name: "coach-roster", ask: "Who is on the roster?", kind: "player", roles: ["coach"] },
        { name: "find-team", ask: "Which team is this?", kind: "team" },
        { name: "shared-roster", ask: "Who plays?", kind: "player", roles: ["parent", "coach"] },
        { name: "tidy-teams", ask: "Which teams are done?", kind: "team", act: "archive-team" },
      ],
    },
  } as unknown as GraviewDocument;
  const namedStore = storeOf(named);
  const handed = (seat: Principal) => declarationSeenBy(named, namedStore, seat);

  it("compiles whole", () => {
    const compiled = compileDocument(named);
    expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings)).toBe(true);
  });

  it("is handed to a narrow seat with none of what the store keeps from it, in any section", () => {
    const said = JSON.stringify(handed(parent));
    for (const name of ["ailment", "Ailment", "medical", "phone", "coach-roster"]) expect(said).not.toContain(name);
    expect(said).toContain("find-team");
    expect(said).toContain("teams");
  });

  it("is handed to each seat as a declaration that compiles", () => {
    for (const seat of [coach, parent, parentAndHelper, signedOut, onTheLink]) {
      const compiled = compileDocument(handed(seat));
      expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings)).toBe(true);
    }
  });

  it("is handed to a narrow seat with what it may see in every section kept", () => {
    const doc = handed(parent) as unknown as { findable: { kinds: Record<string, { fields: Record<string, string> }> }; purpose: { jobs: { name: string; roles?: string[]; act?: string }[] } };
    expect(doc.findable.kinds["player"]!.fields).toEqual({ name: "name", worksFor: "team" });
    expect(doc.purpose.jobs.map((job) => job.name)).toEqual(["find-team", "shared-roster", "tidy-teams"]);
    expect(doc.purpose.jobs[1]!.roles).toEqual(["parent"]);
  });

  it("is handed as a declaration that compiles where the app names its roles only in its policy", () => {
    const { roles: _roles, ...unlisted } = named as unknown as Record<string, unknown>;
    const document = unlisted as unknown as GraviewDocument;
    const store = storeOf(document);
    for (const seat of [coach, parent, parentAndHelper, signedOut]) {
      const seen = declarationSeenBy(document, store, seat);
      const compiled = compileDocument(seen);
      expect(compiled.ok, JSON.stringify(compiled.ok ? [] : compiled.findings)).toBe(true);
    }
    expect(JSON.stringify(declarationSeenBy(document, store, parent))).not.toContain("coach");
  });

  it("keeps for a seat that sees them the kinds, places and fields it names", () => {
    const said = JSON.stringify(handed(coach));
    for (const name of ["ailments", "medical", "coach-roster", "Ailment board"]) expect(said).toContain(name);
  });
});
