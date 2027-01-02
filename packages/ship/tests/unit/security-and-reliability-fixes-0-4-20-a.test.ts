import { bindSchema, createSchema, defineApp, defineNode, nodeRef, PERSON_SEAT, personaKind, Store, type AnySchema, type GraviewApp, type Policy, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { z } from "zod";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { createStoreHandler, exportBundle, LIVE_PATH, type AppBundle, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes (0.4.20).
 */

const DOCUMENT = {
  format: "graview-document",
  formatVersion: 2,
  name: "Rocks",
  roles: ["owner", "family"],
  kinds: {
    explorer: { noun: "explorer", plural: "explorers", people: true, fields: { name: { type: "string", required: true } } },
    rock: { noun: "rock", plural: "rocks", fields: { title: { type: "string", required: true } }, edges: { foundBy: { to: ["explorer"], description: "who found it", inverse: "what they found" } } },
  },
  acts: { "find-rock": { title: "I found it", on: "rock", effects: [{ connect: "foundBy", from: "$subject", to: "$me" }] } },
  policy: { grants: [{ roles: ["owner", "family"], mutations: "*" }], sees: [{ roles: ["owner", "family"], kinds: ["rock", "explorer"] }] },
};
const compiled = compileDocument(DOCUMENT);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app as GraviewApp<AnySchema>;
const ACCOUNT = "acct-4d8w";
const SEAT = `${ACCOUNT}~prf_mia`;
const mia: Principal = { kind: "human", id: ACCOUNT, name: "Household", roles: ["family"], profile: { id: "prf_mia", name: "Mia" } };
const olive: Principal = { kind: "human", id: "acct-olive", name: "Olive", roles: ["owner"] };
const sam: Principal = { kind: "human", id: "acct-sam", name: "Sam", roles: ["family"] };
const host: Principal = { kind: "system" };

const opened = (from: { snapshot?: unknown; log?: unknown } = { snapshot: { nodes: [{ id: "rock:quartz", kind: "rock", title: "Quartz" }, { id: "rock:opal", kind: "rock", title: "Opal" }], edges: [] } }) =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations, policy: app.policy, ...from } as never);

function found() {
  const store = opened();
  store.apply({ name: "find-rock", args: { id: "rock:quartz" } }, { author: mia });
  return store;
}

/** A bundle restored as a host restores one: its records and log, and each seat's person marked again as `seatPeople` says. */
function restored(bundle: AppBundle): Store<AnySchema> {
  const people = Object.entries(bundle.seatPeople ?? {});
  const snapshot = { ...bundle.snapshot, nodes: bundle.snapshot.nodes.map((node) => ({ ...node, ...Object.fromEntries(people.filter(([, person]) => person === node.id).map(([seat]) => [PERSON_SEAT, seat])) })) };
  return opened({ snapshot, log: bundle.log });
}

const explorers = (store: Store<AnySchema>) => (store.graph.nodesOfKind("explorer" as never) as readonly { readonly id: string }[]).map((node) => node.id);

describe("security and reliability fixes", () => {
  for (const [name, seat] of [
    ["the owner", olive],
    ["the host's own seat", host],
  ] as const) {
    it(`keep who did what as written in ${name}'s download, so a restore finds each person again`, async () => {
      const store = found();
      const person = store.graph.personBoundTo(SEAT)!;
      expect(person).toMatch(/^explorer:/);
      const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf: () => seat } as never);
      const bundles = [exportBundle(app, store.seenBy(seat)), (await (await handler.handle(new Request("https://room.example/graview/export"))).json()) as AppBundle];
      await handler.close();
      for (const bundle of bundles) {
        expect(bundle.seatPeople).toEqual({ [SEAT]: person });
        expect(bundle.log.map((op) => op.author)).toEqual(store.log.all().map((op) => op.author));
        expect(bundle.snapshot.nodes.find((node) => node.id === "rock:quartz")).toMatchObject({ updatedBy: SEAT });
        const again = restored(bundle);
        expect(again.graph.personBoundTo(SEAT)).toBe(person);
        again.apply({ name: "find-rock", args: { id: "rock:opal" } }, { author: mia });
        expect(explorers(again)).toEqual([person]);
        expect(again.graph.outEdges("rock:opal").map((edge) => edge.to)).toEqual([person]);
      }
    });
  }

  it("keep a visitor's key, and whom the owner's sight keeps, out of the owner's download", () => {
    const store = found();
    store.applyPrimitives([{ op: "patch-node", id: "rock:opal", before: { title: "Opal" }, after: { title: "Opal, found" } }] as never, { author: { kind: "visitor", id: "visitor-form-1", roles: ["form"], visitorKey: "cookie-secret-abc" } as Principal });
    expect(JSON.stringify(store.log.all())).toContain("cookie-secret-abc");
    expect(JSON.stringify(exportBundle(app, store.seenBy(olive)))).not.toContain("cookie-secret-abc");
    const hidden = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations, policy: { ...app.policy, sees: [{ roles: ["owner", "family"], kinds: ["rock"] }, { roles: ["family"], kinds: ["explorer"] }] }, snapshot: store.snapshot(), log: store.log.all() } as never);
    const text = JSON.stringify(exportBundle(app, hidden.seenBy(olive)));
    expect(text).not.toContain(ACCOUNT);
  });

  it("keep a member's agent that says it is the owner to what the member is told", () => {
    const store = found();
    const agent: Principal = { kind: "agent", id: "agent:sams", roles: ["owner", "family"], onBehalfOf: sam };
    expect(JSON.stringify(exportBundle(app, store.seenBy(agent)).log)).not.toContain(ACCOUNT);
  });

  it("tell a member's download who did what as the people they are, and no account", () => {
    const store = found();
    const bundle = exportBundle(app, store.seenBy(sam));
    expect(JSON.stringify(bundle.log)).not.toContain(ACCOUNT);
    expect(JSON.stringify(bundle.snapshot)).not.toContain(ACCOUNT);
  });
});

