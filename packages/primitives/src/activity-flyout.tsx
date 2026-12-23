import { retryingImport } from "@graview/core/retry";
import { lazyModule, POPOVER_STYLE, type Popover } from "@graview/react/provider";
import type { ToolCall } from "@graview/tools";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import type { ActivityPaneProps } from "./activity-pane.js";
import { besideTheMark } from "./menu-opener.js";

/*
 * ACTIVITY, FROM THE ONE MENU (Graview HQ feature:f-menu-activity-flyout).
 *
 * Activity was the inbox's second tab, reached through Notifications, and a
 * page that opened on its pages never had it in the menu at all. It is an
 * item of the app's part now, right after History, on every face: pressed,
 * the menu is put away and Activity hangs from the mark, as Notifications
 * does — what has happened, each change with its way back and the records
 * it touched, the agent's seat, and at its foot the way into the whole
 * history.
 *
 * The face holds the seat and the calls its agent made, and the seat is
 * drawn in one place at a time (hidden, the inbox's Activity tab, or here):
 * so the item asks the face, by an event on the mark
 * (`ACTIVITY_EVENT`), and the face's inbox opens it with the seat in it. A
 * face that keeps no inbox here leaves the event unheard, and the item
 * opens Activity itself, with no seat, since none is seated. What the pane
 * holds is fetched as it is first opened (`activity-pane.tsx`), so a page
 * where nobody opens it carries none of it.
 */

/** Asked of the one menu's control when Activity is pressed in it: heard by the face that holds the seat. */
export const ACTIVITY_EVENT = "graview:menu-activity";

/** Asks the face under this mark to open Activity: whether one heard and opened it. */
export function askForActivity(mark: HTMLElement | null | undefined): boolean {
  if (!mark) return false;
  const asked = new CustomEvent(ACTIVITY_EVENT, { cancelable: true });
  mark.dispatchEvent(asked);
  return asked.defaultPrevented;
}

/** Hears Activity asked for on the mark, and opens it: the first that hears it answers, and no other. */
export function useActivityAsked(mark: HTMLElement | null | undefined, open: () => void): void {
  const held = useRef(open);
  held.current = open;
  useEffect(() => {
    if (!mark) return;
    const heard = (event: Event) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      held.current();
    };
    mark.addEventListener(ACTIVITY_EVENT, heard);
    return () => mark.removeEventListener(ACTIVITY_EVENT, heard);
  }, [mark]);
}

const activityPane = /* @__PURE__ */ lazyModule(retryingImport(() => import("./activity-pane.js")));
const Pane = /* @__PURE__ */ activityPane.part((module, props: ActivityPaneProps) => <module.ActivityPane {...props} />, { what: "Activity" });

/** Fetches what Activity holds before it is opened, where a person reaches for it. */
export const prefetchActivity = (): void => activityPane.prefetch();

/** Activity as it hangs from the mark, while it is open. */
export function ActivityFlyout({
  popover,
  mark,
  calls,
  seat,
  remembers = false,
}: {
  readonly popover: Popover;
  readonly mark: HTMLElement | null | undefined;
  readonly calls: readonly ToolCall[];
  readonly seat?: ReactNode;
  readonly remembers?: boolean;
}) {
  if (!popover.open) return null;
  return besideTheMark(
    <section
      {...popover.pane}
      aria-label="Activity"
      data-testid="menu-activity"
      data-graview-offstage=""
      tabIndex={-1}
      style={{
        ...POPOVER_STYLE,
        // Never wider than the page, and what it holds wraps rather than widening it (FR-226).
        width: "min(360px, calc(100vw - 16px))",
        maxHeight: "min(70vh, 520px)",
        overflowX: "hidden",
        overflowY: "auto",
        padding: 0,
        borderRadius: 10,
        border: "1px solid var(--graview-edge)",
        background: "var(--graview-float)",
        boxShadow: "var(--graview-lift-high)",
        outline: "none",
      }}
    >
      <Suspense fallback={null}>
        <Pane calls={calls} remembers={remembers} close={() => popover.setOpen(false)} {...(seat !== undefined ? { seat } : {})} />
      </Suspense>
    </section>,
    mark,
  );
}
