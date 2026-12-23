import { isArchived, PERSON_SEAT, seatKeyOf, type AnyGraphNode, type AnySchema, type Principal, type Store } from "@graview/core";
import { MOST_NUDGE_SAYS, recordsOver, type NudgeStep } from "@graview/core/workflows";
import type { NudgeAsk, NudgePerson, StepRunner } from "./types.js";

/*
 * TELL A PERSON (Graview HQ feature:f-workflow-nudge-step): each record of
 * the kind the step's rule holds of, as the run's seat sees it (`runsAs`
 * holds), and each person it names through `to` — a relation to the people
 * kind, a field holding one's id, or the record itself — whom that seat may
 * see too. Each person is judged as the member the host says they are now
 * (`member`), and told only where, as that member, the record is one the
 * rule picks: nobody is told of a record they cannot see. The host tells
 * (`tell`) under a key stable for the workflow, step, record, person and
 * day; a record that stops matching is not picked again, so a nudge stops
 * by itself. A dry run, or a step that does not apply, tells nobody and
 * says whom it would. It changes no record.
 */

/** The most nudges one step has the host tell in a run — those it had told already not counted: past it, the rest are held back, in words. */
export const MOST_NUDGES = 1000;

/** The key a nudge is told under: the same for a workflow, step, record, person and day, each part URI-encoded so no id's colon runs two together. */
export const nudgeKey = (workflow: string, step: number, record: string, person: string, today: string): string => [workflow, String(step), record, person, today].map((part) => encodeURIComponent(wellFormed(part))).join(":");

/** Text with every lone surrogate made U+FFFD, so it encodes and slices whole. */
const wellFormed = (text: string): string => text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");

const people = (count: number): string => (count === 1 ? "1 person" : `${count} people`);

/** The ids of the people a record names through `to`, as the run's seat is served the record and its links. */
function named(step: NudgeStep, node: AnyGraphNode, seen: Store<AnySchema>): string[] {
  if (step.to === "id") return [node.id];
  if (seen.schema.tryDefinition(step.nudge)?.edges?.[step.to] !== undefined) return [...new Set(seen.graph.outEdges(node.id, step.to).map((edge) => edge.to))];
  const value = (node as Record<string, unknown>)[step.to];
  return typeof value === "string" && value.length > 0 ? [value] : [];
}

/** The seat a person is: the account bound to their record, with its profile, or the record's own id where none is. */
function personOf(store: Store<AnySchema>, record: AnyGraphNode): NudgePerson {
  const mark = (store.graph.getNode(record.id) as Record<string, unknown> | undefined)?.[PERSON_SEAT];
  const seat = typeof mark === "string" && mark.length > 0 ? mark : undefined;
  if (seat === undefined || store.graph.personBoundTo(seat) !== record.id) return { record: record.id, principal: { kind: "human", id: record.id }, bound: false };
  const [account, profile] = seat.split("~") as [string, string | undefined];
  const name = typeof record.label === "string" ? record.label : undefined;
  return { record: record.id, principal: { kind: "human", id: account, ...(profile !== undefined ? { profile: { id: profile, name: name ?? profile } } : {}) } as Principal, bound: true };
}

export const runNudgeStep: StepRunner<NudgeStep> = {
  key: "nudge",
  async run(step, context) {
    const store = context.store;
    const schema = store.schema;
    const at = `Step ${context.index + 1}`;
    if (!schema.tryDefinition(step.nudge)) {
      context.skipped(`"${step.nudge}" is not a kind of this app, so nobody was told.`);
      return;
    }
    const peopleKind = schema.definitions.find((definition) => (definition as { people?: boolean }).people === true)?.kind as string | undefined;
    if (peopleKind === undefined) {
      context.skipped("the app declares no kind that stands for its people, so nobody was told.");
      return;
    }
    // The owner's words, as plain text: trimmed, and never more than the cap whatever the declaration was let through with.
    const says = [...wellFormed(step.says.trim())].slice(0, MOST_NUDGE_SAYS).join("").trim();
    if (says.length === 0) {
      context.holdBack("it says nothing, so nobody was told.");
      return;
    }
    const over = { kind: step.nudge, ...(step.where !== undefined ? { where: step.where } : {}) };
    const ids = recordsOver(store, over, context.principal as Principal);
    if (ids.length === 0) return;
    const applies = context.approve === "apply";
    if (!context.dry && applies && !context.tells) {
      context.skipped("this host does not tell people, so nobody was told.");
      return;
    }

    // What each person may see of the rule's records, judged once a seat.
    const sights = new Map<string, ReadonlySet<string>>();
    const sees = (who: Principal, id: string): boolean => {
      const key = seatKeyOf(who);
      let ids = sights.get(key);
      if (!ids) sights.set(key, (ids = new Set(recordsOver(store, over, who))));
      return ids.has(id);
    };

    const asks: NudgeAsk[] = [];
    let passedBy = 0;
    for (const id of ids) {
      const node = context.seen.graph.getNode(id) as AnyGraphNode | undefined;
      if (!node) continue;
      for (const personId of named(step, node, context.seen)) {
        // A person the run's seat is not served, or no live record of the people kind, is passed by.
        const person = context.seen.graph.getNode(personId) as AnyGraphNode | undefined;
        if (!person || person.kind !== peopleKind || isArchived(person)) {
          passedBy++;
          continue;
        }
        const seat = personOf(store, person);
        const who = await context.member(seat);
        if (!who || !sees(who, id)) {
          passedBy++;
          continue;
        }
        asks.push({ workflow: context.workflow.name, title: context.workflow.title, run: context.run, step: context.index, kind: step.nudge, record: id, person: { ...seat, principal: who }, says, today: context.today, key: nudgeKey(context.workflow.name, context.index, id, person.id, context.today) });
      }
    }
    if (passedBy > 0) context.note(`${at}: passed by ${people(passedBy)} who may not see the record, or whom the workflow's seat may not see.`);
    if (asks.length === 0) {
      context.told({ passedBy });
      return;
    }
    if (context.dry || !applies) {
      context.told({ previewed: asks.length, passedBy });
      if (context.dry) context.note(`${at}: it would tell ${people(asks.length)}; nobody was told.${context.tells ? "" : " This host does not tell people."}`);
      else context.holdBack(`a nudge is told only where the step's changes apply (approve: "apply"); it would tell ${people(asks.length)}, and nobody was told.`);
      return;
    }
    const counts = { told: 0, already: 0, refused: 0 };
    // The cap counts what the host tells now: one it told already takes no place, so a large rule moves on to the rest.
    let past = 0;
    for (const ask of asks) {
      if (counts.told >= MOST_NUDGES) {
        past++;
        continue;
      }
      counts[await context.tell(ask)]++;
    }
    if (past > 0) context.holdBack(`it tells at most ${MOST_NUDGES} nudges in a run; ${past === 1 ? "1 more was" : `${past} more were`} not told, and the next run tells them.`);
    context.told({ ...counts, passedBy });
    if (counts.told > 0) context.note(`${at}: told ${people(counts.told)}.`);
    if (counts.already > 0) context.note(`${at}: ${people(counts.already)} ${counts.already === 1 ? "was" : "were"} told already today.`);
    if (counts.refused > 0) context.note(`${at}: the host refused to tell ${people(counts.refused)}.`);
  },
};
