import type { AnyGraphNode, AnySchema, Author, GraviewApp, Lineage, LinkedRecord, MutationCall, Operation, Principal, Store, Via } from "@graview/core";
import type { HostBinding } from "@graview/core/host";
import type { FarAppShape, WorkflowApproval, WorkflowOrigin, WorkflowPolicy, WorkflowSetter, WorkflowStep } from "@graview/core/workflows";
import type { HostAi } from "../ai.js";
import type { Severity } from "../tidy/policy.js";

/*
 * A WORKFLOW'S RUN, AND THE LOG A HOST KEEPS OF THEM (Roadmap
 * f-job-idempotency). The framework never writes a run into the graph:
 * what a run changed is in the op log, every op under `lineage.run`, and
 * the run itself — when, why, what came of it, how far it read — is the
 * host's to keep (`WorkflowLog`), in a table, a file or memory.
 */

/** What became of a run as a whole. */
export type WorkflowOutcome =
  /** It did what it was declared to. */
  | "ok"
  /** It ran and there was nothing new to do. */
  | "nothing-new"
  /** Some of it did not run — a step skipped (no model lent), or refused — and the rest did. */
  | "partial"
  /** It did not run: paused, or held back as a whole. */
  | "held"
  /** It stopped on a failure; what it kept before the failure stands, and a rerun is safe. */
  | "failed";

/** What started a run. */
export type WorkflowRunTrigger =
  | { readonly kind: "schedule"; readonly at: string }
  /** `by`: another workflow's run made the change (`FiredTrigger.by` from `triggeredBy`); the run carries its chain. */
  | { readonly kind: "made" | "changed"; readonly records: readonly string[]; readonly by?: WorkflowOrigin }
  | { readonly kind: "synced"; readonly connection: string }
  /** The host said records of `of`, a kind it keeps, changed (`records`, or the kind's whole window when none are named); `by` as for a change here. */
  | { readonly kind: "hostChanged"; readonly of: string; readonly records: readonly string[]; readonly by?: WorkflowOrigin }
  | { readonly kind: "byHand"; readonly who?: string };

/** What one step's model calls spent. */
export interface StepSpend {
  /** The step's place in the workflow. */
  readonly step: number;
  /** Requests sent to a model. */
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** Dollars, when the model's reply or the host's price said. */
  readonly costUsd?: number;
  /** The model it asked. */
  readonly model?: string;
}

/** What a run's model steps spent: the totals, and each step that asked a model. All zero when none did. */
export interface WorkflowSpend {
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd?: number;
  readonly steps: readonly StepSpend[];
}

/** The most runs a chain of workflows waking each other goes to before a run is held: `RunWorkflowOptions.chainLimit` when unsaid. */
export const MOST_CHAIN = 3;

