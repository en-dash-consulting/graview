import { interactionsOf, interactionTurn, seatTurnCall, seatTurnsOf } from "@graview/core/catalog";
import { readTalk } from "@graview/core/rooms";
import type { AiKeeper } from "@graview/react/provider";

/**
 * HOW THE AI DESK KEEPS A CONVERSATION IN THE GRAPH (Graview HQ
 * feature:f-conversations-in-the-graph): `@graview/core/catalog`'s, in a
 * chunk of its own, fetched the first time something is said to the AI or
 * Activity draws what was (`keepTalk`).
 */
export const AI_KEEPER: AiKeeper = { interactionTurn: interactionTurn as AiKeeper["interactionTurn"], interactionsOf: interactionsOf as AiKeeper["interactionsOf"], seatTurnCall: seatTurnCall as AiKeeper["seatTurnCall"], seatTurnsOf: seatTurnsOf as AiKeeper["seatTurnsOf"], ready: readTalk };
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).
