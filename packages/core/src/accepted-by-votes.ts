import { MissingRecordError } from "./graph/graph.js";
import type { MutationCall } from "./mutations/types.js";
import type { Lineage } from "./ops/lineage.js";
import { isNotMadeByVotes, NOT_MADE_BY_VOTES } from "./ops/declines.js";
import { isAutomated } from "./ops/tidying.js";
import type { Author } from "./ops/types.js";
import { PermissionDeniedError, type Principal } from "./permissions/types.js";
import { chainMade, isSystem } from "./permissions/policy.js";
import type { AnySchema } from "./schema/schema.js";
import type { Store } from "./store.js";
import { reachedByWrites } from "./workflows/reached.js";
import { isWorkflowOwner, setterAsKept, workflowOwnersOf, workflowSetterRefusal } from "./workflows/setter.js";

/*
 * A SUGGESTION PEOPLE'S VOTES MAKE (`autoAcceptAt`) IS JUDGED AS ITS AUTHOR
 * WOULD BE JUDGED ACTING NOW: the calls rehearsed as whoever suggested them
 * — what their grant lets them run, or for a person what it lets them
 * propose, and what they see — and, for a workflow's, against who set the
 * workflow as it is declared now, the records of other apps the change
 * would link included. One that may not be made is declined, said to
 * everybody in one sentence (`NOT_MADE_BY_VOTES`); the owner is told why
 * (`whyNotMadeByVotes`). A person who accepts one by hand is judged as
 * themselves, as ever.
 */

export { isNotMadeByVotes, NOT_MADE_BY_VOTES } from "./ops/declines.js";

/** What of a suggestion is judged: its calls, who suggested them, and the lineage they would land with. */
export interface VotedSuggestion {
  readonly calls: readonly MutationCall[];
  readonly author: Author;
  readonly lineage?: Lineage | undefined;
}

/** How a suggestion its votes would make is judged: made, refused (in the owner's words), or left for a person, where it cannot be told here. */
export type VotedJudgment = { readonly as: "made" } | { readonly as: "refused"; readonly why: string } | { readonly as: "left" };

const WORKFLOW = "workflow:";

/** Why a suggestion whose author the host says may no longer act was not made by its votes. */
const NO_LONGER_A_MEMBER = "Whoever suggested it may no longer act in the app, so it was not made.";

/** A seat as the host knows it now (`StoreOptions.seatNow`): an agent's as the person it acts for is now, the agent kept; undefined where the host knows them no more. */
function personNow(seatNow: (seat: Principal) => Principal | undefined, seat: Principal): Principal | undefined {
  let gone = false;
  // Walked as every chain of agents is (`chainMade`): the person at its end asked of the host, each agent above kept.
  const made = chainMade(seat, (one, below) => {
    if (gone) return one;
    if (below === undefined || below === null) {
      const now = seatNow(one);
      if (now === undefined) gone = true;
      return now ?? one;
    }
    return { ...one, onBehalfOf: below };
  });
  return gone ? undefined : made;
}

/** The workflow a suggestion is a run's of: its automated author (`workflow:<name>`, or `workflow:<name>~<mark>` for one that runs as a role), or the run its lineage names (`actor`). */
export function workflowNamed(author: Author, lineage?: Lineage): string | undefined {
  const named = (said: unknown) => (typeof said === "string" && said.startsWith(WORKFLOW) ? said.slice(WORKFLOW.length).split("~")[0] || undefined : undefined);
  return (isAutomated(author) ? named(author.id) : undefined) ?? named(lineage?.actor);
}

/** The seat a workflow that runs as a role is, as it is set now (`workflowSeat`): its name and its setter's mark. */
const seatNow = (name: string, mark: unknown): string => (typeof mark === "string" && /^[0-9a-f]{1,64}$/.test(mark) ? `${WORKFLOW}${name}~${mark}` : `${WORKFLOW}${name}`);

