/*
 * WHETHER A PERSON PRESSED IN A FRAME (HQ
 * feature:f-frame-view-window-open-form-file). A press inside a frame is
 * the frame's to see, never the host's, and what the frame says of one is
 * no evidence. What the page has of its own is that the browser counts the
 * window as just acted in, and that the keyboard is in this frame. Where
 * the page itself was pressed in that time, or one press has answered
 * already, the two do not say it was here and now: it is `unsure`, and the
 * host asks the person.
 */
export type Pressed = "yes" | "unsure" | "no";

/** The longest a browser counts a window as just acted in. */
const COUNTS_MS = 5_000;
/** How long a press in a frame may take to be known to the page. */
const HEARD_MS = 150;

export interface FramePress {
  /** Whether a person has just pressed in the frame, and takes the press: one is good for one thing. */
  take(): Promise<Pressed>;
  /** Something was opened by the press: where the browser counts it as used up, the next one it counts is another. */
  used(): void;
  dispose(): void;
}

export function watchFramePress(window: Window, iframe: HTMLIFrameElement, now: () => number = Date.now): FramePress {
  /* The last press in the page itself, or one of the frame's that has answered. */
  let spent = -Infinity;
  const heard = (event: Event) => {
    if (event.isTrusted) spent = now();
  };
  const types = ["pointerdown", "pointerup", "keydown", "click"] as const;
  for (const type of types) window.addEventListener(type, heard, { capture: true, passive: true });
  const inFrame = () => (iframe.getRootNode() as Document | ShadowRoot).activeElement === iframe;
  const acted = () => window.navigator.userActivation?.isActive;
  return {
    async take() {
      if (!(inFrame() && acted() === true)) await new Promise((after) => setTimeout(after, HEARD_MS));
      if (!inFrame() || acted() === false) return "no";
      const sure = acted() === true && now() - spent > COUNTS_MS;
      spent = now();
      return sure ? "yes" : "unsure";
    },
    used() {
      if (acted() === false) spent = -Infinity;
    },
    dispose() {
      for (const type of types) window.removeEventListener(type, heard, { capture: true });
    },
  };
}
