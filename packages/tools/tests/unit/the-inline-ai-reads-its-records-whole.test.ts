import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, deferLongText, defineNode, nodeRef, setDeferredFiller, Store, type Principal } from "@graview/core";
import { answerHere, suggestHere } from "../../src/inline-ai.js";
import type { FastProvider } from "../../src/ai.js";

/*
 * THE INLINE AI READS ITS RECORDS WHOLE (Graview HQ
 * feature:f-page-keeps-its-copy): where a record's long text arrived as its
 * first words, an ask about it waits for the rest before the model is
 * handed anything, so a model never answers, nor writes, from a preview.
 */
const LONG = `${Array.from({ length: 150 }, (_, at) => `word${at}`).join(" ")} the needle at the end`;
const brief = defineNode("brief", { fields: z.object({ label: z.string(), body: z.string().max(20000), status: z.enum(["open", "done"]).optional() }), plural: "Briefs" });
const schema = createSchema([brief]);
const { defineMutation } = bindSchema(schema);
const setStatus = defineMutation("set-status", {
  title: "Set the status",
  subject: { kinds: ["brief"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["brief"]), status: z.enum(["open", "done"]) }),
  apply: (ctx, args) => void ctx.patchNode(args.id, { status: args.status }),
});
const me: Principal = { kind: "human", id: "u-mo" };

function opened() {
  const sent = deferLongText({ nodes: [{ id: "b1", kind: "brief", label: "One", body: LONG }], edges: [] } as never, 280);
  const store = new Store({ schema, mutations: [setStatus], snapshot: sent.snapshot as never, deferred: sent.deferred! });
  const asked: (readonly string[] | undefined)[] = [];
  setDeferredFiller(store, async (ids) => {
    asked.push(ids);
    await new Promise((done) => setTimeout(done, 5));
    store.fill({ b1: { body: LONG } });
  });
  const seen: string[] = [];
  const fast: FastProvider = {
    model: "jev-latest",
    decide: async (state, questions) => {
      seen.push(JSON.stringify(state));
      const answers: Record<string, never> = {};
      for (const [key, question] of Object.entries(questions)) if (question.type === "choice") answers[key] = { type: "choice", choice: Object.keys(question.criteria)[0]!, confidence: 0.9, probabilities: {} } as never;
      return { answers, usage: { inputTokens: 1, outputTokens: 0 } };
    },
  };
  return { store, asked, seen, fast };
}

describe("an ask about a record whose long text has not arrived", () => {
  it("asks for that record's text first, and hands the model the whole of it", async () => {
    const { store, asked, seen, fast } = opened();
    await suggestHere({ fast }, { store, target: { on: "record", id: "b1" }, principal: me });
    expect(asked).toEqual([["b1"]]);
    expect(store.isDeferred("b1", "body")).toBe(false);
    expect(seen.length).toBeGreaterThan(0);
    for (const state of seen) expect(state).not.toContain("…");
  });

  it("on a list, asks for every record of its kind; at a place, for every record", async () => {
    const onList = opened();
    await suggestHere({ fast: onList.fast }, { store: onList.store, target: { on: "list", kind: "brief" }, principal: me });
    expect(onList.asked).toEqual([["b1"]]);
    expect(onList.store.isDeferred("b1", "body")).toBe(false);
    const atPlace = opened();
    await answerHere({ fast: atPlace.fast }, { store: atPlace.store, target: { on: "place", place: "home" }, principal: me, said: "What is open?" });
    expect(atPlace.asked).toEqual([undefined]);
    expect(atPlace.store.isDeferred("b1", "body")).toBe(false);
  });

  it("and so does a question in words", async () => {
    const { store, asked, fast } = opened();
    await answerHere({ fast }, { store, target: { on: "field", id: "b1", field: "body" }, principal: me, said: "What does it end with?" });
    expect(asked).toEqual([["b1"]]);
    expect(store.isDeferred("b1", "body")).toBe(false);
  });
});