/** One run, as a host keeps it. */
export interface WorkflowRun {
  /** `workflow:<name>:<started>`: on every op the run made, as `lineage.run`. */
  readonly id: string;
  readonly workflow: string;
  readonly trigger: WorkflowRunTrigger;
  readonly started: string;
  readonly finished: string;
  readonly outcome: WorkflowOutcome;
  /** Nothing was kept: a dry run says what it would have done. */
  readonly dry: boolean;
  readonly made: readonly string[];
  readonly changed: readonly string[];
  readonly archived: readonly string[];
  /** The ops that hold what it suggested. */
  readonly suggested: readonly string[];
  /** What it held back, by step (its index), and why, in words. */
  readonly heldBack: readonly { readonly step: number; readonly why: string }[];
  /** How far it read the log: every op before this seq. The next run reads from here (`StepContext.since`); a dry or failed run leaves it where the last good run had it. */
  readonly through: number;
  /** A hash of the workflow as declared when it ran: the first run after a change is a dry run. */
  readonly specHash: string;
  /** What it says, in sentences, in order. */
  readonly notes: readonly string[];
  /** Why it did not run, in the words only the app's owner is shown: kept in the host's log with the run, which a host lists to everybody else without it. */
  readonly ownerNote?: string;
  /** What its model steps spent — calls and tokens, by step and in all — so a host meters a run from the run alone. */
  readonly spent: WorkflowSpend;
  /**
   * The workflows whose runs started this one, the first first: empty for
   * a run a clock, a person, a connection or a person's change started.
   * Its length is the run's depth; past the runner's `chainLimit` the run
   * is held and says so.
   */
  readonly chain: readonly string[];
  /**
   * WHAT IT DID, OR WOULD DO, IN OTHER APPS (Roadmap
   * f-workflow-steps-in-another-app): each act it ran there through the
   * host's `FarApps` — previewed in a dry run, applied, suggested there, or
   * refused there — naming the app. Absent when no step reached one.
   */
  readonly far?: readonly FarWrite[];
  /**
   * WHAT IT PUBLISHED, OR WOULD PUBLISH (Roadmap f-workflow-step-publishes):
   * each publish step's publish — how many changes, the seqs they span and
   * how far readers are served — previewed in a dry run, published, or put
   * to a person. Absent when no step published.
   */
  readonly published?: readonly WorkflowPublished[];
  /**
   * WHOM ITS NUDGES TOLD, OR WOULD TELL (Graview HQ
   * feature:f-workflow-nudge-step), counted over every nudge step: told
   * by the host, told already (the host had the key), refused by the host,
   * previewed (a dry run, or a step that does not apply), and passed by — a
   * person who may not see the record, whom the run's seat may not see, or
   * whom the host says is no member. Absent when no nudge step picked a record.
   */
  readonly told?: WorkflowTold;
}

/** What a run's nudges came to, person by person. */
export interface WorkflowTold {
  readonly told: number;
  readonly already: number;
  readonly refused: number;
  readonly previewed: number;
  readonly passedBy: number;
}

/** A person a nudge would tell: their record of the people kind, the seat they are judged as, and whether an account is bound to the record. */
export interface NudgePerson {
  /** The record of the people kind. */
  readonly record: string;
  /**
   * The seat the person is: the account bound to the record (`bindPerson`)
   * — with its profile, for a profile under an account — or, where none is
   * bound, the record's own id. Handed to `member` with no roles; in an ask,
   * as `member` answered it.
   */
  readonly principal: Principal;
  /** An account is bound to the record. */
  readonly bound: boolean;
}

/**
 * ONE NUDGE, AS THE RUN ASKS THE HOST TO TELL IT (Graview HQ
 * feature:f-workflow-nudge-step): which workflow, run and step, the record
 * it is about, the person, the owner's words, the run's day on the app's
 * clock, and a key that is the same for that workflow, step, record,
 * person and day — `{workflow}:{step}:{record}:{person}:{today}`, each part
 * URI-encoded so an id's colons never run two parts together. A host that
 * has told a key answers "already". `says` is the owner's plain text,
 * trimmed and at most `MOST_NUDGE_SAYS` characters: a host escapes it
 * wherever it is drawn, and never reads it as markup.
 */
export interface NudgeAsk {
  readonly workflow: string;
  readonly title: string;
  /** The run's id, `workflow:<name>:<started>`. */
  readonly run: string;
  readonly step: number;
  /** The record it is about, and its kind. */
  readonly kind: string;
  readonly record: string;
  readonly person: NudgePerson;
  readonly says: string;
  readonly today: string;
  readonly key: string;
}

/** What a host says became of a nudge: told now, told already under its key, or refused (not a member, turned off, undeliverable). */
export type NudgeAnswer = "told" | "already" | "refused";

