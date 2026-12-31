import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler } from "../../src/index.js";

/*
 * Security and reliability fixes.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: `task:${args.label}`, kind: "task", label: args.label });
  },
});
const app = defineApp({ name: "members", schema, mutations: [add], version: 1 });

describe("holds case 5.1 in the handler", () => {
  it("holds case 5.2 in the handler", async () => {
    const seatNow = (seat: Principal): Principal | undefined => (seat.id === "gone" ? undefined : { ...seat, roles: [] });
    const told = await createStoreHandler({ app, adapter: createMemoryAdapter(), seatNow });
    expect(told.store.seatNow).toBe(seatNow);
    await told.close();
    const silent = await createStoreHandler({ app, adapter: createMemoryAdapter() });
    expect(silent.store.seatNow).toBeUndefined();
    await silent.close();
  });
});
