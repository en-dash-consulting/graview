import { visitorAskerOf, visitorMeOf, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { visitorKeyOf } from "../../src/runtime.js";
import { visitorSessionPart } from "../../src/live/presence.js";

/*
 * A VISITOR'S NAMES ARE THEIR APP'S OWN. The host mints the key it names a
 * signed-out visitor by with the app's own scope (`visitorKeyOf`), and every
 * other name the visitor is given there — whom their talk is kept under,
 * who they are in what an act writes, their presence's session — is worked
 * out from that key: the same visitor in the same app is the same, and in
 * another app another.
 */
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const inApp = async (scope: string): Promise<Principal> => ({ ...seat, visitorKey: await visitorKeyOf("cookie-of-ann", scope) });
const names = (visitor: Principal) => [visitorAskerOf(visitor), visitorMeOf(visitor), visitorSessionPart(visitor)];

describe("the names a visitor is given in an app", () => {
  it("are the same for the same visitor in the same app", async () => {
    expect(names(await inApp("household"))).toEqual(names(await inApp("household")));
  });

  it("are others in another app, every one", async () => {
    const here = names(await inApp("household"));
    const there = names(await inApp("garden"));
    for (const [at, name] of here.entries()) expect(there[at]).not.toBe(name);
  });

  it("never carry the key or the secret it was made from", async () => {
    const visitor = await inApp("household");
    for (const name of names(visitor)) {
      expect(name).not.toContain(visitor.visitorKey!);
      expect(name).not.toContain("cookie-of-ann");
    }
  });
});
