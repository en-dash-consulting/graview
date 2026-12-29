/**
 * WORKFLOWS: WHAT THE APP DOES ON ITS OWN, AND WHEN (Roadmap f-jobs-declared).
 *
 *   workflows: {
 *     "next-weeks-events": {
 *       title: "Fill out next week's events",
 *       when: [{ every: "sunday 18:00" }, { made: "grocery-list" }],
 *       steps: [{ act: "add-event", over: { kind: "routine", where: "active" }, args: { name: { expr: "name" } }, key: "{id}" }],
 *     },
 *   }
 *
 * A workflow is the app's own actor given a schedule and a list of steps,
 * in the declaration: run on a clock (`every`, `cron`, said in the brand's
 * time zone), when a record of a kind is made or changed, when a connection
 * finishes a pass, or by hand. Each step is one of a closed set of kinds
 * (`STEP_KINDS`, `@graview/core/workflows`): run an act once or over the
 * records a rule picks, or let a model propose acts from a list, or tell
 * the person a record names (`nudge`). What it makes is applied, suggested
 * or asked about (`approve`).
 *
 * The same shape in a document (`workflows`) and in `defineApp({ workflows })`.
 * `graview check` holds each to the declaration (`workflow-*`);
 * `@graview/core/workflows` resolves them (`workflowsOf`), says them
 * (`workflowWords`) and says when one runs next (`nextRunAt`);
 * `@graview/tools/workflows` runs one (`runWorkflow`). Never a "job": the
 * purpose's jobs are the questions an app answers (`job-shape.ts`).
 */

/** What starts a run: a clock in words or cron, a record made or changed, a connection's pass, or a person. */
export type WorkflowTrigger =
  /** Words: "day", "day 03:00", "weekday 09:00", "sunday 18:00", "month 1 09:00", "hour" — in the brand's time zone. */
  | { readonly every: string }
  /** Five-field cron, "0 18 * * 0", in the brand's time zone. */
  | { readonly cron: string }
  /** A record of this kind was made; `where`, in the rule language, holds of it. */
  | { readonly made: string; readonly where?: string }
  /** A record of this kind changed — one of these fields, when said. */
  | { readonly changed: string; readonly fields?: readonly string[]; readonly where?: string }
  /** The named connection finished a pass. */
  | { readonly synced: string }
  /**
   * THE HOST SAID RECORDS OF THIS KIND CHANGED (Graview HQ
   * feature:f-host-backed-kinds): a kind the host keeps, told the room by
   * the host's `hostChanged`. The run reads the records it named as the
   * workflow's `runsAs` seat, never as the system; a workflow on one says
   * `runsAs`.
   */
  | { readonly hostChanged: string }
  /** Run now, only. */
  | { readonly byHand: true };

/** What becomes of what a run would change: made, suggested by how sure it is, or gathered for a person to approve. */
export type WorkflowApproval = "apply" | "suggest" | "ask";

/** A value a step hands an act: a literal, `$subject`, `$now`, `$today`, or `{ expr }` read on the record a step is over. */
export type WorkflowValue = string | number | boolean | null | readonly unknown[] | { readonly expr: string };

/** Which records a step runs over: one kind, those a rule holds of, at most `limit`. */
export interface WorkflowOver {
  readonly kind: string;
  readonly where?: string;
  readonly limit?: number;
}

/**
 * RUN AN ACT: once (no `over`), or once per record `over` picks — the
 * record the act's subject and what `{ expr }` values read. `key`, a
 * `{field}` template ("{id}:{date}"), is the stable key of what the step
 * makes: a rerun with the same key changes the record it made last time
 * rather than making another.
 */
export interface ActStep {
  readonly act: string;
  readonly over?: WorkflowOver;
  readonly args?: Readonly<Record<string, WorkflowValue>>;
  readonly key?: string;
  readonly approve?: WorkflowApproval;
}

/**
 * LET A MODEL PROPOSE: an instruction in words, the kinds it may read and
 * the acts it may propose, the model ("fast" or a host's model id) and
 * what one run may spend. Each act it proposes is applied, suggested or
 * let go by `approve` and its confidence, as the app's own actor's are.
 * With no model lent, the step is skipped and the run says so.
 */
export interface AgentStep {
  readonly agent: string;
  readonly reads: readonly string[];
  readonly acts: readonly string[];
  readonly model?: string;
  readonly budget?: { readonly calls?: number; readonly tokens?: number };
  readonly approve?: WorkflowApproval;
}

