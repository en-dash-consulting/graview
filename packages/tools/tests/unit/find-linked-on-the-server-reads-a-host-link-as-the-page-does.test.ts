import { HOST_ADDRESS, heldHostRecords, hostLinkedRecords, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { askLinks } from "@graview/core/linked";
import { bindKindHost, declarationHash, hostLinkJudge, hostLinksAsSeat, readHostWindow, systemDeclaration, type HostManifest, type HostRecord, type KindHost } from "@graview/core/host";
import { describe, expect, it } from "vitest";
import { createToolRuntime } from "../../src/index.js";
import { memoryWorkflowLog, runWorkflow } from "../../src/workflows.js";

/*
 * FIND_LINKED ON THE SERVER READS A LINK TO THE HOST'S RECORDS AS THE PAGE
 * DOES (Graview HQ feature:f-host-links-after-0-3-5). On a page, a link to a
 * record the host keeps is read from the seat's own window. On a server no
 * window is held, so an agent's `find_linked` reads the record from the
 * host by its id as the seat, judged by the declaration's sight: its name
 * where the seat is served it, "no access" where not, past the window's cut
 * as within it — the same answer the seat's page gives.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: "string", stage: "string" }, acts: [] } } };

const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  roles: ["member", "guest"],
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true }, stage: { type: "string" } } },
    pin: { fields: { note: { type: "string" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin", writes: ["note"] } },
  workflows: { tidy: { title: "Tidy", when: [{ every: "day" }], steps: [{ act: "add-pin", args: { note: "Tidied" } }] } },
  policy: {
    grants: [{ roles: ["member", "guest"], mutations: "*" }],
    sees: [
      { roles: ["member"], kinds: ["app"], where: { field: "stage", is: ["live"] } },
      { roles: ["member", "guest"], kinds: ["pin"] },
      { roles: ["guest"], kinds: ["app"] },
    ],
  },
};

const ada: Principal = { kind: "agent", id: "ada-agent", name: "Ada's agent", roles: ["member"], onBehalfOf: { kind: "human", id: "ada", name: "Ada", roles: ["member"] } };
const bo: Principal = { kind: "human", id: "bo", name: "Bo", roles: ["guest"] };

/** Six hundred apps every seat is answered, every one live but a draft at 560, past the cut, and one only Bo is. */
class ManyHost implements KindHost {
  readonly records: HostRecord[] = Array.from({ length: 600 }, (_, at) => ({ id: `a${at}`, fields: at === 560 ? { name: "Hidden draft", stage: "draft" } : { name: `App ${at}`, stage: "live" }, version: "1" }));
  manifest(): HostManifest {
    return manifest;
  }
  private of(seat: Principal): HostRecord[] {
    return seat.id === "bo" ? [...this.records, { id: "b1", fields: { name: "Bo's own", stage: "live" }, version: "1" }] : this.records;
  }
  async read(seat: Principal, _kind: string, ids: readonly string[]): Promise<readonly (HostRecord | null)[]> {
    return ids.map((id) => this.of(seat).find((one) => one.id === id) ?? null);
  }
  async find(seat: Principal): Promise<{ records: readonly HostRecord[] }> {
    return { records: this.of(seat) };
  }
  async act(): Promise<{ ok: true }> {
    return { ok: true };
  }
}

async function setUp() {
  const made = compileDocument(doc as never, { system: systemDeclaration({ manifest, hashes: [declarationHash(doc as never)], app: "app_yours" }), app: "app_yours" });
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  const app = made.app as GraviewApp<AnySchema>;
  const host = new ManyHost();
  const binding = bindKindHost(app, host);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  const pins: Record<string, string> = {};
  // Bo links each, as the server judges a link: by the host, as him.
  for (const link of ["a10", "a550", "a560", "b1"]) {
    store.applyAll([{ name: "add-pin", args: { note: link } }], { author: bo });
    const pin = (store.graph.nodesOfKind("pin" as never) as unknown as { id: string; note: string }[]).find((one) => one.note === link)!.id;
    const calls = [{ name: "edit-pin", args: { id: pin, app: `app:${link}` } }];
    store.applyAll(calls, { author: bo, links: await askLinks(store, calls, { author: bo, host: hostLinkJudge(binding, store, bo) }) });
    pins[link] = pin;
  }
  return { app, binding, store, pins };
}

/** What `find_linked` says of the record a pin links. */
const said = (result: { ok: boolean; data?: unknown; error?: string }): Record<string, unknown> => {
  expect(result.error).toBeUndefined();
  return (result.data as { records: Record<string, unknown>[] }).records[0] ?? {};
};

describe("find_linked on the server reads a link to the host's records as the page does", () => {
  it("answers each link as the seat's page reads it: by name in and past the window, no access where the seat may not read it", async () => {
    const { app, binding, store, pins } = await setUp();
    const runtime = createToolRuntime(store, { author: ada, hostLinks: (seat) => hostLinksAsSeat(binding, store, seat) });
    // The seat's page: its window, read past the cut for what its records link, folded as a page folds it.
    const held = heldHostRecords(["app"]);
    for (const part of await readHostWindow(binding, store, ada, { linked: true })) held.fold(part);
    const onPage = hostLinkedRecords({ schema: app.schema }, undefined, held);
    for (const [link, expected] of [["a10", { label: "App 10" }], ["a550", { label: "App 550" }], ["a560", { denied: true }], ["b1", { denied: true }]] as const) {
      const answer = said(await runtime.call("find_linked", { relation: "pin.app", of: pins[link] }));
      expect(answer, link).toMatchObject(expected);
      const page = onPage.answerNow({ address: HOST_ADDRESS, kind: "app", id: link });
      if ("denied" in expected) expect(page, link).toEqual({ denied: true });
      else expect(page && !("denied" in page) ? page.label : page, link).toBe(expected.label);
      expect(JSON.stringify(answer)).not.toMatch(/Hidden draft|Bo's own/);
    }
  });

  it("finds in the seat's window, as the page's picker lists it, and never a record the seat may not read", async () => {
    const { binding, store } = await setUp();
    const runtime = createToolRuntime(store, { author: ada, hostLinks: (seat) => hostLinksAsSeat(binding, store, seat) });
    const found = await runtime.call("find_linked", { relation: "pin.app", query: "App 1", limit: 5 });
    expect(found.ok).toBe(true);
    const records = ((found as { data?: unknown }).data as { records: { label: string }[] }).records;
    expect(records.length).toBeGreaterThan(0);
    expect(records.every((record) => record.label.startsWith("App 1"))).toBe(true);
    const hidden = await runtime.call("find_linked", { relation: "pin.app", query: "Hidden" });
    expect(((hidden as { data?: unknown }).data as { records: unknown[] }).records).toEqual([]);
  });

  it("reads every link no access where the server hands it no way to read the host", async () => {
    const { store, pins } = await setUp();
    const runtime = createToolRuntime(store, { author: ada });
    expect(said(await runtime.call("find_linked", { relation: "pin.app", of: pins["a10"] }))).toMatchObject({ denied: true });
  });

  it("refuses a page's store handed the host for a workflow run", async () => {
    const { app, binding } = await setUp();
    const page = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), hostLinksJudgedByServer: true });
    await expect(runWorkflow({ app, store: page, workflow: "tidy", host: binding, log: memoryWorkflowLog() })).rejects.toThrow(/hostLinksJudgedByServer/);
  });
});
