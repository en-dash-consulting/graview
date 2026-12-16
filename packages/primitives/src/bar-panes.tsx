import { type AnySchema, type Violation } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { lazyModule, useGraview } from "@graview/react/provider";
import type { BarGo } from "./app-bar.js";
import { ownSentence, problemTitle, RuleLineView, useLined } from "./rule-line.js";

/* Who else is here (FR-155), fetched with the panes once somebody is. */
export { Here, sayTheirChange } from "./here.js";
/* One inbox, on the routed face's bar (FR-152, Roadmap f-app-bar-calm): `BarInbox`. */
export { Inbox } from "./inbox.js";
/* What the inbox opens to, its tabs and what each holds (Roadmap f-app-bar-calm), fetched as the bell is first pressed. */
export { InboxPane } from "./inbox-pane.js";
/* What the one menu holds, fetched when it is first reached for (Graview HQ feature:f-one-menu-top-right). */
export { MenuPart } from "./menu-pane.js";
/*
 * The places' foot, Hidden and Recently deleted (Roadmap f-place-menu-views),
 * fetched with the tidying when it is first drawn: the panes are fetched
 * with the first page, and the tidying with the first right-click.
 */
export const TidyFoot = /* @__PURE__ */ lazyModule(retryingImport(() => import("./view-tidying.js"))).part(
  (tidying, props: { readonly id: string; readonly scene: boolean; readonly reach: BarGo; readonly done: () => void }) => <tidying.TidyGroups {...props} />,
  { quiet: true },
);
/* What opens the place menu, on the first right-click, key or resting finger on a place (Roadmap f-place-menu-views). */
export { placeGesture } from "./place-menu.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * WHAT IS BEHIND THE BAR'S TOOLS (FR-131), fetched when one is first reached
 * for: the bar draws the standing and the person at once, and a page that
 * is never asked what is broken or who is signed in never carries the
 * answers' furniture.
 */

/** The problems Standing opens: each says what is broken and how many ways there are to fix it; a press selects what it names. */
export function ProblemRows({ violations, pick }: { readonly violations: readonly Violation[]; readonly pick: (violation: Violation) => void }) {
  const { store, brand, setMenuAt } = useGraview<AnySchema>();
  // Each with its rule's line, once the words are here: the rows say the rule's sentence until then.
  const lined = useLined(store, violations);
  return (
    <>
      {lined.map((violation, index) => {
        const title = problemTitle(violation);
        const ways = violation.repairs.length > 0 ? `${violation.repairs.length} ${violation.repairs.length === 1 ? "way" : "ways"} to fix` : "";
        return (
        <li
          key={`${violation.invariant}:${index}`}
          style={{
            // A hairline between rows, not a card around each. Bordered
            // buttons inside a bordered panel is two boxes doing one job,
            // and it made a two-item list look like a dialog.
            borderTop: index === 0 ? "none" : "1px solid var(--graview-edge)",
          }}
        >
          <button
            type="button"
            onClick={(event) => {
              /*
               * AND ITS REPAIRS, where the list was (W-179). The scene has no
               * inspector beside a selection — its acts are the menu at the
               * pointer — so a problem that only selected left its repair
               * where nobody could reach it, at altitude above all, where the
               * record is not even drawn.
               */
              const box = event.currentTarget.closest("ol")!.getBoundingClientRect();
              pick(violation);
              setMenuAt({ x: box.left, y: box.top, on: violation.subjectId });
            }}
            // The rule's own sentence, where it wrote one the line does not show.
            {...(ownSentence(violation) !== undefined ? { title: ownSentence(violation) } : {})}
            style={{
              width: "100%",
              textAlign: "left",
              fontSize: "0.8125rem",
              lineHeight: 1.4,
              padding: "7px 8px",
              border: "1px solid transparent",
              background: "none",
              boxShadow: "none",
              borderRadius: 7,
            }}
          >
            {/*
              * THE RULE'S SHAPE, with the record's own values (`RuleLineView`):
              * "◆ A club on Team — margin 44% < target margin 50%". A rule that
              * is a function has only its sentence, said as before.
              */}
            {violation.line ? (
              <RuleLineView line={violation.line} schema={store.schema} {...(brand ? { brand } : {})} stacked style={{ display: "block", color: "var(--graview-ink)" }} />
            ) : (
              <span style={{ display: "block", color: "var(--graview-ink)" }}>{violation.message}</span>
            )}
            {title || ways ? (
              <span style={{ color: "var(--graview-ink-faint)", fontSize: "0.75rem" }}>
                {[title, ways].filter(Boolean).join(" · ")}
              </span>
            ) : null}
          </button>
        </li>
        );
      })}
    </>
  );
}
