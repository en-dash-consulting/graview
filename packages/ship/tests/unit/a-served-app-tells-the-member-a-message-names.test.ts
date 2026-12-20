import { createMemoryAdapter, createSchema, defineApp, defineNode, memorySubscriptions, type Person, type Principal, type SubscriptionMatch, type SubscriptionStore } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { serveStore, type ServedStore } from "../../src/index.js";

/*
 * A SERVED APP TELLS THE MEMBER A MESSAGE NAMES (Graview HQ
 * feature:f-at-offers-an-apps-members): the host hands the server the
 * directory it hands its pages, and whoever `@` offered there is told
 * through `onSubscriptionMatch`, without having subscribed.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "chores", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } }, version: 1 });
const seats = new Map<string, Principal>([
  ["ana", { kind: "human", id: "ana", name: "Ana", roles: ["staff"] }],
  ["ben", { kind: "human", id: "ben", name: "Ben", roles: ["staff"] }],
]);
const members: readonly Person[] = [{ id: "ana", name: "Ana" }, { id: "ben", name: "Ben" }];

let served: ServedStore<typeof app.schema> | undefined;
afterEach(async () => {
  await served?.close();
  served = undefined;
});

async function saidWith(people: Parameters<typeof serveStore>[0]["people"], subscriberNow?: (who: Principal) => Principal | undefined, subscriptions?: SubscriptionStore) {
  const told: SubscriptionMatch[] = [];
  served = await serveStore({ app, adapter: createMemoryAdapter(), seatOf: (request: Request) => seats.get(request.headers.get("x-key") ?? "")!, onSubscriptionMatch: (match) => void told.push(match), typingQuietMs: 0, ...(people ? { people } : {}), ...(subscriptions ? { subscriptions } : {}), ...(subscriberNow ? { subscriberNow } : {}) });
  const answer = await fetch(`${served.url}/graview/ops`, { method: "POST", headers: { "content-type": "application/json", "x-key": "ana" }, body: JSON.stringify({ calls: [{ name: "post-message", args: { room: "household", body: "@Ben the bins are out, says @Ana" } }] }) });
  expect(answer.status).toBe(200);
  await new Promise((done) => setTimeout(done, 20));
  return told.map((one) => `${one.subscription.who.id}: ${one.byName}`);
}

describe("a message that names a member of a served app", () => {
  it("is told to that member and not to its author, whether the host hands a list or a way to ask", async () => {
    expect(await saidWith(members)).toEqual(["ben: Ana"]);
    await served?.close();
    expect(await saidWith(async () => members)).toEqual(["ben: Ana"]);
  });

  it("is looked up for whoever wrote it", async () => {
    const asked: (string | undefined)[] = [];
    expect(await saidWith((by) => (asked.push(by.id), by.id === "ana" ? members : []))).toEqual(["ben: Ana"]);
    expect(asked).toEqual(["ana"]);
  });

  it("leaves everybody who subscribed told when the host's directory fails, whichever way it fails", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const kept = memorySubscriptions();
    await kept.add({ who: seats.get("ben")!, app: "chores", when: { on: "act", act: "post-message" } });
    const later: SubscriptionStore = { ...kept, list: async (person) => kept.list(person), add: (one) => kept.add(one), remove: (id) => kept.remove(id) };
    const failing = [() => { throw new Error("the directory is down"); }, async () => { throw new Error("the directory is down"); }];
    for (const people of failing)
      for (const store of [kept, later]) {
        expect(await saidWith(people as never, undefined, store)).toEqual(["ben: Ana"]);
        await served?.close();
      }
    expect(quiet).toHaveBeenCalledTimes(4);
    quiet.mockRestore();
  });

  it("is told to nobody where the host names no members, or no longer knows the one named", async () => {
    expect(await saidWith(undefined)).toEqual([]);
    await served?.close();
    expect(await saidWith(members, () => undefined)).toEqual([]);
  });
});
