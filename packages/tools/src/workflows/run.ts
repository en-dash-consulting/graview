import { sentenceToSeat, ARCHIVED, hostNodeOf, isAutomated, type AnyGraphNode, type AnySchema, type Lineage, type MutationCall, type Primitive, type Principal, type Store } from "@graview/core";
import { refuseHostLinksJudgedElsewhere } from "@graview/core/linked";
import { suggest } from "@graview/core/tidying";
import { hostSentence } from "./refusal.js";
import { declaredWorkflows, linksAnotherApp, policiesOf, reachedByWrites, resolveWorkflow, setterAsKept, workflowAuthor, workflowSeat, WORKFLOW_SETTER_REFUSED, workflowSetterRefusal, workflowSpecHash, workflowWorldOfApp } from "@graview/core/workflows";
import { routeOf } from "../tidy/policy.js";
import { askedOf } from "./ask.js";
import { noteHostAsk } from "./host-echo.js";
import { stepRunnerOf } from "./steps.js";
import { MOST_CHAIN, type ChangeOutcome, type FarActAnswer, type FarApp, type FarOrigin, type FarStepChange, type FarWrite, type NudgeAnswer, type RunWorkflowOptions, type SpendSaid, type StepChange, type StepContext, type StepSpend, type WorkflowOutcome, type WorkflowPublished, type WorkflowRun, type WorkflowSpend, type WorkflowTold } from "./types.js";

/*
 * RUNNING ONE WORKFLOW (Roadmap f-jobs-declared, f-job-idempotency,
 * f-job-pause-dry-run).
 *
 * A run is the app's own actor under the workflow's name: an automated
 * system author, `workflow:<name>` named by its title, every op it makes
 * carrying `lineage.run` so Activity folds the run into one row said by
 * the title. Each step goes to its runner, and every change any runner
 * would make goes through one door (`StepContext.change`):
 *
 *  - in a DRY run it is previewed (`previewAll`) and nothing is kept: the
 *    run says what it would make, change, set aside or suggest. A run by
 *    hand of a paused workflow is dry, and so is the FIRST run after the
 *    workflow is added or its declaration changes (its `specHash` differs
 *    from the last run's): "First run after a change: nothing was kept".
 *    The next is real;
 *  - otherwise by `approve`: "apply" makes it; "suggest" makes what it is
 *    sure enough of for how much it would undo (dreaming's bands), suggests
 *    what it is less sure of and lets go of the rest; "ask" gathers it for
 *    a person to approve (`askedOf`).
 *
 * A paused workflow's scheduled or triggered run does nothing and says so
 * (`held`). A step that throws stops the run (`failed`); what it kept
 * before stands, and the next run's cursor (`through`) is the last good
 * run's, so a retry reads the same ops and — an act step's `key` making
 * every record under one id — makes nothing twice. The host keeps the run
 * (`WorkflowLog`); the framework never writes it into the graph.
 *
 * A run says what its model steps spent (`spent`: calls and tokens, by
 * step and in all), each step telling the door (`StepContext.spent`). A
 * run another workflow's change started (`trigger.by`) carries the chain
 * of workflows behind it (`chain`), read from the starting run in the log;
 * one deeper than `chainLimit` (3 when unsaid) is held, and says so, so
 * two workflows that wake each other stop.
 *
 * A workflow that says `runsAs` runs as that seat (`workflowSeat`): an
 * automated agent holding that role, judged by sight and grants as any
 * seat. One that reaches a kind the host keeps and says none does not run.
 * Started by the host's change (`hostChanged`), it reads the records the
 * host named, as that seat, before its first step (`hostRecords`), and asks
 * the host's own acts through one more door (`changeHost`).
 */

const said = (error: unknown): string => sentenceToSeat(error);

/** The seq the log's next op takes: a run reads every op before it. */
const headOf = (store: Store<AnySchema>): number => (store.log.all().at(-1)?.seq ?? -1) + 1;

/** The day a moment falls on in a zone: what `$today` reads. */
const dayIn = (at: number, zone: string | undefined): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", ...(zone ? { timeZone: zone } : {}) }).format(at);
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
};