/** One publish a run made, or would make: which step, how many changes and the seqs they span, through what, and what became of it. */
export interface WorkflowPublished {
  readonly step: number;
  /** Changes that stand (batches not undone) it publishes. */
  readonly changes: number;
  /** The first and last seq among them. */
  readonly from: number;
  readonly to: number;
  /** Readers are served every op before this seq once it stands; absent when suggested, where a person's yes decides it. */
  readonly through?: number;
  /** Previewed (a dry run: nothing published), published, or suggested for a person to approve. */
  readonly as: "previewed" | "published" | "suggested";
}

/** One act a run ran, or would run, in another app: which step, which app, which act with what, and what became of it there. */
export interface FarWrite {
  readonly step: number;
  /** The other app's address, as the step names it: `@self/graview-public`. */
  readonly app: string;
  /** What that app is called, as its host says it. */
  readonly name?: string;
  readonly act: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** Previewed (a dry run: nothing kept there), applied there, put in that app's Suggested tray, refused there in its words, or unknown: it did not answer in time, and may have been made there. */
  readonly as: "previewed" | "applied" | "suggested" | "refused" | "unknown";
  /** The records it made and changed there, as that app's host says them. */
  readonly made?: readonly string[];
  readonly changed?: readonly string[];
  /** The op that holds it there, applied or suggested, where that host says it. */
  readonly op?: string;
  /** Why that app refused it, in its words; or, unknown, why nobody can say. */
  readonly error?: string;
  /** The step's stable key for it (an act step's `key`), as that app was handed it on the lineage. */
  readonly key?: string;
}

/** Which run reaches another app: the workflow, its run and step, and the actor it runs as — what a host grants by, and keeps the far change under. */
export interface FarOrigin {
  readonly workflow: string;
  readonly title: string;
  /** The run's id, `workflow:<name>:<started>`: `lineage.run` on everything it changes there too. */
  readonly run: string;
  readonly step: number;
  /** The workflow's own actor: an automated system author, `workflow:<name>`. */
  readonly author: Author;
  /** A dry run: the app is only asked to preview. */
  readonly dry: boolean;
}

/**
 * ONE ACT RUN IN ANOTHER APP, as the run hands it to that app's host. The
 * host runs it there AS `author` — the workflow's own actor, under whatever
 * grant the host keeps for it — with `lineage` on the op it makes, so that
 * app's Activity says it, and `workflowOrigin` reads it, as from this
 * workflow's run. Never written into that app's store by the runner.
 */
export interface FarActCall {
  readonly act: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** "preview": say what it would do and keep nothing (a dry run); "apply": make it; "suggest": put it in that app's Suggested tray for a person there. */
  readonly as: "preview" | "apply" | "suggest";
  readonly author: Author;
  /** `basis`, `run`, `actor` (`workflow:<name>`), and `confidence`, `model` and `key` where the step says them. */
  readonly lineage: Lineage;
  readonly origin: FarOrigin;
  /**
   * THE CHANGE HERE THIS ACT ANSWERS: the id of the last op that wrote the
   * record the step runs over, or the window of ops the run reads
   * (`since:<seq>`). A retry of the same run answers the same change; a
   * later change, even one setting a value back, is another. A host keys
   * the far act by it with the step's key, so each change is made there once.
   */
  readonly source?: string;
}

/**
 * What another app's host says became of a far act: made or previewed (and
 * what it made and changed), suggested, nothing to change, refused in that
 * app's words — or unknown: it did not answer in time, and the act may
 * still be made there (it carried a key, so it is made at most once). A run
 * never takes unknown for refused.
 */
export type FarActAnswer =
  | { readonly as: "applied" | "previewed"; readonly made?: readonly string[]; readonly changed?: readonly string[]; readonly op?: string }
  | { readonly as: "suggested"; readonly op?: string }
  | { readonly as: "unchanged" }
  | { readonly as: "refused"; readonly error: string }
  | { readonly as: "unknown"; readonly error: string };

