import { usePlayback } from "@graview/react/provider";
import type { ToolCall } from "@graview/tools";
import type { ReactNode } from "react";
import { useHistoryOffered } from "./history-offered.js";
import { useInteractions } from "./workbench/ai-feed.js";
import { ActivityFeed, useRecentChanges } from "./workbench/activity.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * WHAT ACTIVITY HOLDS, OPENED FROM THE ONE MENU (Graview HQ
 * feature:f-menu-activity-flyout), fetched as it is first opened: what the
 * scene's Activity holds — what has happened, each change with its way back,
 * the agent's seat and what it did — on every face, the latest changes to the
 * app by anyone, each naming the records it touched, a press on one going
 * there; and at its foot the way into the whole history. Read from the app as
 * this seat is served it (`seenBy`): a change kept from it whole is not
 * listed, and no record or field it may not see is named.
 */

/** How many of the latest changes Activity lists here: the rest are the history's. */
const LISTED = 8;

export interface ActivityPaneProps {
  readonly calls: readonly ToolCall[];
  readonly seat?: ReactNode;
  readonly remembers: boolean;
  /** Puts Activity away: the keyboard goes back to the mark. */
  readonly close: () => void;
}

export function ActivityPane({ calls, seat, remembers, close }: ActivityPaneProps) {
  const playback = usePlayback();
  const offered = useHistoryOffered();
  const recent = useRecentChanges(LISTED, { seenOnly: true });
  const asked = useInteractions();
  const nothing = recent.length === 0 && calls.length === 0 && seat === undefined && asked.length === 0;
  return (
    <div style={{ display: "grid", gap: 9, padding: 12 }}>
      <h2 style={{ margin: 0, fontSize: "0.875rem", fontWeight: 600, lineHeight: 1.3, color: "var(--graview-ink)" }}>Activity</h2>
      {nothing ? (
        <p data-testid="menu-activity-empty" style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}>
          Nothing has changed here yet.
        </p>
      ) : null}
      <ActivityFeed calls={calls} remembers={remembers} close={close} headed={false} limit={LISTED} seenOnly {...(seat !== undefined ? { seat } : {})} />
      {offered && playback ? (
        <button
          type="button"
          data-testid="menu-activity-history"
          onClick={() => {
            close();
            playback.show(playback.live.log.length, { focus: true });
          }}
          style={{
            justifySelf: "start",
            minHeight: 28,
            margin: 0,
            padding: 0,
            border: 0,
            background: "none",
            boxShadow: "none",
            font: "inherit",
            fontSize: "0.8125rem",
            fontWeight: 600,
            color: "var(--graview-accent)",
            cursor: "pointer",
          }}
        >
          All of the history
        </button>
      ) : null}
    </div>
  );
}
