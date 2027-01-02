// @ts-expect-error — jsdom is the workspace's, and carries no types of its own.
import { JSDOM } from "jsdom";

/*
 * A DOCUMENT FOR REACT, IN NODE'S OWN REALM. Under vitest's jsdom
 * environment a `Uint8Array` is jsdom's, and the storage ports refuse one
 * as not bytes; a test that draws React over a real port imports this
 * first instead, so the page is jsdom's and every value is Node's.
 */
const dom: { window: Window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://ledger.test/" });
const globals = globalThis as Record<string, unknown>;
for (const name of ["window", "document", "navigator", "HTMLElement", "Node", "Element", "Event", "MutationObserver", "getComputedStyle"] as const) {
  if (globals[name] === undefined) globals[name] = name === "window" ? dom.window : (dom.window as unknown as Record<string, unknown>)[name];
}
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