/** What a run did in other apps, said app by app: "In Graview Public (@self/graview-public) it would run 2 acts; nothing was kept there." */
function farNotes(far: readonly FarWrite[]): string[] {
  const apps = [...new Set(far.map((one) => one.app))];
  return apps.flatMap((app) => {
    const there = far.filter((one) => one.app === app);
    const named = there.find((one) => one.name)?.name;
    const where = named ? `${named} (${app})` : app;
    const count = (as: FarWrite["as"]) => there.filter((one) => one.as === as).length;
    const acts = (n: number) => (n === 1 ? "1 act" : `${n} acts`);
    const parts = [
      ...(count("previewed") > 0 ? [`it would run ${acts(count("previewed"))}; nothing was kept there`] : []),
      ...(count("applied") > 0 ? [`it ran ${acts(count("applied"))}`] : []),
      ...(count("suggested") > 0 ? [`it suggested ${acts(count("suggested"))} for a person there to approve`] : []),
      ...(count("refused") > 0 ? [`${acts(count("refused"))} ${count("refused") === 1 ? "was" : "were"} refused there`] : []),
      ...(count("unknown") > 0 ? [`${acts(count("unknown"))} did not answer in time and may have been made there`] : []),
    ];
    return parts.length > 0 ? [`In ${where} ${parts.join("; ")}.`] : [];
  });
}

