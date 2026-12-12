/**
 * WHETHER THE KEYS ARE WRITING SOMEWHERE: a key typed into a field, a text
 * area, a choice or an editable region is the field's, never a shortcut's
 * (`/` for Find, on the scene and on the pages face).
 *
 * Read from the event, not from `document.activeElement`: a worker view
 * draws in a shadow root, and outside it the shadow host stands for the
 * field focused inside; the composed path still holds the field itself. A
 * frame (a guest, a view drawn where the page cannot read) holding the
 * keyboard leaves the `<iframe>` as the active element, and what it types
 * in cannot be seen from here, so a frame with the keyboard is writing.
 */
export function keysAreWriting(event: Event): boolean {
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  for (const at of path.length > 0 ? path : [event.target]) if (isWriting(at)) return true;
  // A key heard on the window or the document says nothing of where it was typed: the keyboard's place does.
  for (let at = typeof document === "undefined" ? null : document.activeElement; at; at = at.shadowRoot?.activeElement ?? null) {
    if (isWriting(at) || isFrame(at)) return true;
  }
  return false;
}

function isWriting(at: EventTarget | null): boolean {
  // Duck-typed, not `instanceof`: an element of a frame's own document is of another window's classes.
  const element = at as Element | null;
  if (!element || typeof element.localName !== "string" || typeof element.getAttribute !== "function") return false;
  if (element.localName === "input" || element.localName === "textarea" || element.localName === "select") return true;
  if ((element as HTMLElement).isContentEditable === true) return true;
  // jsdom keeps no `isContentEditable`: the attribute says it where the property is missing.
  const editable = element.getAttribute("contenteditable");
  return (element as HTMLElement).isContentEditable === undefined && editable !== null && editable.toLowerCase() !== "false";
}

const isFrame = (at: Element): boolean => at.localName === "iframe" || at.localName === "frame";