/** Where a generate step's dates come from: a kind, the records a rule picks of it, and the field that holds each one's date. */
export interface GenerateFrom {
  readonly kind: string;
  readonly where?: string;
  /** A date or a moment (one day), one that repeats (`<field>Repeat` beside it), or a set of weekdays ("mon", "wed"). */
  readonly dates: string;
}

/** The days a generate step makes records for: words ("next week", "this week", "next 7 days", "today", "tomorrow"), or two expressions. */
export type GenerateWindow = string | { readonly from: string; readonly to: string };

/**
 * MAKE DATED RECORDS FROM A PATTERN (Roadmap f-job-generate-from-pattern):
 * for each day in `window` that a source record's date falls on — a date,
 * a date that repeats, a set of weekdays — one record of the kind
 * `generate` names, its fields from `set` (read on the source, with `date`
 * the occurrence and `source` its record), linked back through `link`.
 * Made once per `key` ("{source}:{date}" when unsaid): a rerun changes what
 * the source changed and nothing a person changed, unless `overwrite`.
 */
export interface GenerateStep {
  readonly generate: string;
  readonly from: readonly GenerateFrom[];
  readonly window: GenerateWindow;
  readonly set?: Readonly<Record<string, WorkflowValue>>;
  readonly key?: string;
  /** The relation between a made record and its source: the made kind's, or the source kind's. */
  readonly link?: string;
  /** The act that makes one, where more than one act makes the kind (not `act`, which would make the step an act step). */
  readonly using?: string;
  /** A rerun sets a field again even where a person changed it. */
  readonly overwrite?: boolean;
  readonly approve?: WorkflowApproval;
}

/**
 * SET ASIDE WHAT IS DONE WITH (Roadmap f-retention-rules): archive the
 * records of a kind `where` holds of, once they have stood `after` — "3
 * days" since each last changed, or `{ field, days }` after a date it
 * holds. Archived, never removed; a record left alone, a kind never
 * tidied and a record a person brought back from this workflow's archive
 * are passed by.
 */
export interface ArchiveStep {
  readonly archive: string;
  readonly where?: string;
  readonly after?: string | { readonly field: string; readonly days: number };
  readonly approve?: WorkflowApproval;
}

/** A floor rule: what labels a record when no model judges it — any one of these that holds. */
export interface ClassifyFloorRule {
  /** At least this many links (http, https or www) in its text fields. */
  readonly links?: number;
  /** Any of these words or phrases in its text fields, as whole words, any case. */
  readonly words?: readonly string[];
  /** A line of the rule language that holds of it. */
  readonly expr?: string;
}

/**
 * LABEL EACH RECORD (Roadmap f-feedback-triage-agent): one typed judgment
 * per record of `classify` — which of `field`'s options fits it, and how
 * sure — set through the kind's own act with the reason on its lineage.
 * Without a model, the `floor` decides; a record no option clears — the
 * model chose none and no floor rule holds — is labeled `otherwise` when
 * the step says it, else left for a person. An option whose confidence
 * reaches its `setAside` threshold also archives the record (never
 * removes it). Asked of a person unless the step says its own `approve`,
 * or the judgment reaches the option's `applyAt`; an option in `confirm`
 * is always asked. A record already labeled is passed by unless `relabel`.
 */
export interface ClassifyStep {
  readonly classify: string;
  readonly where?: string;
  /** The choice field the label is kept in. */
  readonly field: string;
  /** The options it may choose from: the field's, or some of them. */
  readonly options?: readonly string[];
  /** What the model is told, in words, beside the options. */
  readonly instruction?: string;
  readonly floor?: Readonly<Record<string, ClassifyFloorRule>>;
  /** An option, and how sure (0 to 1) a judgment must be for the record to be archived too. */
  readonly setAside?: Readonly<Record<string, number>>;
  /** An option, and how sure (0 to 1) a judgment must be for the label to be set without asking; below it, it is asked as the step says. */
  readonly applyAt?: Readonly<Record<string, number>>;
  /** The option a record no option clears is labeled: the model chose none and no floor rule holds. Unsaid, such a record is left for a person. */
  readonly otherwise?: string;
  /** Options never set without a person's yes, whatever `approve` or `applyAt` says. */
  readonly confirm?: readonly string[];
  /** Judge a record again though it is labeled already. */
  readonly relabel?: boolean;
  readonly model?: string;
  readonly budget?: { readonly calls?: number; readonly tokens?: number };
  readonly approve?: WorkflowApproval;
}

