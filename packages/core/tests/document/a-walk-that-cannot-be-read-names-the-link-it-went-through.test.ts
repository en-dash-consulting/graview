import { describe, expect, it } from "vitest";
import { shapesFor } from "../../src/document/computed-values.js";
import { evaluateExpr, type UnreadLink } from "../../src/document/expr/evaluate.js";
import { parseExpr } from "../../src/document/expr/parse.js";
import { linkedReads, type AnyGraphNode, type LinkedRecords } from "../../src/index.js";
import { ADMIN, BILLING, NICK, twoApps } from "./two-linked-apps.js";

/**
 * A WALK THAT CANNOT BE READ NAMES THE LINK IT WENT THROUGH (HQ
 * feature:f-linked-records-in-views-follow-ups). A departure links the person
 * leaving, a record of the Org app, and `in(person, 'owner')` walks on from
 * them there. Where that walk could not be read — not answered yet, or the
 * far app refused it — what was told of it named "owner", a relation of the
 * Org app this app has no word for. It names "person", the link this app
 * declares, as a link that could not be read is named.
 */
function unreadOf(source: string, host: LinkedRecords, asked: (reads: ReturnType<typeof linkedReads>) => Promise<unknown>) {
  const { hrStore } = twoApps();
  const reads = linkedReads(host, ADMIN);
  return asked(reads).then(() => {
    const unread: UnreadLink[] = [];
    const value = evaluateExpr(parseExpr(source), { graph: hrStore.graph, subject: hrStore.graph.getNode("d1") as AnyGraphNode, kinds: shapesFor(hrStore.schema), linked: reads.read, onUnread: (one) => unread.push(one) });
    return { unread, value };
  });
}

describe("a walk on from a linked record that cannot be read", () => {
  it("names the link, not the far app's relation, while the walk is not answered", async () => {
    const { host } = twoApps();
    const { unread } = await unreadOf("count(in(person, 'owner'))", host, (reads) => reads.ask(NICK));
    expect(unread).toEqual([{ relation: "person", ref: NICK, reason: "unread" }]);
  });

  it("names the link where the far app refuses the walk", async () => {
    const { host } = twoApps();
    const refusing: LinkedRecords = { ...host, walk: async () => ({ denied: true }) };
    const { unread } = await unreadOf("count(in(person, 'owner'))", refusing, (reads) => Promise.all([reads.ask(NICK), reads.askWalk({ from: NICK, direction: "in", relation: "owner" })]));
    expect(unread).toEqual([{ relation: "person", ref: NICK, reason: "denied" }]);
  });

  it("names the link however far the walk went on from it there", async () => {
    const { host } = twoApps();
    const { unread, value } = await unreadOf("count(out(in(person, 'owner'), 'part'))", host, (reads) => Promise.all([reads.ask(NICK), reads.askWalk({ from: NICK, direction: "in", relation: "owner" })]));
    // Billing and Payroll were reached; the walk on from each is not answered yet.
    expect(value).toBe(0);
    expect(unread.map((one) => [one.relation, one.ref.id, one.reason])).toEqual([
      ["person", BILLING.id, "unread"],
      ["person", "c-payroll", "unread"],
    ]);
  });

  it("names the link it reads by name where the link itself cannot be read, as before", async () => {
    const { host } = twoApps();
    const { unread } = await unreadOf("person.name", host, async () => undefined);
    expect(unread).toEqual([{ relation: "person", ref: NICK, reason: "unread" }]);
  });
});
