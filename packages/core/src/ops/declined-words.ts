import { SOMEONE } from "../touches-said.js";
import type { Batch, Operation } from "./types.js";

/*
 * A PERSON'S PROPOSAL, DECLINED, IN WORDS (Roadmap f-proposals-for-review).
 * The decline keeps words that name nobody, "Declined a proposal: …": who
 * proposed it is each reader's to be told as their sight allows, read off
 * the proposal as that reader is served it (`declinedSaid`). A decline
 * kept with a name before ("Declined Ada's proposal: …") reads the same: as
 * its reader is told the proposer, never the name its keeper was told.
 */

/** How a decline of a person's proposal is kept. */
export const DECLINED_A_PROPOSAL = "Declined a proposal: ";

/** The words a decline was kept with before, naming its proposer: "Declined Ada's proposal: …", "Declined Jess' proposal: …". */
const DECLINED_NAMED = /^Declined .+?'s? proposal: ([\s\S]*)$/;

/** "Ada's", "Jess'". */
export const possessive = (name: string): string => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/**
 * A DECLINE'S WORDS AS ONE READER IS TOLD THEM: the proposal's maker by the
 * name this reader is served the proposal under — `proposal`, the change it
 * declined as read through the same seat — else nobody's name. Any other
 * words as they are.
 */
export function declinedSaid(said: string, proposal: Pick<Operation, "author" | "withheld"> | undefined): string {
  // Kept with nobody's name, or, before, with whichever name its keeper was told: each reader is told its own.
  const rest = said.startsWith(DECLINED_A_PROPOSAL) ? said.slice(DECLINED_A_PROPOSAL.length) : DECLINED_NAMED.exec(said)?.[1];
  if (rest === undefined) return said;
  const name = proposal && proposal.withheld !== true ? proposal.author.name : undefined;
  const named = name !== undefined && name !== "" && name !== SOMEONE.name && !proposal!.author.id?.startsWith("someone~");
  return named ? `Declined ${possessive(name)} proposal: ${rest}` : `${DECLINED_A_PROPOSAL}${rest}`;
}

/** A batch's words, a decline's as `declinedSaid` says them, its proposal found by `find`. */
export const batchSaid = (batch: Pick<Batch, "intent" | "ops">, find: (id: string) => Operation | undefined): string => {
  const undoes = batch.ops[0]?.undoes;
  return undoes === undefined || !batch.intent.startsWith("Declined ") ? batch.intent : declinedSaid(batch.intent, find(undoes));
};
