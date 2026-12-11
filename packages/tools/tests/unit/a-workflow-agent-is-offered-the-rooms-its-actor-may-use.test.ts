import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import type { HostAi } from "../../src/ai.js";
import { farAppsOver, memoryWorkflowLog, runWorkflow } from "../../src/workflows.js";

/*
 * A WORKFLOW'S AGENT IS OFFERED THE ROOMS ITS ACTOR MAY USE (Graview HQ
 * feature:f-rooms-offered-per-seat-everywhere): another app's shape, as a
 * run reaches it, says in `post-message`'s `room` the rooms there the run's
 * actor may use, as the agent's own tools say them, and leaves the act out
 * where it may use none; a model's step offered that act sees the same.
 */

const THERE = "@self/household";

const compiled = (document: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(document);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};

const household = (rooms: Record<string, unknown>) =>
  compiled({
    format: "graview-document",
    formatVersion: 1,
    name: "Household",
    kinds: { task: { label: "{title}", fields: { title: { type: "string", required: true } } } },
    roles: ["keeper", "member"],
    policy: { grants: [{ roles: ["keeper", "member"], mutations: "*" }] },
    rooms,
  });

const OPEN = household({ household: { title: "Household" }, keepers: { title: "Keepers", read: ["keeper"] } });
const CLOSED = household({ keepers: { title: "Keepers", read: ["keeper"] } });

const HOME = compiled({
  format: "graview-document",
  formatVersion: 1,
  name: "Home",
  kinds: { chore: { label: "{title}", fields: { title: { type: "string", required: true } } } },
  workflows: {
    tell: { title: "Tell the household", when: [{ byHand: true }], approve: "apply", steps: [{ agent: "Say what is left to do.", reads: ["chore"], acts: [`${THERE}/post-message`] }] },
  },
});

const NOW = "2026-12-10T07:00:00.000Z";
const storeOf = (app: GraviewApp<AnySchema>) => new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, ...(app.policy ? { policy: app.policy } : {}), now: () => NOW, snapshot: { nodes: [], edges: [] } as never });
const member = { kind: "agent", id: "agent:helper", name: "Helper", automated: true, roles: ["member"] } as unknown as Principal;
const keeper = { kind: "agent", id: "agent:keeper", name: "Keeper", automated: true, roles: ["keeper"] } as unknown as Principal;

type Input = { readonly properties: Record<string, { readonly enum?: unknown }> };

const shapeFor = async (app: GraviewApp<AnySchema>, author: Principal) => {
  const reached = await farAppsOver({ [THERE]: { store: storeOf(app) } }).otherApp(THERE, { workflow: "tell", title: "Tell", run: "run-1", step: 0, author: author as never, dry: true });
  if (!reached || "refused" in reached) throw new Error("not reached");
  return reached.shape;
};

describe("another app's shape, as a run reaches it", () => {
  it("offers the actor the rooms it may use there, and no other", async () => {
    expect(((await shapeFor(OPEN, member)).acts["post-message"]?.input as Input).properties["room"]?.enum).toEqual(["household"]);
    expect(((await shapeFor(OPEN, keeper)).acts["post-message"]?.input as Input).properties["room"]?.enum).toEqual(["household", "keepers"]);
  });

  it("leaves post-message out where the actor may use no room", async () => {
    expect((await shapeFor(CLOSED, member)).acts["post-message"]).toBeUndefined();
    expect((await shapeFor(CLOSED, keeper)).acts["post-message"]).toBeDefined();
  });
});

describe("a model's step offered its own app's post-message", () => {
  // The checker keeps a step from naming post-message; a host may still hand the runner an app compiled without it.
  const own = (rooms: Record<string, unknown>) => {
    const result = compileDocumentWithoutCheck({
      format: "graview-document",
      formatVersion: 1,
      name: "Household",
      kinds: { task: { label: "{title}", fields: { title: { type: "string", required: true } } } },
      roles: ["keeper", "member"],
      policy: { grants: [{ roles: ["keeper", "member"], mutations: "*" }] },
      rooms,
      workflows: { tell: { title: "Tell the household", when: [{ byHand: true }], approve: "apply", steps: [{ agent: "Say what is left to do.", reads: ["task"], acts: ["post-message"] }] } },
    });
    if (!result.ok) throw new Error(JSON.stringify(result.findings));
    return result.app as GraviewApp<AnySchema>;
  };
  const offered = async (app: GraviewApp<AnySchema>, principal: Principal) => {
    const asked: string[] = [];
    const ai = { name: "thinker", complete: async ({ prompt }: { prompt: string }) => (asked.push(prompt), { text: '{"proposals": []}' }) } as unknown as HostAi;
    await runWorkflow({ app, store: storeOf(app), log: memoryWorkflowLog(), workflow: "tell", now: NOW, ai, principal: principal as never });
    return (JSON.parse(/Acts you may propose:\n(.*)\n/.exec(asked[0]!)![1]!) as { name: string; inputSchema: Input }[]).find((one) => one.name === "post-message");
  };

  it("is offered the rooms its actor may use, and not offered it where it may use none", async () => {
    expect((await offered(own({ household: { title: "Household" }, keepers: { title: "Keepers", read: ["keeper"] } }), member))?.inputSchema.properties["room"]?.enum).toEqual(["household"]);
    expect(await offered(own({ keepers: { title: "Keepers", read: ["keeper"] } }), member)).toBeUndefined();
  });
});

describe("a model's step offered post-message in another app", () => {
  it("is offered the rooms its actor may use there", async () => {
    const asked: string[] = [];
    const ai = { name: "thinker", complete: async ({ prompt }: { prompt: string }) => (asked.push(prompt), { text: '{"proposals": []}' }) } as unknown as HostAi;
    await runWorkflow({ app: HOME, store: storeOf(HOME), log: memoryWorkflowLog(), workflow: "tell", now: NOW, ai, principal: member as never, farApps: farAppsOver({ [THERE]: { store: storeOf(OPEN) } }) });
    const offered = JSON.parse(/Acts you may propose:\n(.*)\n/.exec(asked[0]!)![1]!) as { name: string; inputSchema: Input }[];
    expect(offered.find((one) => one.name === `${THERE}/post-message`)?.inputSchema.properties["room"]?.enum).toEqual(["household"]);
  });
});
