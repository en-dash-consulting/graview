import { AgentSeat, ChatPanel } from "@graview/primitives";
import { useGraph, useGraview } from "@graview/react";
import { StudioPlace } from "@graview/studio";
import type { ToolCall } from "@graview/tools";
import { useMemo } from "react";
import { todoApp } from "../domain/app.js";
import type { TodoSchema } from "../domain/schema.js";
import { today } from "./when.js";

type S = TodoSchema;

/*
 * THE SEAT AND THE STUDIO, ON THE APP'S BAR, as `graview create` writes
 * them: the bell's Activity holds the seat, with every call it makes, and
 * the one menu holds the studio under "Keeping this app". `face.tsx` hands
 * both to the face.
 */

/** `?chat=1`: the app's conversation drawn in Activity, beside the tidy seat. */
const CHAT = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("chat") === "1";

/**
 * THE SEAT IN ACTIVITY, on either face: the tidy button, and at `?chat=1`
 * the app's conversation beside it — the panel a product places, here so a
 * harness can drive it (verify-seat: a change to the app proposed from
 * words, Roadmap f-seat-reshape). Off unless asked for, so no other harness
 * meets a conversation it did not open.
 */
export function todoSeat(onCall: (call: ToolCall) => void) {
  return (
    <>
      <TidyButton onCall={onCall} />
      {CHAT ? <ChatPanel<S> shared onCall={onCall} /> : null}
    </>
  );
}

/**
 * THE APP'S OWN DECLARATION, one press away, in the one menu under
 * "Keeping this app" on either face. The keeper who keeps who is here also
 * keeps what the app IS — its kinds, fields, acts and rules — and changes
 * it with the same gestures, checked before anything is written.
 */
export const todoStudio = <StudioPlace app={todoApp} />;

/**
 * The agent seat: hand the list over and watch what it does.
 *
 * It asks the framework what is wrong rather than deciding out here what
 * "tidy" means, then applies the repairs the rule itself named.
 */
function TidyButton({ onCall }: { onCall: (call: ToolCall) => void }) {
  const { store } = useGraview<S>();
  const nodes = useGraph();
  const late = useMemo(
    () =>
      store.graph
        .allNodes()
        .filter((node) => {
          const task = node as { kind: string; done?: boolean; due?: string };
          return task.kind === "task" && !task.done && task.due !== undefined && task.due < today();
        }).length,
    [store, nodes],
  );

  return (
    <AgentSeat<S>
      who="tidy"
      testId="agent-tidy"
      count={late}
      gate="reschedule"
      label={(n) => `Move ${n} overdue`}
      busyLabel="Tidying…"
      idle="Nothing is overdue"
      onCall={onCall}
      run={async (agent) => {
        /*
         * FOUND BY WHAT THEY ARE, not by reading the whole list: the open
         * tasks due before today, through the same matcher as the Find box.
         * What it names is what the seat looked at, and the picture says so.
         */
        await agent.run("search_graph", { query: `kind:task done:false due:before:${today()}`, limit: 50 });
        const { violations } = (await agent.run("get_violations", {
          context: { today: today() },
        })) as {
          violations: {
            invariant: string;
            repairs: { mutation: string; args?: Record<string, unknown> }[];
          }[];
        };
        for (const violation of violations) {
          if (violation.invariant !== "nothing-overdue") continue;
          const repair = violation.repairs.find(
            (candidate) => candidate.mutation === "reschedule",
          );
          if (!repair) continue;
          await agent.run("reschedule", { ...repair.args, due: today() });
        }
      }}
    />
  );
}
