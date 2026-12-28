import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { GraviewDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { columnChoices } from "../../src/describe.js";

/**
 * A BOARD'S REFUSED MOVE IS SAID WITHOUT COMPILING THE ACT (Graview HQ
 * feature:f-long-board-scrolls-with-headroom-on-a-phone). A long board on
 * a phone asks each card it draws as it scrolls where it may go, and a
 * step whose condition does not hold for the card was found by compiling
 * it and catching what it threw. The act's condition says its refusal as
 * words (`condition.refusedBy`), so the refusal is the same and the act is
 * never run for a card it refuses.
 */
const vendors = JSON.parse(readFileSync(new URL("./fixtures/vendor-steps.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const OWNER: Principal = { kind: "human", id: "o1", roles: ["owner"] };

describe("a card a step refuses", () => {
  const result = compileDocument(vendors, { today: () => "2026-10-06" });
  if (!result.ok) throw new Error("the document compiles");
  const app = result.app as GraviewApp<AnySchema>;
  // Whether the step is run, counted before the store holds its acts as they are.
  const book = (app.mutations ?? []).find((act) => act.name === "book")! as unknown as { apply: (...args: unknown[]) => unknown };
  const ran = vi.fn();
  const apply = book.apply.bind(book);
  book.apply = (...args: unknown[]) => {
    ran();
    return apply(...args);
  };
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: { nodes: [{ id: "v-out", kind: "vendor", name: "Petal Pushers", status: "declined" }], edges: [] } as never,
  });
  const card = store.graph.getNode("v-out") as never;

  it("is struck with the step's own words, and the step is never run to find them", () => {
    const choices = columnChoices(store, OWNER, card, "status");
    expect(choices.find((choice) => choice.to === "booked")?.why).toContain("Petal Pushers was declined; reopen them first");
    expect(ran).not.toHaveBeenCalled();
  });

  it("still offers the move where the step's condition holds, compiled as before", () => {
    const choices = columnChoices(store, OWNER, card, "status");
    expect(choices.find((choice) => choice.to === "contacted")?.move?.call.name).toBe("reopen");
  });
});
