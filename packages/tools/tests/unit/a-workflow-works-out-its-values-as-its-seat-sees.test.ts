import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { memoryWorkflowLog, runWorkflow } from "../../src/workflows.js";

/*
 * A WORKFLOW WORKS OUT ITS VALUES AS ITS SEAT SEES: a workflow that runs as
 * a role reads the records it runs over, and the values its steps work out,
 * as that role is shown them.
 */

const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR: Principal = { kind: "human", id: "u:editor", name: "Ed", roles: ["editor"] };

function app(steps: unknown[]): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Shop",
    kinds: {
      staff: { label: "{name}", fields: { name: { type: "string", required: true }, salary: { type: "number" } } },
      pay: { label: "{who}", fields: { who: { type: "string", required: true }, amount: { type: "number" } } },
      event: { label: "{name}", fields: { name: { type: "string", required: true } } },
    },
    acts: {
      hire: { title: "Hire", args: { name: { type: "string", required: true }, salary: { type: "number" } }, effects: [{ create: "staff", set: { name: "$name", salary: "$salary" } }] },
      pay: { title: "Pay", args: { who: { type: "string", required: true }, amount: { type: "number" } }, effects: [{ create: "pay", set: { who: "$who", amount: "$amount" } }] },
      "add-event": { title: "Add an event", args: { name: { type: "string", required: true } }, effects: [{ create: "event", set: { name: "$name" } }] },
    },
    roles: ["owner", "editor"],
    policy: {
      grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: ["add-event"] }],
      sees: [{ roles: ["owner"], kinds: ["staff", "pay", "event"] }, { roles: ["editor"], kinds: ["staff"], hide: ["salary"] }, { roles: ["editor"], kinds: ["event"] }],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return Object.assign(compiled.app as GraviewApp<AnySchema>, { workflows: { note: { title: "Note it down", when: [{ every: "day 18:00" }], runsAs: "editor", setBy: { id: "u:editor", roles: ["editor"] }, steps } } });
}

async function eventsAfter(steps: unknown[]): Promise<string[]> {
  const shop = app(steps);
  const store = new Store({ schema: shop.schema, mutations: shop.mutations ?? [], ...(shop.policy ? { policy: shop.policy } : {}) });
  store.apply({ name: "hire", args: { name: "Ann", salary: 123456 } }, { author: OWNER });
  store.apply({ name: "pay", args: { who: "Ann", amount: 999 } }, { author: OWNER });
  const log = memoryWorkflowLog();
  await runWorkflow({ app: shop, store, log, workflow: "note" });
  await runWorkflow({ app: shop, store, log, workflow: "note" });
  return store.seenBy(EDITOR).graph.nodesOfKind("event").map((node) => String((node as Record<string, unknown>)["name"]));
}

describe("a workflow's values", () => {
  it("say nothing of a field its seat is kept from", async () => {
    const names = await eventsAfter([{ act: "add-event", over: { kind: "staff" }, args: { name: { expr: "name + ' earns ' + salary" } } }]);
    expect(names.join(" ")).not.toContain("123456");
  });

  it("say nothing of a kind its seat does not see", async () => {
    const names = await eventsAfter([{ act: "add-event", args: { name: { expr: "'paid ' + sum(all('pay'), amount)" } } }]);
    expect(names.join(" ")).not.toContain("999");
  });
});
