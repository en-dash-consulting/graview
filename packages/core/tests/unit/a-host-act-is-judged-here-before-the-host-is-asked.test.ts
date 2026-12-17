import { describe, expect, it } from "vitest";
import { actOnHost, bindKindHost, HostBusy } from "../../src/host.js";
import { refusalOf } from "../../src/index.js";
import { ada, bo, claude, compiledYours, FakeHost, record, storeOf } from "../support/host-kinds.js";

/*
 * ONE OF THE HOST'S ACTS IS JUDGED HERE BEFORE THE HOST IS ASKED (Graview HQ
 * feature:f-host-backed-kinds): who may run it (`by`, on the seat's kind of
 * author), the policy's grant, the record as the host answers it for that
 * seat, the act's own condition over it, and whether the host still answers
 * the act. What the host refuses is said as it said it; a limit is a wait.
 */

const setUp = () => {
  const app = compiledYours();
  const store = storeOf(app);
  const host = new FakeHost();
  host.apps.set("ada", [record("a1", { name: "Ledger" }), record("a2", { name: "Vault", stage: "locked" })]);
  host.apps.set("claude", [record("a1", { name: "Ledger" })]);
  host.apps.set("bo", [record("b1", { name: "Bo's" })]);
  return { store, host, binding: bindKindHost(app, host, { name: "Graview Cloud" }) };
};
const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof HostBusy ? ({ busy: error.retryAfterMs, sentence: error.sentence } as { busy: number; sentence: string; reason?: undefined }) : refusalOf(error);
  }
  throw new Error("it was not refused");
};
const acts = (host: FakeHost) => host.asked.filter((one) => one.call.startsWith("act:"));

describe("one of the host's acts", () => {
  it("is refused to an agent when it is for people, before the host is asked", async () => {
    const { store, host, binding } = setUp();
    expect(await refusal(actOnHost(binding, store, claude, { name: "leave-app", args: { id: "a1" } }, { requestId: "r1" }))).toEqual({ reason: "forbidden", sentence: "Only a person can leave, on the app's own page." });
    expect(host.asked).toEqual([]);
    // One for people and agents is the agent's to run, as itself.
    await actOnHost(binding, store, claude, { name: "rename-app", args: { id: "a1", name: "Books" } }, { requestId: "r2" });
    expect(acts(host)).toEqual([{ call: "act:app.rename", seat: "claude", args: { name: "Books" } }]);
  });

  it("is refused where the policy grants it to nobody the seat is, and on a record the host does not answer for the seat", async () => {
    const { store, host, binding } = setUp();
    expect((await refusal(actOnHost(binding, store, bo, { name: "rename-app", args: { id: "b1", name: "x" } }, { requestId: "r1" }))).reason).toBe("forbidden");
    // Ada's record, asked by Bo: the host does not answer it for Bo, so it is not there for him.
    expect(await refusal(actOnHost(binding, store, bo, { name: "leave-app", args: { id: "a1" } }, { requestId: "r2" }))).toEqual({ reason: "missing", sentence: "That record isn't there any more." });
    expect(acts(host)).toEqual([]);
  });

  it("is refused where its condition does not hold on the record as the host answers it", async () => {
    const { store, host, binding } = setUp();
    expect((await refusal(actOnHost(binding, store, ada, { name: "rename-app", args: { id: "a2", name: "x" } }, { requestId: "r1" }))).reason).toBe("refused");
    expect(acts(host)).toEqual([]);
  });

  it("is refused once the host no longer answers it, saying the host changed", async () => {
    const { store, host, binding } = setUp();
    host.actsAnswered = ["app.leave"];
    expect(await refusal(actOnHost(binding, store, ada, { name: "rename-app", args: { id: "a1", name: "x" } }, { requestId: "r1" }))).toEqual({ reason: "refused", sentence: "This changed in Graview Cloud." });
    expect(acts(host)).toEqual([]);
  });

  it("says the host's refusal as given, and a limit as a wait", async () => {
    const { store, host, binding } = setUp();
    host.answer = () => ({ ok: false, refused: "You are the last owner of Ledger." });
    expect(await refusal(actOnHost(binding, store, ada, { name: "leave-app", args: { id: "a1" } }, { requestId: "r1" }))).toEqual({ reason: "refused", sentence: "You are the last owner of Ledger." });
    host.answer = () => ({ ok: false, refused: "Too many changes.", retryAfterMs: 20_000 });
    expect(await refusal(actOnHost(binding, store, ada, { name: "leave-app", args: { id: "a1" } }, { requestId: "r2" }))).toEqual({ busy: 20_000, sentence: "Too many changes." });
    expect(store.log.all()).toEqual([]);
  });

  it("asks the host as the seat, once, with its request id, and keeps one op of history with no record of the host's", async () => {
    const { store, host, binding } = setUp();
    host.answer = () => ({ ok: true, said: "Left Ledger", changed: [{ kind: "app", ids: ["a1"] }] });
    const done = await actOnHost(binding, store, ada, { name: "leave-app", args: { id: "a1" } }, { requestId: "r1", via: "app" });
    expect(acts(host)).toEqual([{ call: "act:app.leave", seat: "ada", args: {} }]);
    expect(done.changed).toEqual([{ kind: "app", ids: ["a1"] }]);
    expect(done.ops).toHaveLength(1);
    expect(done.ops[0]).toMatchObject({ intent: "Left Ledger", primitives: [], hostActed: { kind: "app", act: "leave-app", ids: ["a1"] }, author: { id: "ada" } });
    expect(store.graph.allNodes()).toEqual([]);
    // An act that makes a record is on none: its kind is read again.
    host.answer = () => ({ ok: true });
    const made = await actOnHost(binding, store, ada, { name: "start-app", args: {} }, { requestId: "r2" });
    expect(made.changed).toEqual([{ kind: "app" }]);
  });
});
