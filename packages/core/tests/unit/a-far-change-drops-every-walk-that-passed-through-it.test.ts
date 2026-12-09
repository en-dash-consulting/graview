import { describe, expect, it, vi } from "vitest";
import { linkedReads, type LinkedRecord, type LinkedRecords, type LinkedWalk } from "../../src/index.js";
import { ADMIN, ANA, BILLING, NICK, twoApps } from "../document/two-linked-apps.js";

/**
 * A FAR CHANGE DROPS EVERY WALK THAT PASSED THROUGH IT (HQ
 * feature:f-linked-records-in-views-follow-ups). A page keeps each walk on
 * from a record of another app as it was answered. When a far record
 * changed, `forget(ref)` dropped only the walks that started at it: a walk
 * from the person that reached the changed component kept saying it as it
 * was, until everything was forgotten. Now every walk that passed through
 * the changed record — from it, or reaching it — is asked again, and the
 * rest are kept.
 */
const OWNED: LinkedWalk = { from: NICK, direction: "in", relation: "owner" };
const PARTS: LinkedWalk = { from: BILLING, direction: "out", relation: "part" };
const ANAS: LinkedWalk = { from: ANA, direction: "in", relation: "owner" };

/** The Org app's host, saying Billing by whatever it is called now, and counting what it is asked. */
function renaming() {
  const { host } = twoApps();
  // `held`: what an answer waits on once read, so a walk can be read before a change and answered after it.
  const state = { billing: "Billing", asked: [] as string[], held: Promise.resolve() };
  const renamed = (records: readonly LinkedRecord[], billing: string) => records.map((one) => (one.id === BILLING.id ? { ...one, label: billing, fields: { ...one.fields, name: billing } } : one));
  const counting: LinkedRecords = {
    ...host,
    walk: async (walk, viewer) => {
      state.asked.push(`${walk.from.id} ${walk.relation}`);
      const billing = state.billing;
      const found = await host.walk!(walk, viewer);
      await state.held;
      return Array.isArray(found) ? renamed(found, billing) : found;
    },
  };
  return { host: counting, state };
}

const labelsOf = (walked: unknown) => ("records" in (walked as object) ? (walked as { records: readonly LinkedRecord[] }).records.map((one) => one.label) : walked);

describe("forgetting a far record that changed", () => {
  it("drops a walk that reached it, though the walk started elsewhere, and says it as it is now once asked again", async () => {
    const { host, state } = renaming();
    const reads = linkedReads(host, ADMIN);
    await Promise.all([reads.askWalk(OWNED), reads.askWalk(PARTS), reads.askWalk(ANAS)]);
    expect(labelsOf(reads.read.walk!(OWNED))).toEqual(["Billing", "Payroll"]);
    state.billing = "Billing and Invoicing";
    reads.forget(BILLING);
    // From Nick, reaching Billing: dropped. From Billing: dropped. From Ana, reaching Search: kept.
    expect(reads.read.walk!(OWNED)).toEqual({ unread: true });
    expect(reads.read.walk!(PARTS)).toEqual({ unread: true });
    expect(labelsOf(reads.read.walk!(ANAS))).toEqual(["Search"]);
    await Promise.all([reads.askWalk(OWNED), reads.askWalk(PARTS)]);
    expect(labelsOf(reads.read.walk!(OWNED))).toEqual(["Billing and Invoicing", "Payroll"]);
    expect(state.asked.filter((one) => one === "person-ana owner")).toHaveLength(1);
  });

  it("drops a walk only through the records it passed: one that reached the changed record's neighbor is kept", async () => {
    const { host } = renaming();
    const reads = linkedReads(host, ADMIN);
    await Promise.all([reads.askWalk(OWNED), reads.askWalk(PARTS)]);
    reads.forget({ address: BILLING.address, kind: "component", id: "c-invoices" });
    // Billing's parts reached Invoices; what Nick owns reached Billing and Payroll, never Invoices.
    expect(reads.read.walk!(PARTS)).toEqual({ unread: true });
    expect(labelsOf(reads.read.walk!(OWNED))).toEqual(["Billing", "Payroll"]);
  });

  it("drops a walk still being asked, which may have been read before the change", async () => {
    const { host, state } = renaming();
    const reads = linkedReads(host, ADMIN);
    let release = () => {};
    state.held = new Promise<void>((done) => (release = done));
    const asking = reads.askWalk(OWNED);
    await vi.waitFor(() => expect(state.asked).toHaveLength(1));
    state.billing = "Billing and Invoicing";
    reads.forget(BILLING);
    release();
    // Read before the change, it answers with the name before it, and is not kept.
    expect(labelsOf({ records: await asking })).toEqual(["Billing", "Payroll"]);
    expect(reads.read.walk!(OWNED)).toEqual({ unread: true });
    await reads.askWalk(OWNED);
    expect(labelsOf(reads.read.walk!(OWNED))).toEqual(["Billing and Invoicing", "Payroll"]);
  });

  it("drops every walk where everything is forgotten", async () => {
    const { host } = renaming();
    const reads = linkedReads(host, ADMIN);
    await Promise.all([reads.askWalk(OWNED), reads.askWalk(ANAS)]);
    reads.forget();
    expect(reads.read.walk!(OWNED)).toEqual({ unread: true });
    expect(reads.read.walk!(ANAS)).toEqual({ unread: true });
  });
});