/** Another app, as a workflow's run reaches it through its host. */
export interface FarApp {
  /** What the host says of it: its name, its kinds, its acts with their input schemas — the agent step's tool surface for its acts. */
  readonly shape: FarAppShape;
  /** Records of one of its kinds as the run's actor may see them there: at most `limit`; denied when it may not read that app. */
  read(kind: string, options: { readonly limit: number }): Promise<readonly LinkedRecord[] | { readonly denied: true }>;
  /** Run one act there (or preview it, or suggest it), as `call.author`, with `call.lineage` on what it makes. A throw is taken as refused. */
  act(call: FarActCall): Promise<FarActAnswer>;
}

/**
 * THE HOST'S HOOK FOR A WORKFLOW THAT REACHES ANOTHER APP (Roadmap
 * f-workflow-steps-in-another-app): the app at an address, as this run's
 * actor reaches it, or undefined when this host does not let this
 * workflow reach that app. Handed to `runWorkflow` as `farApps`; without
 * it a step that names another app's kind or act is refused, in words.
 * `farAppsOver` is this host over stores it holds in memory.
 *
 * A HOST REFUSES IN ITS OWN WORDS by answering `{ refused: sentence }`
 * ("The owner of this workflow's app may not change Graview Public."):
 * the step is skipped and the run says that sentence, before it reads or
 * runs anything there. `undefined` is refused in the framework's words; an
 * app whose `shape.acts` lacks the act a step names is said to have no
 * such act.
 */
export interface FarApps {
  otherApp(address: string, origin: FarOrigin): FarReached | undefined | Promise<FarReached | undefined>;
}

/** What a host answers for an app a step names: the app, or its own sentence for why this run may not reach it. */
export type FarReached = FarApp | { readonly refused: string };

/** One change a step would make in another app, before what `approve` makes of it. */
export interface FarStepChange {
  /** The other app's address, and the app as the run reached it (`StepContext.otherApp`). */
  readonly address: string;
  readonly app: FarApp;
  readonly act: string;
  readonly args: Readonly<Record<string, unknown>>;
  readonly basis: string;
  readonly confidence?: number;
  readonly severity?: Severity;
  readonly model?: string;
  readonly key?: string;
  /** The change here this act answers (`FarActCall.source`): the last op that wrote the record it runs over. Unsaid, the run's window. */
  readonly source?: string;
}

/** The host's log of runs: the last of a workflow's, all of them newest first, and keeping one. */
export interface WorkflowLog {
  last(name: string): WorkflowRun | undefined;
  add(run: WorkflowRun): void;
  runs(name: string, limit?: number): readonly WorkflowRun[];
}

