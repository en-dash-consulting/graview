/*
 * A WEBGL CONTEXT ASKED FOR AND NOT GIVEN (Graview HQ
 * feature:f-frame-view-poster-for-pictures).
 *
 * A browser that pictures a page often has no WebGL: a frame's page that
 * asks a canvas for a `webgl` or `webgl2` context there is handed `null`,
 * and draws a blank or a fallback of its own that says nothing of why. The
 * frame's client watches its own document's canvases ask for one, and says
 * once that none came, so its host can say so and draw the still the view
 * names in its place.
 *
 * It only watches what the page asks of its own canvases and what it is
 * handed back: the page is handed the same context it would be without it,
 * and nothing of the host's is reached. A canvas already holding a context
 * of another sort is handed `null` for WebGL in every browser, so a null
 * there is not counted, and a page that falls back from WebGL 2 to WebGL in
 * the same turn is drawn: it is said only where no WebGL context was given
 * by the end of that turn.
 *
 * This module has no imports: the client bundle carries it.
 */

const WEBGL = new Set(["webgl", "webgl2", "experimental-webgl"]);

interface CanvasKind {
  readonly prototype: { getContext(type: string, ...rest: unknown[]): unknown };
}

interface Watch {
  /** A WebGL context was handed to some canvas of this document. */
  given: boolean;
  /** One was asked for, and none was handed. */
  refused: boolean;
  /** Whether it has been said. */
  said: boolean;
  readonly heard: Set<() => void>;
}

const watches = new WeakMap<object, Watch>();

/**
 * Watch the canvases of `at` (a window, or a worker's global) ask for
 * WebGL, once for each; `heard` is called once, where one asked and none was
 * given — at once, where that was so before it was handed. Returns what
 * stops `heard` being called.
 */
export function watchWebgl(at: object, heard?: () => void): () => void {
  let watch = watches.get(at);
  if (!watch) {
    const made: Watch = { given: false, refused: false, said: false, heard: new Set() };
    watch = made;
    watches.set(at, made);
    /* Canvases handed a context of any sort: asked for WebGL after it, `null` is every browser's answer. */
    const holding = new WeakSet<object>();
    const here = at as { HTMLCanvasElement?: CanvasKind; OffscreenCanvas?: CanvasKind; setTimeout?: (run: () => void, ms: number) => unknown };
    const later = typeof here.setTimeout === "function" ? (run: () => void) => here.setTimeout!(run, 0) : (run: () => void) => void Promise.resolve().then(run);
    const say = () => {
      if (made.said || made.given || !made.refused) return;
      made.said = true;
      for (const one of [...made.heard]) one();
    };
    for (const Canvas of [here.HTMLCanvasElement, here.OffscreenCanvas]) {
      const prototype = Canvas?.prototype;
      if (!prototype || typeof prototype.getContext !== "function") continue;
      const asked = prototype.getContext;
      prototype.getContext = function getContext(this: object, type: string, ...rest: unknown[]): unknown {
        const held = holding.has(this);
        const context = asked.call(this, type, ...rest);
        const webgl = typeof type === "string" && WEBGL.has(type.toLowerCase());
        if (context !== null && context !== undefined) {
          holding.add(this);
          if (webgl) made.given = true;
        } else if (webgl && !held && !made.refused) {
          made.refused = true;
          later(say);
        }
        return context;
      };
    }
  }
  if (!heard) return () => undefined;
  const one = watch;
  if (one.said) heard();
  else one.heard.add(heard);
  return () => void one.heard.delete(heard);
}