/** RUN ONE WORKFLOW ONCE, and keep the run in the host's log. */
export async function runWorkflow<S extends AnySchema>(options: RunWorkflowOptions<S>): Promise<WorkflowRun> {
  const store = options.store as unknown as Store<AnySchema>;
  // Handed the host, the run judges the links its steps write to the host's records: never from a page's store, which leaves them to its server.
  if (options.host) refuseHostLinksJudgedElsewhere(store, "A workflow run was handed the host");
  const workflows = declaredWorkflows(options.app) ?? {};
  const declared = workflows[options.workflow];
  if (!declared) throw new Error(`The app has no workflow "${options.workflow}"${Object.keys(workflows).length > 0 ? `; it has ${Object.keys(workflows).map((name) => `"${name}"`).join(", ")}` : ""}.`);
  const world = workflowWorldOfApp(options.app);
  const workflow = resolveWorkflow(options.workflow, declared, world);
  // A workflow that says the seat it acts as is that seat, whatever the host hands: never the app's own actor.
  const principal: Principal = workflow.runsAs !== undefined ? workflowSeat(workflow, declared.setBy) : ((options.principal ?? workflowAuthor(workflow)) as Principal);
  if (!isAutomated(principal)) throw new Error("A workflow runs as the app's own actor: an author that says automated: true (a system or agent seat, never a person).");
  const via = options.via ?? (`workflow:${workflow.name}` as never);
  const now = options.now === undefined ? Date.now() : new Date(options.now).getTime();
  const started = new Date(now).toISOString();
  // A run asked to run as if at another moment (`now`) finishes at it too, never at the wall clock's: listed later "as if", it says how long ago it ran on that clock.
  const id = `workflow:${workflow.name}:${started}`.slice(0, 120);
  const trigger = options.trigger ?? { kind: "byHand" as const };
  const specHash = workflowSpecHash(declared);
  const previous = options.log.runs(workflow.name).filter((run) => run.outcome !== "held");
  const lastGood = previous.find((run) => !run.dry && run.outcome !== "failed");
  const cursor = lastGood?.through ?? 0;

  const made = new Set<string>();
  const changed = new Set<string>();
  const archived = new Set<string>();
  const suggested: string[] = [];
  const heldBack: { step: number; why: string }[] = [];
  const notes: string[] = [];
  let skipped = false;
  let refused = false;
  const spends = new Map<number, { calls: number; inputTokens: number; outputTokens: number; costUsd?: number; model?: string }>();
  const far: FarWrite[] = [];
  const published: WorkflowPublished[] = [];
  let told: { told: number; already: number; refused: number; previewed: number; passedBy: number } | undefined;
  const reached = new Map<string, Promise<FarApp | { readonly refused: string }>>();

  // The chain behind a run another workflow's change started: the starting run's own, and it.
  const by = trigger.kind === "made" || trigger.kind === "changed" || trigger.kind === "hostChanged" ? trigger.by : undefined;
  const parent = by ? options.log.runs(by.workflow).find((run) => (by.run === undefined ? true : run.id === by.run)) : undefined;
  const chain: readonly string[] = by ? [...(parent?.chain ?? []), by.workflow] : [];
  const chainLimit = options.chainLimit ?? MOST_CHAIN;

  const spentOf = (): WorkflowSpend => {
    const steps: StepSpend[] = [...spends.entries()].sort(([a], [b]) => a - b).map(([step, one]) => ({ step, ...one }));
    const total = (key: "calls" | "inputTokens" | "outputTokens") => steps.reduce((sum, one) => sum + one[key], 0);
    const costs = steps.filter((one) => one.costUsd !== undefined);
    return { calls: total("calls"), inputTokens: total("inputTokens"), outputTokens: total("outputTokens"), ...(costs.length > 0 ? { costUsd: costs.reduce((sum, one) => sum + one.costUsd!, 0) } : {}), steps };
  };

  let ownerNote: string | undefined;
  const finish = (outcome: WorkflowOutcome, dry: boolean, through: number): WorkflowRun => {
    const run: WorkflowRun = { id, workflow: workflow.name, trigger, started, finished: new Date(options.now === undefined ? Math.max(now, Date.now()) : now).toISOString(), outcome, dry, made: [...made], changed: [...changed], archived: [...archived], suggested, heldBack, through, specHash, notes, ...(ownerNote !== undefined ? { ownerNote } : {}), spent: spentOf(), chain, ...(far.length > 0 ? { far } : {}), ...(published.length > 0 ? { published } : {}), ...(told ? { told: { ...told } as WorkflowTold } : {}) };
    options.log.add(run);
    return run;
  };

  // Started by a chain of workflows past the limit: it does not run, and says why.
  if (chain.length > chainLimit) {
    const titles = [...chain, workflow.name].map((name) => `“${workflows[name]?.title ?? name}”`).join(" → ");
    notes.push(`“${workflow.title}” was started by a chain of ${chain.length} workflow runs, each started by the one before (${titles}), past the limit of ${chainLimit}: it did not run.`);
    return finish("held", true, cursor);
  }

  // Set by somebody who may not set it as it is: it does not run, and only the owner is told why.
  const setBy = declared.setBy;
  // Who set it, as the run judges each change by: none to judge for the declaration's own, which no seat set.
  let setter: { readonly seat: Principal | undefined } | undefined;
  if (options.setter || setBy !== undefined) {
    try {
      setter = { seat: options.setter ? await options.setter(setBy) : setterAsKept(setBy!) };
    } catch (error) {
      // Who set it cannot be told: it does not run, rather than run as nobody judged.
      notes.push(`“${workflow.title}” ${WORKFLOW_SETTER_REFUSED}`);
      ownerNote = `“${workflow.title}” did not run: who last set it could not be told (${said(error)}).`;
      return finish("held", true, cursor);
    }
    const beyond = workflowSetterRefusal(workflow, setter.seat, world.owners);
    if (beyond !== undefined) {
      notes.push(`“${workflow.title}” ${WORKFLOW_SETTER_REFUSED}`);
      ownerNote = beyond;
      return finish("held", true, cursor);
    }
  }
  // Whether a change can link a record of another app at all: where none can, a change is not rehearsed to find one.
  // Only a setter who is not the app's owner is held to what a change links: the owner, the host's system and the declaration's own may link another app.
  const judged = setter !== undefined && setter.seat !== undefined && workflowSetterRefusal({ ...workflow, steps: [] }, setter.seat, world.owners, "*") !== undefined;
  const farLinkable = judged && linksAnotherApp(store.schema);

  // It reaches what the host keeps with no seat to act as: the host would answer the app's own actor as the system.
  const hostKinds = [...new Set([...workflow.when.flatMap((one) => ("hostChanged" in one ? [one.hostChanged] : [])), ...(trigger.kind === "hostChanged" ? [trigger.of] : []), ...workflow.reads, ...workflow.writes])].filter((kind) => world.hosted.has(kind));
  if (hostKinds.length > 0 && workflow.runsAs === undefined) {
    notes.push(`“${workflow.title}” reaches ${hostKinds.map((kind) => world.noun(kind)).join(" and ")}, which the host keeps, and says no seat to act as (runsAs): it did not run.`);
    return finish("held", true, cursor);
  }

  // Paused: a clock or a change starts nothing; a person's Run now is a dry run.
  if (workflow.status === "paused" && trigger.kind !== "byHand") {
    notes.push(`“${workflow.title}” is paused: it did not run.`);
    return finish("held", true, cursor);
  }
  let dry = options.dryRun === true;
  if (workflow.status === "paused") {
    dry = true;
    notes.push(`“${workflow.title}” is paused: run by hand, it is a dry run and nothing was kept.`);
  } else if (!dry && previous[0]?.specHash !== specHash) {
    dry = true;
    notes.push("First run after a change: nothing was kept. The next run keeps what it does.");
  } else if (dry) notes.push("A dry run: nothing was kept.");

  const asked = dry ? undefined : askedOf({ store, principal, run: id, workflow: { name: workflow.name, title: workflow.title }, via });
  const follows = policiesOf(store.graph as never, store.schema, declared.follows);
  const since = store.log.all().filter((op) => op.seq >= cursor);
  const through = headOf(store);
  const seen = store.seenBy(principal);

  // What the host said changed, read as the run's seat: a record the host or the sight keeps from it is not read.
  const fromHost = new Map<string, readonly AnyGraphNode[]>();
  // Only a workflow that starts on that kind's change, as the seat it says: never the app's own actor, which the host would answer as the system.
  if (trigger.kind === "hostChanged" && world.hosted.has(trigger.of) && workflow.runsAs !== undefined && workflow.when.some((one) => "hostChanged" in one && one.hostChanged === trigger.of)) {
    if (!options.host) notes.push(`The host was not handed to this run, so the ${world.noun(trigger.of)} records it said changed were not read.`);
    else {
      const parts = await options.host.door.readWindow(options.host, store, principal, { kind: trigger.of, ...(trigger.records.length > 0 ? { ids: trigger.records } : {}) });
      for (const part of parts) {
        if (part.unreached) notes.push(part.unreached);
        fromHost.set(part.kind, part.records.map((record) => hostNodeOf(part.kind, record) as AnyGraphNode));
      }
    }
  }
  let asking = 0;
  const toldFailed = new Set<number>();

  /** What a change's primitives made, changed and set aside, counted on the run. */
  const count = (primitives: readonly Primitive[]) => {
    for (const primitive of primitives) {
      if (primitive.op === "add-node") made.add(primitive.node.id);
      else if (primitive.op === "patch-node" || primitive.op === "splice-text") {
        if (primitive.op === "patch-node" && primitive.after[ARCHIVED] === true) archived.add(primitive.id);
        else if (!made.has(primitive.id)) changed.add(primitive.id);
      }
    }
  };

  /** Why a change that writes these may not be made by this workflow as it is set: a record of another app it links, judged as a reach its setter must be allowed; undefined where it may. */
  const beyondItsSetter = (primitives: readonly Primitive[]): string | undefined => {
    const reach = reachedByWrites(store.schema, primitives, (id) => store.graph.getNode(id)?.kind as string | undefined);
    if (!judged) return undefined;
    if (reach.unjudged) return `“${workflow.title}” would link a record in another app that could not be told, so it was not linked.`;
    for (const address of new Set(reach.records.map((ref) => ref.address))) {
      const why = workflowSetterRefusal(workflow, setter!.seat, world.owners, address);
      if (why !== undefined) return why;
    }
    return undefined;
  };

  let outcome: WorkflowOutcome | undefined;
  try {
    for (const [index, step] of workflow.steps.entries()) {
      const runner = stepRunnerOf(step);
      const approve = (step as { approve?: typeof workflow.approve }).approve ?? workflow.approve;
      const at = `Step ${index + 1}`;
      if (!runner) {
        skipped = true;
        heldBack.push({ step: index, why: `${at} is no kind of step this build runs.` });
        continue;
      }
      const context: StepContext = {
        app: options.app as never,
        store,
        seen,
        workflow: { name: workflow.name, title: workflow.title },
        index,
        run: id,
        principal,
        now,
        today: dayIn(now, (options.app.brand as { timeZone?: string } | undefined)?.timeZone ?? store.appTimeZone ?? "UTC"),
        dry,
        approve,
        trigger,
        ...(options.ai ? { ai: options.ai } : {}),
        follows,
        since,
        reached: through,
        change(change: StepChange): ChangeOutcome {
          const lineage = {
            basis: change.basis.slice(0, 500),
            run: id,
            actor: `workflow:${workflow.name}`.slice(0, 120),
            ...(change.confidence !== undefined ? { confidence: change.confidence } : {}),
            ...(change.model ? { model: change.model.slice(0, 120) } : {}),
            ...(change.key ? { key: change.key } : {}),
          } as Lineage;
          const calls: MutationCall[] = [...change.calls];
          try {
            // What it links in another app, read off what it would write as it stands now, and judged against who set the workflow.
            const rehearsed = dry || farLinkable ? store.previewAll(calls, { author: principal, lineage, via, at: now }) : undefined;
            if (rehearsed && farLinkable) {
              const beyond = beyondItsSetter(rehearsed.primitives);
              if (beyond !== undefined) {
                refused = true;
                ownerNote ??= beyond;
                heldBack.push({ step: index, why: `${at}: “${workflow.title}” ${WORKFLOW_SETTER_REFUSED}` });
                return { as: "refused", error: WORKFLOW_SETTER_REFUSED };
              }
            }
            if (dry) {
              count(rehearsed!.primitives);
              return { as: "previewed", ops: rehearsed!.ops };
            }
            const route = change.ask ? "ask" : change.apply || approve === "apply" ? "act" : approve === "ask" ? "ask" : routeOf(change.confidence ?? 1, change.severity ?? "categorize");
            if (route === "drop") return { as: "dropped" };
            if (route === "ask") {
              if ((approve === "ask" || change.ask) && asked) {
                const held = asked.add(change);
                if (held.as === "suggested" && held.op) suggested.push(held.op);
                return held;
              }
              const op = suggest(store, calls, { author: principal, lineage, via });
              if (op) suggested.push(op.id);
              return { as: "suggested", ...(op ? { op: op.id } : {}) };
            }
            // At the run's own instant, which its `$today` and `$now` read: an act a step makes stamps the day the run is on, however long the run takes (Graview HQ feature:f-held-day-everywhere).
            const result = store.applyAll(calls, { author: principal, lineage, via, at: now });
            count(result.primitives);
            return { as: "applied", ops: result.ops };
          } catch (error) {
            refused = true;
            heldBack.push({ step: index, why: `${at}: ${said(error)}` });
            return { as: "refused", error: said(error) };
          }
        },
        holdBack: (why) => void heldBack.push({ step: index, why: `${at}: ${why}` }),
        note: (words) => void notes.push(words),
        skipped(why) {
          skipped = true;
          heldBack.push({ step: index, why: `${at}: ${why}` });
        },
        otherApp(address) {
          const hook = options.farApps;
          if (!hook) return Promise.resolve({ refused: `this host does not let workflows reach other apps, so it could not reach ${address}` });
          const asked = reached.get(`${index}|${address}`);
          if (asked) return asked;
          const origin: FarOrigin = { workflow: workflow.name, title: workflow.title, run: id, step: index, author: principal, dry };
          const reaching = (async () => {
            try {
              const app = await hook.otherApp(address, origin);
              const unreached = { refused: `this host does not let “${workflow.title}” reach ${address}` };
              // An answer that is no app and no refusal (a string, `true`) is the framework's refusal, never a thrown message shown to a person.
              if (!app || typeof app !== "object" || Array.isArray(app)) return unreached;
              if (!("refused" in app)) return app;
              // The host's own sentence, said as the step's reason on one line (`hostSentence`); one that says nothing is the framework's.
              const words = hostSentence(app.refused);
              return words ? { refused: words } : unreached;
            } catch (error) {
              return { refused: `${address} could not be reached: ${said(error)}` };
            }
          })();
          reached.set(`${index}|${address}`, reaching);
          return reaching;
        },
        async changeFar(change: FarStepChange) {
          const lineage = {
            basis: change.basis.slice(0, 500),
            run: id,
            actor: `workflow:${workflow.name}`.slice(0, 120),
            ...(change.confidence !== undefined ? { confidence: change.confidence } : {}),
            ...(change.model ? { model: change.model.slice(0, 120) } : {}),
            ...(change.key ? { key: change.key } : {}),
          } as Lineage;
          // Routed as a change here is: a dry run previews; "ask" and an unsure "suggest" go to that app's own Suggested tray.
          const route = dry ? "preview" : approve === "apply" ? "apply" : approve === "ask" ? "suggest" : ({ act: "apply", ask: "suggest", drop: "drop" } as const)[routeOf(change.confidence ?? 1, change.severity ?? "categorize")];
          if (route === "drop") return { as: "dropped" as const };
          const origin: FarOrigin = { workflow: workflow.name, title: workflow.title, run: id, step: index, author: principal, dry };
          let answer: FarActAnswer;
          try {
            // The change here it answers: the record's last write, or this run's window, which a retry of it reads again.
            answer = await change.app.act({ act: change.act, args: change.args, as: route, author: principal, lineage, origin, source: change.source ?? `since:${cursor}` });
          } catch (error) {
            answer = { as: "refused", error: said(error) };
          }
          if (answer.as === "unchanged") return answer;
          const name = change.app.shape.name;
          if (answer.as === "refused") {
            refused = true;
            heldBack.push({ step: index, why: `${at}: ${name ? `${name} (${change.address})` : change.address} refused “${change.act}”: ${answer.error}` });
          }
          if (answer.as === "unknown") {
            refused = true;
            heldBack.push({ step: index, why: `${at}: ${name ? `${name} (${change.address})` : change.address} did not say whether it made “${change.act}”: ${answer.error}` });
          }
          far.push({
            step: index,
            app: change.address,
            ...(name ? { name } : {}),
            act: change.act,
            args: change.args,
            as: answer.as,
            ...(answer.as === "applied" || answer.as === "previewed" ? { ...(answer.made ? { made: [...answer.made] } : {}), ...(answer.changed ? { changed: [...answer.changed] } : {}) } : {}),
            ...(answer.as !== "refused" && answer.as !== "unknown" && answer.op ? { op: answer.op } : {}),
            ...(answer.as === "refused" || answer.as === "unknown" ? { error: answer.error } : {}),
            ...(change.key ? { key: change.key } : {}),
          });
          return answer;
        },
        hostRecords: (kind) => fromHost.get(kind),
        async changeHost({ call, basis }): Promise<ChangeOutcome> {
          const act = store.declaredAct(call.name) as { readonly title?: string; readonly subject?: { readonly arg: string } } | undefined;
          const title = act?.title ?? call.name;
          const subjectArg = act?.subject?.arg;
          const subject = subjectArg !== undefined && typeof call.args?.[subjectArg] === "string" ? (call.args[subjectArg] as string) : undefined;
          if (!options.host) {
            skipped = true;
            heldBack.push({ step: index, why: `${at}: the host was not handed to this run, so “${title}” was not asked of it.` });
            return { as: "dropped" };
          }
          if (dry) {
            notes.push(`${at}: it would ask ${options.host.name} to “${title}”${basis ? ` (${basis})` : ""}; nothing was asked.`);
            if (subject) changed.add(subject);
            return { as: "previewed", ops: [] };
          }
          // The host's act changes what the app cannot take back: asked only where the step's changes apply.
          if (approve !== "apply") {
            heldBack.push({ step: index, why: `${at}: “${title}” is the host's act, asked only when the step's changes apply (approve: "apply"), never suggested.` });
            return { as: "dropped" };
          }
          // Noted before the host answers: a change it says meanwhile is this run's own.
          if (subject) noteHostAsk(options.log, workflow.name, subject, now);
          try {
            asking += 1;
            // Kept under the run's lineage, so Activity says it with the run.
            const lineage = { basis: basis.slice(0, 500), run: id, actor: `workflow:${workflow.name}`.slice(0, 120) } as Lineage;
            const done = await options.host.door.act(options.host, store, principal, call, { requestId: `${id}:${index}:${asking}`, via, land: (op, batch) => store.append([{ ...op, lineage }], batch ? { batch } : {}) });
            for (const one of done.changed) for (const changedId of one.ids ?? []) {
              changed.add(changedId);
              noteHostAsk(options.log, workflow.name, changedId, now);
            }
            return { as: "applied", ops: done.ops };
          } catch (error) {
            refused = true;
            heldBack.push({ step: index, why: `${at}: ${said(error)}` });
            return { as: "refused", error: said(error) };
          }
        },
        published: (what) => void published.push({ step: index, ...what }),
        tells: options.tell !== undefined,
        async tell(ask): Promise<NudgeAnswer> {
          if (dry || !options.tell) return "refused";
          try {
            const answer = await options.tell(ask);
            return answer === "told" || answer === "already" ? answer : "refused";
          } catch (error) {
            // A host that fails is not one that declined: the run is partial for it.
            refused = true;
            if (!toldFailed.has(index)) {
              toldFailed.add(index);
              notes.push(`${at}: the host failed to tell a person: ${said(error)}`);
            }
            return "refused";
          }
        },
        async member(person) {
          if (!options.member) return person.principal;
          try {
            return (await options.member(person)) ?? undefined;
          } catch {
            return undefined;
          }
        },
        told(counts) {
          told ??= { told: 0, already: 0, refused: 0, previewed: 0, passedBy: 0 };
          for (const key of ["told", "already", "refused", "previewed", "passedBy"] as const) told[key] += counts[key] ?? 0;
        },
        spent(usage: SpendSaid) {
          const one = spends.get(index) ?? { calls: 0, inputTokens: 0, outputTokens: 0 };
          const count = (value: number | undefined) => (value !== undefined && Number.isFinite(value) && value > 0 ? value : 0);
          one.calls += usage.calls === undefined ? 1 : count(usage.calls);
          one.inputTokens += count(usage.inputTokens);
          one.outputTokens += count(usage.outputTokens);
          if (usage.costUsd !== undefined && Number.isFinite(usage.costUsd)) one.costUsd = (one.costUsd ?? 0) + usage.costUsd;
          if (usage.model) one.model = usage.model.slice(0, 120);
          spends.set(index, one);
        },
      };
      await runner.run(step as never, context);
    }
  } catch (error) {
    notes.push(`It stopped on a failure: ${said(error)}. What it kept before stands, and running it again is safe.`);
    outcome = "failed";
  }
  const closed = asked?.close();
  if (closed) suggested.push(closed);

  notes.push(...farNotes(far));
  if (!outcome) {
    const didSomething = made.size + changed.size + archived.size + suggested.length + far.filter((one) => one.as !== "refused").length + published.filter((one) => one.as !== "suggested").length + (told ? told.told + told.previewed : 0) > 0;
    outcome = skipped || refused ? "partial" : didSomething ? "ok" : "nothing-new";
    if (outcome === "nothing-new") notes.push("Nothing new: everything it would do was done already.");
  }
  // A dry run reads nothing for good; a failed one is retried from the same place.
  return finish(outcome, dry, dry || outcome === "failed" ? cursor : through);
}