export interface RunWorkflowOptions<S extends AnySchema = AnySchema> {
  /** The app: its declaration says the workflow; its brand the clock. */
  readonly app: GraviewApp<S>;
  /** The store that keeps the log — a server's, for a hosted app. */
  readonly store: Store<S>;
  /** Which workflow, by name. */
  readonly workflow: string;
  /** The run's moment. Now when unsaid. */
  readonly now?: Date | string | number;
  /** What started it. By hand when unsaid. */
  readonly trigger?: WorkflowRunTrigger;
  /** Keep nothing; say what it would do. A run by hand of a paused workflow, and the first run after a change, are dry whatever this says. */
  readonly dryRun?: boolean;
  /** Where the runs are kept. */
  readonly log: WorkflowLog;
  /** The host's AI, for an agent step: its `complete` proposes. Without one an agent step is skipped. */
  readonly ai?: HostAi;
  /**
   * Who runs, for a workflow that says no `runsAs`: an automated system
   * author, `workflow:<name>` named by its title, when unsaid. A workflow
   * that says `runsAs` is always that seat (`workflowSeat`), whatever this says.
   */
  readonly principal?: Author;
  /**
   * THE HOST, for a workflow that reaches a kind it keeps (Graview HQ
   * feature:f-host-backed-kinds): `bindKindHost`'s binding for this app. A
   * `hostChanged` run reads the records the host named through it as the
   * run's seat, and an act step asks the host's own acts through it. Without
   * it, such a step is skipped and the run says so.
   */
  readonly host?: HostBinding;
  /** What its changes come through, as the log records it. `workflow:<name>` when unsaid. */
  readonly via?: Via;
  /** How deep a chain of workflows started by each other's changes may go before a run is held (`MOST_CHAIN`, 3, when unsaid). */
  readonly chainLimit?: number;
  /** The host's way into other apps, for a step that names another app's kind or act (`@<address>/<name>`). Without it such a step is refused, in words. */
  readonly farApps?: FarApps;
  /**
   * THE HOST TELLS A PERSON (Graview HQ feature:f-workflow-nudge-step): a
   * nudge step's door. The run asks it only for a person who may see the
   * record, never in a dry run, and only where the step's changes apply; a
   * throw, or an answer that is none of the three, is taken as refused.
   * Without it a nudge step is skipped and the run says so.
   */
  readonly tell?: (ask: NudgeAsk) => Promise<NudgeAnswer> | NudgeAnswer;
  /**
   * WHO A PERSON A NUDGE WOULD TELL IS NOW: the member the host knows for
   * their seat, with their roles, or undefined for one who is not a member,
   * who is told nothing. The run judges whether they may see the record as
   * this seat. Unsaid, a person is judged as their seat holding no roles,
   * so in an app whose sights go by role nobody is told: a host that tells
   * says this.
   */
  readonly member?: (person: NudgePerson) => Principal | undefined | Promise<Principal | undefined>;
  /**
   * WHO SET THE WORKFLOW IS NOW: the member the host knows for the seat
   * the workflow says set it last (`setBy`), with their roles as they are
   * now, or undefined for one who is no longer a member; asked with
   * undefined for a workflow that says no setter, the declaration's own,
   * which a host answers with its owner (answered undefined, every such
   * workflow is held as set by nobody). The run goes ahead only where that
   * seat may set the workflow as it is (`workflowSetterRefusal`). Unsaid, a
   * workflow that says its setter is judged by the roles kept with it, and
   * one that says none runs as before.
   */
  readonly setter?: (setBy: WorkflowSetter | undefined) => Principal | undefined | Promise<Principal | undefined>;
}

/** One change a step would make, before what `approve` makes of it. */
export interface StepChange {
  readonly calls: readonly MutationCall[];
  /** Why, in words: on the lineage. */
  readonly basis: string;
  /** How sure: 1 for a deterministic step. */
  readonly confidence?: number;
  /** How much it would undo, for `suggest`'s routing. "categorize" when unsaid. */
  readonly severity?: Severity;
  /** The model that proposed it. */
  readonly model?: string;
  /** The stable key of what it makes (an act step's `key`), kept on the lineage. */
  readonly key?: string;
  /** It waits for a person whatever `approve` says: a label a host shows the public (a classify step's `confirm`). */
  readonly ask?: boolean;
  /** It is made whatever `approve` says, unless `ask`: a judgment sure enough for its option's `applyAt`. */
  readonly apply?: boolean;
}

/** What a step tells the run a model call spent: `calls` 1 when unsaid. */
export interface SpendSaid {
  readonly calls?: number;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly costUsd?: number;
  readonly model?: string;
}

/** What `StepContext.change` did with one change. */
export type ChangeOutcome =
  | { readonly as: "applied"; readonly ops: readonly Operation[] }
  | { readonly as: "previewed"; readonly ops: readonly Operation[] }
  | { readonly as: "suggested"; readonly op?: string }
  | { readonly as: "dropped" | "unchanged" }
  | { readonly as: "refused"; readonly error: string };