/**
 * PUBLISH THE APP'S DRAFTS (Roadmap f-workflow-step-publishes), in an app
 * that publishes (`publishing: { mode: "on-publish" }`): the built-in
 * `publish` act, run as the workflow's own actor, moves what readers are
 * served — to the head as the step reaches it (`"head"`), or through what
 * this run read and made (`"run"`), leaving a change someone else made
 * meanwhile a draft. Nothing new to publish, it publishes nothing.
 */
export interface PublishStep {
  readonly publish: "head" | "run";
  readonly approve?: WorkflowApproval;
}

/**
 * TELL A PERSON (Graview HQ feature:f-workflow-nudge-step): for each record
 * of `nudge` that `where` holds of, as the workflow's seat sees it, the
 * person it names — `to`, a relation to the people kind, a field holding a
 * person's id, or `"id"` where the kind is the people — is told `says`
 * through the host's `tell` (`@graview/tools/workflows`). It changes no
 * record. A record that stops matching is not picked again, so a nudge
 * stops by itself. `says` is the owner's words, plain text at most
 * `MOST_NUDGE_SAYS` characters, never markup: a host escapes it.
 */
export interface NudgeStep {
  readonly nudge: string;
  readonly where?: string;
  readonly to: string;
  readonly says: string;
  readonly approve?: WorkflowApproval;
}

/** The most characters a nudge's words (`says`) hold. */
export const MOST_NUDGE_SAYS = 280;

/** One step of a workflow: one of `STEP_KINDS`, told apart by its one discriminating key. */
export type WorkflowStep = ActStep | AgentStep | GenerateStep | ArchiveStep | ClassifyStep | PublishStep | NudgeStep;

/** A workflow as it is declared. */
export interface WorkflowDeclaration {
  /** Words a person reads: "Fill out next week's events". 1–120 characters. */
  readonly title: string;
  /** What starts it: one or several. */
  readonly when: readonly WorkflowTrigger[];
  /** Paused, it runs on no clock and no change; Run now still dry-runs it. Active when unsaid. */
  readonly status?: "active" | "paused";
  /** The workflow's own word on what its changes become; a step may say its own. */
  readonly approve?: WorkflowApproval;
  /** In order; at least one. */
  readonly steps: readonly WorkflowStep[];
  /** A kind of policy records the run reads and its model steps are told (Roadmap f-job-rule-inputs). */
  readonly follows?: string;
  /**
   * THE SEAT IT ACTS AS (Graview HQ feature:f-host-backed-kinds): a role of
   * the app. The run is an automated agent seat holding that role alone,
   * judged by sight and grants as any seat is, so it reads and changes only
   * what that role may. Unsaid, the run is the app's own actor, which the
   * policy does not judge; a workflow that names a kind the host keeps
   * must say it, and `graview check` refuses one whose role cannot see it.
   */
  readonly runsAs?: string;
  /**
   * WHO LAST SET IT: the seat a host's edit was made by (`EditOptions.by`),
   * written by the edit, never by the workflow's own words. A workflow
   * acts with no more than its setter may: it runs while they hold the
   * role it runs as (`runsAs`), or the owner's where it says none. Unsaid,
   * the workflow is the declaration's own, as its author wrote it.
   */
  readonly setBy?: WorkflowSetter;
}

/** Who last set a workflow, and the roles they held then: the person's account, as the host knows it. */
export interface WorkflowSetter {
  readonly id?: string;
  readonly name?: string;
  /**
   * What the workflow's seat is named by for this setter (`workflowSeat`,
   * `workflow:<name>~<mark>`): minted at random when it is set, so a seat
   * set again is a seat of its own. It is no secret — every change a run
   * makes says it as its author, in the history every member reads — and
   * it says nothing of who the setter is, and proves nothing: who set a
   * workflow is the host's word (`setBy`), never the mark's.
   */
  readonly mark?: string;
  readonly roles: readonly string[];
}

/** An app's workflows, by slug name. */
export type AppWorkflows = Readonly<Record<string, WorkflowDeclaration>>;

/** The most workflows an app declares. */
export const MOST_WORKFLOWS = 40;
/** The most steps one workflow takes. */
export const MOST_STEPS = 40;