/** Whoever suggested it, as the store judges them now. */
export function judgedByVotes(store: Store<AnySchema>, suggestion: VotedSuggestion): VotedJudgment {
  const author = suggestion.author;
  const owners = workflowOwnersOf(store.policy);
  const name = workflowNamed(author, suggestion.lineage);
  // The workflow, as declared now, and who set it: none to judge for the declaration's own, which no seat set.
  let setter: Principal | undefined;
  let setterUnknown = false;
  let workflow: { readonly title: string; readonly runsAs?: string; readonly steps?: readonly unknown[] } | undefined;
  if (name !== undefined) {
    const workflows = store.workflows;
    if (workflows === undefined) setterUnknown = true;
    else {
      const declared = workflows[name];
      if (!declared) return { as: "refused", why: `“${author.name ?? name}” is no longer one of the app's workflows, so what it suggested was not made.` };
      // A seat of a setting since replaced: what it suggested is not the workflow's as it is set now.
      if (author.kind === "agent" && author.id !== (declared.runsAs === undefined ? undefined : seatNow(name, declared.setBy?.mark))) return { as: "refused", why: `“${declared.title}” was set again after it suggested this, so what it suggested was not made. It can suggest it again as it is set now.` };
      workflow = { title: declared.title, ...(declared.runsAs !== undefined ? { runsAs: declared.runsAs } : {}), ...(Array.isArray(declared.steps) ? { steps: declared.steps } : {}) };
      if (declared.setBy !== undefined) {
        // Who set it, as the host knows them now (`StoreOptions.seatNow`).
        const kept = setterAsKept(declared.setBy);
        setter = store.seatNow && kept !== undefined && !isSystem(kept) ? store.seatNow(kept) : kept;
        const why = workflowSetterRefusal(workflow, setter, owners);
        if (why !== undefined) return { as: "refused", why };
      }
    }
  }

  // Rehearsed as its author would be as any seat: their grant and their sight now. What the app's own actor is held to besides — what people declined, stopped or said to leave alone — is the landing's own to judge, as before.
  const { automated: _automated, ...kept } = author as Author & { readonly automated?: boolean };
  // Whoever suggested it, as the host knows them now (`StoreOptions.seatNow`).
  const seat = store.seatNow && !isAutomated(author) && !isSystem(kept as Principal) ? personNow(store.seatNow, kept as Principal) : kept;
  if (seat === undefined) return { as: "refused", why: NO_LONGER_A_MEMBER };
  const twin = store.rehearsal() as unknown as Store<AnySchema> & { proposing: boolean };
  // A person suggests what their grant lets them run or propose.
  if (!isAutomated(author)) twin.proposing = true;
  let primitives;
  try {
    primitives = twin.applying(suggestion.calls, { author: seat as Author }).primitives;
  } catch (error) {
    if (error instanceof PermissionDeniedError) return { as: "refused", why: error.message };
    // A record still here that its author no longer sees.
    if (error instanceof MissingRecordError && store.graph.has(error.id)) return { as: "refused", why: error.message };
    return { as: "left" };
  }

  if (name === undefined) return { as: "made" };
  // Held to what the change links only where who set it is not the app's owner, or where that cannot be told here.
  const judged = setter !== undefined && workflowSetterRefusal({ ...workflow!, steps: [] }, setter, owners, "*") !== undefined;
  if (!judged && !setterUnknown) return { as: "made" };
  const reach = reachedByWrites(store.schema, primitives, (id) => store.graph.getNode(id)?.kind as string | undefined);
  if (reach.records.length === 0 && !reach.unjudged) return { as: "made" };
  if (setterUnknown) return { as: "left" };
  if (reach.unjudged) return { as: "refused", why: `“${workflow!.title}” would link a record in another app that could not be told, so it was not linked.` };
  for (const address of new Set(reach.records.map((ref) => ref.address))) {
    const why = workflowSetterRefusal(workflow!, setter, owners, address);
    if (why !== undefined) return { as: "refused", why };
  }
  return { as: "made" };
}


/**
 * WHY A SUGGESTION WAS NOT MADE BY ITS VOTES, as this seat is told it: the
 * owner reads why its author may not make it, judged again now; anybody
 * else the one sentence (`NOT_MADE_BY_VOTES`). Undefined where no decline
 * by its votes stands for that suggestion.
 */
export function whyNotMadeByVotes(store: Store<AnySchema>, id: string, seat: Principal): string | undefined {
  const op = store.log.get(id);
  if (!op?.suggests) return undefined;
  // Read from the suggestion on: its decline comes after it.
  const undone = store.log.undoneIds();
  if (!store.log.opsFrom(op.seq).some((one) => one.undoes === id && isNotMadeByVotes(one) && !undone.has(one.id))) return undefined;
  if (!isWorkflowOwner(seat, workflowOwnersOf(store.policy))) return NOT_MADE_BY_VOTES;
  const judged = judgedByVotes(store, { calls: op.suggests, author: op.author, lineage: op.lineage });
  return judged.as === "refused" ? judged.why : "Whoever suggested it may make this change now, so it can be suggested again.";
}
