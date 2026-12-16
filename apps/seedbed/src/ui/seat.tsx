import { freshAddress, type GraviewApp } from "@graview/core";
import { AgentSeat } from "@graview/primitives";
import { useGraph, useGraview } from "@graview/react";
import { StudioPlace } from "@graview/studio";
import { templateIntelligence, type ToolCall } from "@graview/tools";
import { seedbedApp } from "../domain/app.js";
import type { SeedbedSchema } from "../domain/schema.js";

type S = SeedbedSchema;

/*
 * THE SEAT AND THE STUDIO, ON THE APP'S BAR, as `graview create` writes
 * them: the bell's Activity holds the seat, the one menu the studio under
 * "Keeping this app" — and, for the finished garden, the way to an empty
 * one and back. `face.tsx` hands them to the face.
 */

/** The address that opens this garden empty, or planted with the example again. */
function gardenHref(how: "empty" | "example", href: string = window.location.href): string {
  const url = new URL(href);
  url.searchParams.delete(how === "empty" ? "fresh" : "empty");
  if (how === "example") return freshAddress(url.toString());
  url.searchParams.set("empty", "1");
  return url.toString();
}

/**
 * THE WAY TO AN EMPTY GARDEN, AND BACK. The garden opens planted, so the
 * blank graph this example was built to hold the framework to is one press
 * away under This app in the one menu rather than gone: "Start empty" opens it with
 * nothing in it (and this browser remembers that), and "Load the example
 * garden" plants the example again. Each is a navigation, like "Start
 * fresh": the address says what to open and is tidied once it has. The
 * one face at `/` offers the same two (`menu.app`), as this face does.
 */
export const GARDEN_ACTIONS = [
  { label: "Start empty", onSelect: () => window.location.assign(gardenHref("empty")) },
  { label: "Load the example garden", onSelect: () => window.location.assign(gardenHref("example")) },
] as const;

/**
 * THE INTELLIGENCE AT ZERO. An empty declared graph plus a seat that can
 * propose starter data is the "describe your domain, get a working app"
 * moment. Every proposal below is an ordinary mutation through the derived
 * tool surface — logged, attributed to the seat, reviewable, undoable. No
 * import path, no fixture file, no bypass.
 */
export function seedbedSeat(onCall: (call: ToolCall) => void) {
  return <StarterGarden onCall={onCall} />;
}

/** The declaration the reader is standing in, open in the app: the finished garden's, or a chapter's. */
export function seedbedStudio(app?: GraviewApp) {
  return <StudioPlace app={(app ?? seedbedApp) as never} />;
}

function StarterGarden({ onCall }: { onCall: (call: ToolCall) => void }) {
  const { store } = useGraview<S>();
  const nodes = useGraph();
  const empty = nodes.length === 0;

  return (
    <AgentSeat<S>
      who="starter"
      testId="agent-starter"
      count={empty ? 1 : 0}
      gate="add-gardener"
      label={() => "Plant a starter garden"}
      busyLabel="Planting…"
      idle="The garden is planted"
      onCall={onCall}
      run={async (agent) => {
        /*
         * The seat asks the INTELLIGENCE SEAM, not a script: the starter
         * provider proposes from the declaration alone — a creator per
         * empty kind, honest arguments off the derived forms — and each
         * proposal applies as an ordinary attributed mutation. Swap in
         * `llmIntelligence({ complete })` and nothing else changes; that
         * is the seam working. The rule lands with untended plots, so the
         * first thing the seat teaches is that the graph argues back.
         */
        const starter = templateIntelligence<S>();
        for (const proposal of await starter.propose(store)) {
          await agent.run(proposal.mutation, { ...proposal.args });
        }
      }}
    />
  );
}
