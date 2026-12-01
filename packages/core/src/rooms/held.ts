import type { Operation } from "../ops/types.js";
import { isPlaceless } from "./kind.js";
import { isFrameworkRoom, MESSAGE_KIND } from "./shape.js";

/*
 * AN APP'S OWN MESSAGE KIND NEVER TAKES OVER THE FRAMEWORK'S KEPT
 * CONVERSATIONS (Graview HQ feature:f-host-turns-chat-off). Every app keeps
 * its conversations with the AI as records of the framework's `message`
 * kind, in the framework's own rooms. An app whose declaration says a
 * `message` kind of its own is not given the framework's (`withRooms`), so
 * opened over a graph that already keeps those conversations, it would
 * read them as records of its own kind. A store refuses to open so, and
 * `graview check` says it first (`ai-room-kind-taken`, an error once the
 * app holds them).
 */

/** Whether a record is one of the framework's kept conversations: a message in one of its own rooms. */
export const isKeptTalk = (node: { readonly kind?: unknown; readonly room?: unknown } | undefined): boolean => node?.kind === MESSAGE_KIND && isFrameworkRoom(node.room);

/** How many of the framework's kept conversations' messages a graph holds. */
export function keptTalkIn(graph: { nodesOfKind?(kind: string): readonly unknown[] } | undefined): number {
  return (graph?.nodesOfKind?.(MESSAGE_KIND) ?? []).filter((node) => isKeptTalk(node as never)).length;
}

/** The sentence a store refuses to open with, and the checker's reason: one for both. */
export const KEPT_TALK_TAKEN = `This app declares a kind "${MESSAGE_KIND}" of its own, and already keeps conversations with its AI as the framework's kind by that name; they are not made the app's own records. Give the app's kind another name.`;

/**
 * REFUSES A DECLARATION THAT WOULD TAKE OVER KEPT TALK: an app's own
 * `message` kind (not the framework's) over a graph, or a log, holding a
 * message in one of the framework's rooms. Nothing to ask of an app whose
 * `message` kind is the framework's, or that has none.
 */
export function refuseKeptTalkTaken(schema: { tryDefinition(kind: string): unknown }, graph: { nodesOfKind?(kind: string): readonly unknown[] }, ops: readonly Operation[]): void {
  const definition = schema.tryDefinition(MESSAGE_KIND);
  if (definition === undefined || isPlaceless(definition)) return;
  const held = keptTalkIn(graph) > 0 || ops.some((op) => op.primitives.some((primitive) => primitive.op === "add-node" && isKeptTalk(primitive.node as never)));
  if (held) throw new Error(KEPT_TALK_TAKEN);
}
