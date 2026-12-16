import { describe, expect, it } from "vitest";
import type { AnySchema, Lineage, Principal, Store } from "@graview/core";
import type { FarApp, FarOrigin } from "@graview/tools/workflows";
import { actInApp, universeFarApps } from "../../src/runtime/far.js";
import type { FarWrite, UniverseSeat } from "../../src/runtime/types.js";
import { held, host } from "../support/universe.js";

/*
 * A FAR ACT PAST ITS DEADLINE IS UNKNOWN, AND IS MADE ONCE (Graview HQ
 * feature:f-universe-host-per-writer-links). A workflow's act in another app
 * that does not answer within the run's time for one app may still be made
 * there, so the run says it is unknown — never refused. Each act carries its
 * own key, and the app's door makes a key once: a late arrival, or the host
 * sending it again, answers what was made and makes nothing more.
 */
const PUBLIC = "@self/public";
const publicDoc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Graview Public",
  roles: ["owner"],
  kinds: { ticket: { label: "{title}", fields: { title: { type: "string", required: true }, count: { type: "number" } } } },
  acts: { "bump-ticket": { title: "Bump a ticket", on: "ticket", args: { count: { type: "number", required: true } }, sets: { count: "$count" } }, "add-ticket": { title: "Add a ticket", creates: "ticket" } },
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["ticket"] }] },
};
const tickets = { nodes: [{ id: "t-1", kind: "ticket", title: "Login broken", count: 0 }], edges: [] };
const owner: UniverseSeat = { person: { kind: "human", id: "user:nick" }, via: "system" };
const from = { address: "@self/hq" as const, id: "app_hq", name: "HQ" };
const origin: FarOrigin = { workflow: "sync", title: "Keep in step", run: "workflow:sync:1", step: 0, author: { kind: "system", id: "workflow:sync", automated: true } as never, dry: false };
const lineage = { basis: "HQ said so", run: origin.run, actor: "workflow:sync" } as Lineage;
const added = (store: Store<AnySchema>) => store.graph.nodesOfKind("ticket" as never).length;

describe("a far act", () => {
  it("is unknown, not refused, when the far app answers after the run stopped waiting, and is made there then", async () => {
    const far = held(PUBLIC, publicDoc, tickets, { seat: (person) => ({ ...person, roles: ["owner"] }), mayChange: () => "apply" });
    const universe = host([far], { lookup: true, limits: { perAppMs: 20 } });
    let late: Promise<unknown> | undefined;
    const slow = {
      ...universe,
      async act(_seat: UniverseSeat, _address: never, principal: Principal, write: FarWrite) {
        // The far room takes it, and answers long after the deadline.
        late = new Promise((settle) => setTimeout(settle, 60)).then(() => actInApp(far.store, principal, write));
        return late as never;
      },
    };
    const app = (await universeFarApps(slow, owner, { from }).otherApp(PUBLIC, origin)) as FarApp;
    const answer = await app.act({ act: "add-ticket", args: { title: "Late" }, as: "apply", author: origin.author, lineage, origin });
    expect(answer).toEqual({ as: "unknown", error: expect.stringContaining("may yet be made there") });
    await late;
    expect(added(far.store)).toBe(2);
  });

  it("carries its own key, and the app's door makes one key once however often it arrives", async () => {
    const far = held(PUBLIC, publicDoc, tickets, { seat: (person) => ({ ...person, roles: ["owner"] }), mayChange: () => "apply" });
    const universe = host([far], { lookup: true });
    const app = (await universeFarApps(universe, owner, { from }).otherApp(PUBLIC, origin)) as FarApp;
    await app.act({ act: "add-ticket", args: { title: "Once" }, as: "apply", author: origin.author, lineage, origin });
    await app.act({ act: "add-ticket", args: { title: "Twice" }, as: "apply", author: origin.author, lineage, origin });
    const [first, second] = universe.recorded.writes.map((one) => one.write);
    expect(first!.key).toMatch(/^[A-Za-z0-9_.:-]{1,120}$/);
    expect(second!.key).not.toBe(first!.key);
    // Another app's run of a workflow named the same, started at the same moment, keys its acts apart.
    const other = (await universeFarApps(universe, owner, { from: { ...from, address: "@self/other", id: "app_other" } }).otherApp(PUBLIC, origin)) as FarApp;
    await other.act({ act: "add-ticket", args: { title: "Theirs" }, as: "apply", author: origin.author, lineage, origin });
    expect(universe.recorded.writes[2]!.write.key).not.toBe(first!.key);
    expect(added(far.store)).toBe(4);
    // The first write arrives again (a late copy, a host's retry): what it made, and nothing more.
    const principal = { kind: "human", id: "user:nick", roles: ["owner"] } as Principal;
    const again = await actInApp(far.store, principal, first!);
    expect(again).toMatchObject({ as: "applied", made: [expect.any(String)] });
    expect(added(far.store)).toBe(4);
    // At once, twice: still once.
    const write = { ...first!, key: "run:2:0:1" };
    await Promise.all([actInApp(far.store, principal, write), actInApp(far.store, principal, write)]);
    expect(added(far.store)).toBe(5);
  });

  it("is refused at the door without a key to make it once by", async () => {
    const far = held(PUBLIC, publicDoc, tickets);
    const principal = { kind: "human", id: "user:nick", roles: ["owner"] } as Principal;
    const write = { act: "add-ticket", args: { title: "Keyless" }, as: "apply", author: { id: "workflow:sync@app_hq", name: "Workflow" }, lineage, via: "workflow:sync" } as unknown as FarWrite;
    expect(await actInApp(far.store, principal, write)).toMatchObject({ as: "refused" });
    expect(added(far.store)).toBe(1);
  });
});
