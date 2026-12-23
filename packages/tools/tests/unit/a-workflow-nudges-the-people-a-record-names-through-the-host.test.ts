import { createSchema, defineApp, defineNode, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import type { WorkflowDeclaration } from "@graview/core/workflows";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { memoryWorkflowLog, MOST_NUDGES, runWorkflow, type NudgeAnswer, type NudgeAsk, type NudgePerson, type RunWorkflowOptions } from "../../src/workflows.js";

/*
 * A WORKFLOW NUDGES THE PEOPLE A RECORD NAMES (Graview HQ
 * feature:f-workflow-nudge-step). A nudge step picks the records of a kind
 * its rule holds of, as the workflow's seat sees them, and asks the host
 * to tell the person each one names (`tell`) the owner's words, under a
 * key stable for the day. The host delivers; the run counts what it said.
 * A dry run tells nobody, a host with no `tell` skips the step in words, a
 * record that stopped matching is not picked, and a person who may not
 * see the record — or whom the run's seat may not see — is never told.
 */
const member = defineNode("member", { people: true, fields: z.object({ label: z.string() }) });
const task = defineNode("task", {
  fields: z.object({ label: z.string(), status: z.enum(["open", "done"]), reviewer: z.string().optional() }),
  edges: { owner: { to: ["member"], cardinality: "one" } },
});
const schema = createSchema([member, task]);

const host: Principal = hostSeat({ id: "host" });
const ada: Principal = { kind: "human", id: "acct-ada", name: "Ada", roles: ["member"] };
const bea: Principal = { kind: "human", id: "acct-bea", name: "Bea", roles: ["member"] };
// A lead sees every task and every member; a member sees the members, and only the tasks they own.
const policy = {
  roles: ["lead", "member"],
  grants: [{ roles: ["lead", "member"], mutations: "*" as const }],
  sees: [
    { roles: ["lead"], kinds: ["task"] },
    { roles: ["member"], kinds: ["task"], via: "owner" },
    { roles: ["lead", "member"], kinds: ["member"] },
  ],
};

const chase = (step: Record<string, unknown> = {}, more: Partial<WorkflowDeclaration> = {}): WorkflowDeclaration =>
  ({ title: "Chase open tasks", when: [{ every: "weekday 09:00" }], runsAs: "lead", steps: [{ nudge: "task", where: "status == 'open'", to: "owner", says: "A task of yours is still open.", ...step }], ...more }) as WorkflowDeclaration;

const appWith = (workflow: WorkflowDeclaration): GraviewApp<AnySchema> => defineApp({ name: "team", schema, policy, workflows: { chase: workflow } }) as GraviewApp<AnySchema>;

function team(): Store<AnySchema> {
  const store = new Store<AnySchema>({
    schema,
    policy,
    snapshot: {
      nodes: [
        { id: "member:ada", kind: "member", label: "Ada" },
        { id: "member:bea", kind: "member", label: "Bea" },
        { id: "member:cy", kind: "member", label: "Cy" },
        { id: "task:plan", kind: "task", label: "Plan the offsite", status: "open", reviewer: "member:bea" },
        { id: "task:book", kind: "task", label: "Book the room", status: "open" },
        { id: "task:done", kind: "task", label: "Send the invite", status: "done" },
      ] as never,
      edges: [
        { kind: "owner", from: "task:plan", to: "member:ada" },
        { kind: "owner", from: "task:book", to: "member:bea" },
        { kind: "owner", from: "task:done", to: "member:ada" },
      ],
    },
  });
  bindPerson(store, ada, "member:ada", { author: host });
  bindPerson(store, bea, "member:bea", { author: host });
  return store;
}

/** A host that tells as it is told to answer, keeping every ask. */
function teller(answer: (ask: NudgeAsk) => NudgeAnswer | Promise<NudgeAnswer> = () => "told") {
  const asks: NudgeAsk[] = [];
  return { asks, tell: async (ask: NudgeAsk) => (asks.push(ask), answer(ask)) };
}

/** The members as the host knows them, with their roles now. */
const members = (person: NudgePerson): Principal | undefined => (person.principal.id === "acct-ada" ? ada : person.principal.id === "acct-bea" ? bea : undefined);

const NOW = "2026-12-23T14:00:00.000Z";

/** Runs it twice: the first run after a workflow is added is dry whatever it says. */
async function runTwice(workflow: WorkflowDeclaration, store: Store<AnySchema>, options: Partial<RunWorkflowOptions> = {}) {
  const log = memoryWorkflowLog();
  const app = appWith(workflow);
  const first = await runWorkflow({ app, store, workflow: "chase", log, now: NOW, ...options });
  const second = await runWorkflow({ app, store, workflow: "chase", log, now: NOW, ...options });
  return { first, second };
}

describe("a workflow nudges the people a record names, through the host", () => {
  it("asks the host to tell each person an open task names, with the person's bound seat, the owner's words and a key stable for the day", async () => {
    const host = teller();
    const { second: run } = await runTwice(chase(), team(), { tell: host.tell, member: members });
    expect(run.dry).toBe(false);
    expect(run.outcome).toBe("ok");
    expect(host.asks.map((ask) => [ask.record, ask.person.record])).toEqual([
      ["task:plan", "member:ada"],
      ["task:book", "member:bea"],
    ]);
    const [first] = host.asks;
    expect(first).toEqual({
      workflow: "chase",
      title: "Chase open tasks",
      run: run.id,
      step: 0,
      kind: "task",
      record: "task:plan",
      person: { record: "member:ada", principal: ada, bound: true },
      says: "A task of yours is still open.",
      today: "2026-12-23",
      key: "chase:0:task%3Aplan:member%3Aada:2026-12-23",
    });
    expect(run.told).toEqual({ told: 2, already: 0, refused: 0, previewed: 0, passedBy: 0 });
    expect(run.notes).toContain("Step 1: told 2 people.");
  });

  it("counts what the host already told today, and what it refused, as said and never as a failure", async () => {
    const host = teller((ask) => (ask.person.record === "member:ada" ? "already" : "refused"));
    const { second: run } = await runTwice(chase(), team(), { tell: host.tell, member: members });
    expect(run.told).toEqual({ told: 0, already: 1, refused: 1, previewed: 0, passedBy: 0 });
    expect(run.outcome).toBe("nothing-new");
    expect(run.notes).toEqual(expect.arrayContaining(["Step 1: 1 person was told already today.", "Step 1: the host refused to tell 1 person."]));
  });

  it("takes an answer that is none of its three as refused, and a host's throw as refused with the run partial for it", async () => {
    const odd = teller(() => "sent" as never);
    const { second: declined } = await runTwice(chase(), team(), { tell: odd.tell, member: members });
    expect(declined.told).toMatchObject({ told: 0, refused: 2 });
    expect(declined.outcome).toBe("nothing-new");
    const failing = teller((ask) => {
      if (ask.person.record === "member:ada") throw new Error("mail is down");
      return "told";
    });
    const { second: run } = await runTwice(chase(), team(), { tell: failing.tell, member: members });
    expect(run.told).toMatchObject({ told: 1, refused: 1 });
    expect(run.outcome).toBe("partial");
    expect(run.notes).toContain("Step 1: the host failed to tell a person: mail is down");
  });

  it("tells nobody on a dry run, and says whom it would tell", async () => {
    const host = teller();
    const log = memoryWorkflowLog();
    const run = await runWorkflow({ app: appWith(chase()), store: team(), workflow: "chase", log, now: NOW, tell: host.tell, member: members });
    expect(run.dry).toBe(true);
    expect(host.asks).toEqual([]);
    expect(run.told).toEqual({ told: 0, already: 0, refused: 0, previewed: 2, passedBy: 0 });
    expect(run.notes).toContain("Step 1: it would tell 2 people; nobody was told.");
    const asked = await runWorkflow({ app: appWith(chase()), store: team(), workflow: "chase", log, now: NOW, dryRun: true, tell: host.tell, member: members });
    expect(asked.dry).toBe(true);
    expect(host.asks).toEqual([]);
  });

  it("is skipped, and says so, by a host that tells nobody", async () => {
    const { second: run } = await runTwice(chase(), team(), { member: members });
    expect(run.outcome).toBe("partial");
    expect(run.told).toBeUndefined();
    expect(run.heldBack).toEqual([{ step: 0, why: "Step 1: this host does not tell people, so nobody was told." }]);
  });

  it("stops by itself: a record that no longer matches is not picked", async () => {
    const store = team();
    const host = teller();
    const log = memoryWorkflowLog();
    const app = appWith(chase());
    await runWorkflow({ app, store, workflow: "chase", log, now: NOW, tell: host.tell, member: members });
    await runWorkflow({ app, store, workflow: "chase", log, now: NOW, tell: host.tell, member: members });
    expect(host.asks.map((ask) => ask.record)).toEqual(["task:plan", "task:book"]);
    store.apply({ name: "edit-task", args: { id: "task:plan", status: "done" } }, { author: ada });
    host.asks.length = 0;
    await runWorkflow({ app, store, workflow: "chase", log, now: "2026-12-24T14:00:00.000Z", tell: host.tell, member: members });
    expect(host.asks.map((ask) => [ask.record, ask.today])).toEqual([["task:book", "2026-12-24"]]);
  });

  it("never tells a person who may not see the record, and says it passed them by", async () => {
    // The reviewer of Ada's task is Bea, who sees only the tasks she owns.
    const host = teller();
    const { second: run } = await runTwice(chase({ to: "reviewer" }), team(), { tell: host.tell, member: members });
    expect(host.asks).toEqual([]);
    expect(run.told).toEqual({ told: 0, already: 0, refused: 0, previewed: 0, passedBy: 1 });
    expect(run.notes).toContain("Step 1: passed by 1 person who may not see the record, or whom the workflow's seat may not see.");
  });

  it("judges a person the host does not say is a member as nobody's seat: with no roles, and not told what the roles alone show", async () => {
    const host = teller();
    // Without `member`, Ada and Bea are judged holding no role, and no role shows them a task.
    const { second: bare } = await runTwice(chase(), team(), { tell: host.tell });
    expect(host.asks).toEqual([]);
    expect(bare.told).toMatchObject({ told: 0, passedBy: 2 });
    // A host that says Bea is no member any more tells only Ada.
    const { second: run } = await runTwice(chase(), team(), { tell: host.tell, member: (person) => (person.principal.id === "acct-ada" ? ada : undefined) });
    expect(host.asks.map((ask) => ask.person.record)).toEqual(["member:ada"]);
    expect(run.told).toMatchObject({ told: 1, passedBy: 1 });
  });

  it("reads the records as the workflow's seat sees them: a seat that may not see a task or a person tells nobody of it", async () => {
    const host = teller();
    // As a member holding no person, the seat owns no task, so it picks none.
    const { second: run } = await runTwice(chase({}, { runsAs: "member" }), team(), { tell: host.tell, member: members });
    expect(host.asks).toEqual([]);
    expect(run.told).toBeUndefined();
    expect(run.outcome).toBe("nothing-new");
  });

  it("as the app's own actor, reads every record; and passes by a person whose record is archived", async () => {
    const store = team();
    store.apply({ name: "archive-member", args: { id: "member:bea" } }, { author: host });
    const tells = teller();
    const { second: run } = await runTwice(chase({}, { runsAs: undefined }), store, { tell: tells.tell, member: members });
    expect(tells.asks.map((ask) => ask.person.record)).toEqual(["member:ada"]);
    expect(run.told).toMatchObject({ told: 1, passedBy: 1 });
  });

  it("tells on the run's day in the app's time zone, and keys it by that day", async () => {
    const tells = teller();
    const zoned = defineApp({ name: "team", schema, policy, brand: { name: "Team", timeZone: "Pacific/Auckland" } as never, workflows: { chase: chase() } }) as GraviewApp<AnySchema>;
    const store = team();
    const log = memoryWorkflowLog();
    // 14:00 UTC on the 23rd is the 24th in Auckland.
    await runWorkflow({ app: zoned, store, workflow: "chase", log, now: NOW, tell: tells.tell, member: members });
    await runWorkflow({ app: zoned, store, workflow: "chase", log, now: NOW, tell: tells.tell, member: members });
    expect(tells.asks.map((ask) => ask.today)).toEqual(["2026-12-24", "2026-12-24"]);
    expect(tells.asks[0]?.key.endsWith(":2026-12-24")).toBe(true);
  });

  it("caps what it has the host tell in a run, never counting one told already, so a large rule moves on to the rest", async () => {
    const tasks = Array.from({ length: MOST_NUDGES + 3 }, (_, at) => ({ id: `task:t${at}`, kind: "task", label: `Task ${at}`, status: "open" }));
    const store = new Store<AnySchema>({ schema, policy, snapshot: { nodes: [{ id: "member:ada", kind: "member", label: "Ada" }, ...tasks] as never, edges: tasks.map((one) => ({ kind: "owner", from: one.id, to: "member:ada" })) } });
    bindPerson(store, ada, "member:ada", { author: host });
    const tells = teller((ask) => (ask.record === "task:t0" || ask.record === "task:t1" ? "already" : "told"));
    const { second: run } = await runTwice(chase(), store, { tell: tells.tell, member: members });
    expect(run.told).toMatchObject({ told: MOST_NUDGES, already: 2 });
    expect(run.heldBack).toEqual([{ step: 0, why: `Step 1: it tells at most ${MOST_NUDGES} nudges in a run; 1 more was not told, and the next run tells them.` }]);
  });

  it("hands the owner's words trimmed, and tells nobody when they say nothing", async () => {
    const store = team();
    const host = teller();
    const { second: run } = await runTwice(chase({ says: "  Still open.  " }), store, { tell: host.tell, member: members });
    expect(host.asks.every((ask) => ask.says === "Still open.")).toBe(true);
    expect(run.told).toMatchObject({ told: 2 });
    const blank = teller();
    const { second: none } = await runTwice(chase({ says: "   " }), team(), { tell: blank.tell, member: members });
    expect(blank.asks).toEqual([]);
    expect(none.heldBack).toEqual([{ step: 0, why: "Step 1: it says nothing, so nobody was told." }]);
  });

  it("tells only where the step's changes apply: asked or suggested, it says whom it would tell and tells nobody", async () => {
    const host = teller();
    const { second: run } = await runTwice(chase({ approve: "ask" }), team(), { tell: host.tell, member: members });
    expect(host.asks).toEqual([]);
    expect(run.told).toMatchObject({ told: 0, previewed: 2 });
    expect(run.heldBack).toEqual([{ step: 0, why: 'Step 1: a nudge is told only where the step\'s changes apply (approve: "apply"); it would tell 2 people, and nobody was told.' }]);
  });
});
