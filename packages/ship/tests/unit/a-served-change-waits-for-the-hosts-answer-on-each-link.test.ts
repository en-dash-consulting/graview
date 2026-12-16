import { linkedKeyOf, Store, type AnySchema, type LinkWrite } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { createStoreHandler, SEAT_HEADERS } from "../../src/runtime.js";

/**
 * A SERVED CHANGE WAITS FOR THE HOST'S ANSWER ON EACH LINK (Graview HQ
 * feature:f-universe-host-per-writer-links). A seat's call that links a
 * record of another app is held until the host's `refusesLinkTo` answers,
 * asked as that seat, and lands or is refused in the host's words.
 */
const shelf = {
  format: "graview-document",
  formatVersion: 1,
  name: "Shelf",
  roles: ["member"],
  policy: { grants: [{ roles: ["member"], mutations: "*" }] },
  kinds: { shelf: { fields: { name: { type: "string", required: true } }, edges: { bookmarks: { to: ["@*"], cardinality: "many" } }, label: "{name}" } },
  acts: { "add-shelf": { title: "Add a shelf", creates: "shelf" } },
};

const ELM = { address: "@nick/house", kind: "house", id: "h1" };
const VAULT = { address: "@nick/vault", kind: "secret", id: "v1" };
const NICK = { address: "@nick/org", kind: "person", id: "p1" };

async function served() {
  const result = compileDocument(shelf, { today: () => "2026-12-16" });
  if (!result.ok) throw new Error("the document compiles");
  const app = result.app;
  const asked: LinkWrite[] = [];
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: { nodes: [{ id: "shelf:s1", kind: "shelf", name: "Reading" }], edges: [] } as never,
    refusesLinkTo: async (link) => {
      asked.push(link);
      // The house is slow to say, the rest quick: a change that waits longer must still land in its turn.
      await new Promise((settle) => setTimeout(settle, link.ref.address === "@nick/house" ? 40 : 1));
      return link.ref.address === "@nick/vault" ? "Bea may not open the vault" : undefined;
    },
  });
  const handler = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
  const post = (bookmarks: readonly string[]) =>
    handler.handle(new Request("http://store/graview/ops", { method: "POST", headers: { [SEAT_HEADERS.seat]: "user:bea", [SEAT_HEADERS.roles]: "member" }, body: JSON.stringify({ seq: -1, calls: [{ name: "edit-shelf", args: { id: "shelf:s1", bookmarks } }] }) }));
  return { store, handler, asked, post };
}

describe("a served change that links another app's record", () => {
  it("lands once the host has answered, asked as the seat that wrote it", async () => {
    const { store, handler, asked, post } = await served();
    const answer = await post([linkedKeyOf(ELM)]);
    expect(answer.status).toBe(200);
    expect(store.graph.getNode("shelf:s1")).toMatchObject({ bookmarks: [linkedKeyOf(ELM)] });
    expect(asked.map((one) => [one.writer.id, one.ref.address])).toEqual([["user:bea", "@nick/house"]]);
    await handler.close();
  });

  it("is refused in the host's words where it refused a link, and nothing lands", async () => {
    const { store, handler, post } = await served();
    const answer = await post([linkedKeyOf(VAULT)]);
    expect(answer.status).not.toBe(200);
    expect(await answer.text()).toContain("Bea may not open the vault");
    expect(store.graph.getNode("shelf:s1")).not.toHaveProperty("bookmarks");
    await handler.close();
  });

  it("lands in the order the changes came, one waiting on a slow answer never landing over the next", async () => {
    const { store, handler, post } = await served();
    const [slow, quick] = await Promise.all([post([linkedKeyOf(ELM)]), post([linkedKeyOf(NICK)])]);
    expect([slow.status, quick.status]).toEqual([200, 200]);
    expect(store.graph.getNode("shelf:s1")).toMatchObject({ bookmarks: [linkedKeyOf(NICK)] });
    await handler.close();
  });
});