/** What a step runner is handed: the store, the run, and the one door every change goes through. */
export interface StepContext<S extends AnySchema = AnySchema> {
  readonly app: GraviewApp<S>;
  /** The store, whole; read it as the run's principal sees it with `seen`. */
  readonly store: Store<AnySchema>;
  /** The store as the run's principal sees it. */
  readonly seen: Store<AnySchema>;
  readonly workflow: { readonly name: string; readonly title: string };
  /** The step's place in the workflow. */
  readonly index: number;
  readonly run: string;
  readonly principal: Author;
  readonly now: number;
  /** The run's day on the app's clock: what `$today` reads. */
  readonly today: string;
  readonly dry: boolean;
  /** What this step's changes become: its own word, else the workflow's, else the default. */
  readonly approve: WorkflowApproval;
  readonly trigger: WorkflowRunTrigger;
  readonly ai?: HostAi;
  /** The policy records the workflow follows (`follows`), read once for the run; none when it follows none. */
  readonly follows: readonly WorkflowPolicy[];
  /** The ops from the last good run's `through` on: what was made and changed since it. */
  readonly since: readonly Operation[];
  /** The seq the run read up to as it began: every op before it (the run's own `through`). */
  readonly reached: number;
  /**
   * THE ONE DOOR: a change made, previewed (a dry run), suggested or let
   * go by `approve` and its confidence, with the run's lineage, and what it
   * made, changed and set aside counted on the run.
   */
  change(change: StepChange): ChangeOutcome;
  /** Hold something back, said in words. */
  holdBack(why: string): void;
  /** Say something on the run. */
  note(said: string): void;
  /** The step did not run, and the run is `partial` for it. */
  skipped(why: string): void;
  /**
   * THE HOST'S RECORDS THIS RUN READ (Graview HQ feature:f-host-backed-kinds):
   * those of `kind` the host said changed, as the run's seat is served them;
   * undefined where the run read none of that kind (it was not started by
   * the host's change to it, or no host was handed).
   */
  hostRecords(kind: string): readonly AnyGraphNode[] | undefined;
  /**
   * THE DOOR TO THE HOST: one of its acts, asked as the run's seat
   * (`actOnHost`) — said and not asked in a dry run, held back unless the
   * step's changes apply (a host's act is never suggested), and refused in
   * the host's words.
   */
  changeHost(change: { readonly call: MutationCall; readonly basis: string }): Promise<ChangeOutcome>;
  /** What this step published, or would publish, kept on the run's `published` and said in its notes. */
  published(what: Omit<WorkflowPublished, "step">): void;
  /** What a model call of this step spent, counted on the run's `spent`. */
  spent(usage: SpendSaid): void;
  /** Another app, reached through the host's `FarApps` as the run's actor — or why it cannot be, in words. Asked once a run for each app. */
  otherApp(address: string): Promise<FarApp | { readonly refused: string }>;
  /**
   * THE DOOR TO ANOTHER APP: an act run there through its host — previewed
   * in a dry run; else made, suggested there or let go by `approve` and the
   * confidence, as `change` routes one here — with the run's lineage, and
   * kept on the run's `far`.
   */
  changeFar(change: FarStepChange): Promise<FarActAnswer | { readonly as: "dropped" }>;
  /** The host tells people (`RunWorkflowOptions.tell`). */
  readonly tells: boolean;
  /**
   * THE DOOR TO A PERSON: the host's `tell`, its answer read as one of its
   * three (a throw, or anything else, refused, with the error said once a
   * step). Never asked in a dry run: a runner previews then.
   */
  tell(ask: NudgeAsk): Promise<NudgeAnswer>;
  /** Who a person is now, as the host's `member` says; the person's own seat, with no roles, where it says nothing. */
  member(person: NudgePerson): Promise<Principal | undefined>;
  /** What this step's nudges came to, counted on the run's `told`. */
  told(counts: Partial<WorkflowTold>): void;
}

/** One kind of step, run: keyed as `STEP_KINDS` is. */
export interface StepRunner<Step extends WorkflowStep = WorkflowStep> {
  readonly key: string;
  run(step: Step, context: StepContext): Promise<void>;
}
