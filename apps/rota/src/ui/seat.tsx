import { AgentSeat } from "@graview/primitives";
import { useGraview } from "@graview/react";
import { StudioPlace } from "@graview/studio";
import type { ToolCall } from "@graview/tools";
import { rotaApp, type RotaStore } from "../domain/app.js";
import type { RotaSchema } from "../domain/schema.js";
import { today } from "./when.js";

type S = RotaSchema;

/*
 * THE SEAT AND THE STUDIO, ON THE APP'S BAR, as `graview create` writes
 * them: the bell's Activity holds the seat, the one menu the studio under
 * "Keeping this app". `face.tsx` hands both to the face.
 */

/** The app's own declaration, open in the app: the same on the one face and on the Scene's own. */
export const rotaStudio = <StudioPlace app={rotaApp} />;

/** The seat in Activity, on the one face and on the Scene's own. */
export function rotaSeat(onCall: (call: ToolCall) => void) {
  return <FillTheGaps onCall={onCall} />;
}

/**
 * THE SEAT THAT FILLS THE GAPS.
 *
 * It asks the framework what is wrong rather than deciding out here what
 * "covered" means, then applies the repair the rule itself named — and
 * chooses the volunteer with the most room left, which is a judgment about
 * rosters rather than about graphs and therefore belongs in this app.
 *
 * Its acts run through the same tool surface a person's do, so its turns are
 * attributed, watchable and undoable; and where the seat is a viewer's, the
 * store refuses it exactly as it refuses the person.
 */
function FillTheGaps({ onCall }: { onCall: (call: ToolCall) => void }) {
  const { store } = useGraview<S>();
  const open = store
    .violations({ today: today() })
    .filter((violation) => violation.invariant === "every-shift-covered");

  return (
    <AgentSeat<S>
      who="rota"
      testId="agent-rota"
      count={open.length}
      gate="cover"
      label={(n) => `Fill ${n} gap${n === 1 ? "" : "s"}`}
      busyLabel="Asking around…"
      idle="Every shift is covered"
      onCall={onCall}
      run={async (agent) => {
        const { violations } = (await agent.run("get_violations", {})) as {
          violations: { invariant: string; repairs: { mutation: string; args?: Record<string, unknown> }[] }[];
        };
        for (const violation of violations) {
          if (violation.invariant !== "every-shift-covered") continue;
          const repair = violation.repairs.find((candidate) => candidate.mutation === "cover");
          if (!repair) continue;
          const who = roomiest(store);
          if (!who) break;
          await agent.run("cover", { ...repair.args, volunteerId: who });
        }
      }}
    />
  );
}

/**
 * Whoever has the most room left against what they said they could do.
 *
 * A judgment about rosters, not about graphs: the framework can say which
 * shifts are uncovered and who could legally take one, and it should not
 * have an opinion about who to ask. Ties go to the lowest id, so the seat's
 * turn is the same turn twice.
 */
function roomiest(store: RotaStore): string | null {
  const people = (store.graph.nodesOfKind("volunteer") as {
    id: string;
    status: string;
    limit: number;
  }[]).filter((person) => person.status === "available");
  const room = people
    .map((person) => ({ id: person.id, left: person.limit - store.graph.in(person.id, "covered-by").length }))
    .filter((person) => person.left > 0)
    .sort((a, b) => b.left - a.left || a.id.localeCompare(b.id));
  return room[0]?.id ?? null;
}
