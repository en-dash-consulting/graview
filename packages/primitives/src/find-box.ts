import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { keysAreWriting } from "./writing.js";

/*
 * THE SEARCH BOX IN THE BAR, AS ANY FACE DRAWS IT: its look, and the keys
 * that reach it from anywhere. An app's Find (`find.tsx`) and a host's own
 * page (`host-bar.tsx`, Graview HQ feature:f-host-pages-wear-the-bar) put
 * theirs in the same place on the same bar.
 */

/** The box's look: 30px tall, its edge the accent while it holds words. */
export const findBoxStyle = (held: boolean): CSSProperties => ({
  width: "100%",
  boxSizing: "border-box",
  minWidth: 0,
  height: 30,
  // Room at its end for the shortcut the bar says over it until it is used.
  padding: "0 var(--graview-bar-find-end, 10px) 0 10px",
  font: "inherit",
  fontSize: "0.875rem",
  color: "var(--graview-ink)",
  background: "var(--graview-panel)",
  border: `1px solid ${held ? "var(--graview-accent)" : "var(--graview-edge)"}`,
  borderRadius: 8,
});

/**
 * `/` OR ⌘K, FROM ANYWHERE. ⌘K is a chord nobody types into a field, so
 * it works from one; `/` is a character, so it only reaches the box when
 * the keys are not already somewhere writing. Inside an embed, on
 * somebody else's page, only a key pressed in the embed or on nothing at
 * all is the box's (`/` only in the embed), and one the host's page
 * already answered is not: ⌘K
 * in the host's own editor stays the editor's, and of two embeds the
 * first to answer has it (FR-131).
 */
export function useFindKey(input: RefObject<HTMLInputElement | null>, onHeard: () => void): void {
  const heard = useRef(onHeard);
  heard.current = onHeard;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const chord = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!chord && !slash) return;
      const box = input.current;
      if (!box) return;
      const root = box.closest("[data-graview-embed]");
      const target = event.target;
      const nowhere = target === document.body || target === document.documentElement || target === window;
      // `/` is a character the host's page may want (a browser's quick find): inside an embed it is the box's only from within.
      if (root && !((chord && nowhere) || (target instanceof Node && root.contains(target)))) return;
      // Where the key was typed, a worker view's shadow root or a guest's frame included: `document.activeElement` names only their host.
      if (slash && keysAreWriting(event)) return;
      event.preventDefault();
      // The bar keeps the box put away until it is asked for (Graview HQ feature:f-one-menu-as-drawn).
      if (box.getClientRects().length === 0) {
        const bar = box.closest<HTMLElement>("[data-graview-app-bar]");
        // Shown at once, so the keyboard is in the box before the next key; the bar's own state follows the event.
        bar?.setAttribute("data-finding", "");
        bar?.dispatchEvent(new CustomEvent("graview:open-find")); // OPEN_FIND_EVENT (app-bar.tsx)
      }
      box.focus({ preventScroll: true });
      box.select();
      heard.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [input]);
}