describe("security and reliability fixes, on the wire", () => {
  const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
  const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
  const schema = createSchema([person, task, personaKind({ people: "person" as never })] as never) as ReturnType<typeof createSchema>;
  const edit = bindSchema(schema).defineMutation("edit", {
    title: "Edit a task",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), label: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { label: args.label } as never);
    },
  });
  const policy: Policy = { roles: ["owner", "member"], grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["member"], mutations: ["edit", "graview:act-as", "graview:stop-acting-as"] }] };
  const AGENT = "agent:pats-helper";
  const NAME = "Quillwright";
  const pat: Principal = { kind: "human", id: "acct-pat-7731", name: "Pat Member", roles: ["member"] };
  const SEATS: Record<string, Principal> = {
    pat,
    link: { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true },
    shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
    linkPast: { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true, seesPast: true },
  };
  const settle = async () => {
    for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
  };
  const at = (path: string, who: string) => new Request(`https://room.example${path}`, { headers: { authorization: who } });

  async function hosted() {
    const app = defineApp({ name: "helpers", schema, mutations: [edit] as never, policy, version: 1 } as never);
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations as never,
      policy: app.policy,
      snapshot: { nodes: [{ id: "person:pat", kind: "person", label: "Patricia" }, { id: "persona:helper", kind: "persona", name: "The Persona" }], edges: [{ id: "own-helper", kind: "owner", from: "persona:helper", to: "person:pat" }] } as never,
      authorsApartKey: "app-secret",
    } as never);
    bindPerson(store, pat, "person:pat", { author: hostSeat() });
    const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
    const heard: Record<string, LiveServerMessage[]> = {};
    for (const who of Object.keys(SEATS)) {
      const mine: LiveServerMessage[] = (heard[who] = []);
      const connection = await handler.connect(at(LIVE_PATH, who), { send: (text: string) => mine.push(JSON.parse(text) as LiveServerMessage) });
      if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
      connection.receive(JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }));
    }
    await settle();
    store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: { kind: "agent", id: AGENT, name: NAME, roles: ["member"], onBehalfOf: pat } });
    await settle();
    const read = async (path: string, who: string) => (await handler.handle(at(path, who))).text();
    return { handler, heard, read };
  }

  const personaOf = (state: string) => (JSON.parse(state) as { snapshot: { nodes: Record<string, unknown>[] } }).snapshot.nodes.find((node) => node["id"] === "persona:helper")!;

  for (const who of ["link", "shared", "linkPast"]) {
    it(`serve ${who} a persona's holder, its name and whom it acts for as somebody`, async () => {
      const { handler, heard, read } = await hosted();
      const state = await read("/graview/state", who);
      expect(personaOf(state)).toMatchObject({ name: "The Persona", heldByName: "Someone", heldFor: expect.stringMatching(/^someone~/) });
      // Who made each change is told a seat served the past as a member is told it: what the persona says is read here.
      const changes = (text: string) => {
        if (who !== "linkPast") return text;
        const { ops, log, ...rest } = JSON.parse(text) as { ops?: { primitives: unknown }[]; log?: { primitives: unknown }[] };
        return JSON.stringify([rest, (ops ?? log ?? []).map((op) => op.primitives)]);
      };
      const here = await (await handler.handle(new Request("https://room.example/graview/here", { method: "POST", headers: { authorization: who, "content-type": "application/json" }, body: JSON.stringify({ seq: -1, presence: { participant: `p-${who}`, stop: "/" } }) }))).text();
      expect(here).toContain("persona:helper");
      const doors: Record<string, string> = {
        "/graview/state": JSON.stringify(personaOf(state)),
        "/graview/since": changes(await read("/graview/since?seq=-1", who)),
        "/graview/export": changes(await read("/graview/export", who)),
        "/graview/here": changes(here),
        ...(who === "linkPast" ? {} : { "the socket": JSON.stringify(heard[who]!.filter((one) => one.t !== "presence")) }),
      };
      for (const [door, text] of Object.entries(doors)) {
        expect(text, door).not.toContain(NAME);
        expect(text, door).not.toContain(AGENT);
        expect(text, door).not.toContain('"heldFor":"person:pat"');
      }
      await handler.close();
    });
  }

  it("serve a member a persona's holder by name", async () => {
    const { handler, read } = await hosted();
    expect(personaOf(await read("/graview/state", "pat"))).toMatchObject({ heldBy: AGENT, heldByName: NAME, heldFor: "person:pat" });
    await handler.close();
  });
});
