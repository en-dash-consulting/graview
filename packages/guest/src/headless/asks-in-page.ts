/*
 * WHICH OF ITS HOST'S CALLS A FRAME'S PAGE MAKES (HQ
 * feature:f-frame-view-window-open-form-file), read from its text: each of
 * a guest's — `guest`, or what `connectGuest()` or `GraviewGuest.connect()`
 * was kept as — with the field or the form it names, where it names one
 * outright. A call under another name is not found, and is judged where it
 * is made, on the page.
 */
export interface AsksIn {
  /** The field each `open` names; undefined for one worked out as it runs. */
  readonly open: readonly (string | undefined)[];
  readonly openForm: readonly (string | undefined)[];
  readonly submitForm: readonly (string | undefined)[];
  /** The field each `file` names. */
  readonly file: readonly (string | undefined)[];
  readonly onViewport: boolean;
  /** Whether it asks for a part of itself to be brought into sight (`guest.scrollTo`). */
  readonly scrollTo: boolean;
  readonly any: boolean;
}

const once = (all: readonly (string | undefined)[]) => [...new Set(all)];

export function asksIn(page: string): AsksIn {
  const source = page.slice(0, 8_000_000).replace(/<!--[\s\S]*?-->/g, " ");
  const guests = new Set(["guest"]);
  for (const [, name] of source.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:connectGuest|(?:window\.)?GraviewGuest\s*\.\s*connect)\s*\(/g)) guests.add(name!);
  const of = [...guests].map((name) => name.replace(/\$/g, "\\$&")).join("|");
  /* What follows each call's bracket, as far as a name in it could be. */
  const after = (call: string) => [...source.matchAll(new RegExp(`(?<![\\w$.])(?:${of})\\s*\\.\\s*${call}\\s*\\(`, "g"))].map((one) => source.slice(one.index + one[0].length, one.index + one[0].length + 400));
  const first = (text: string) => /^\s*(["'`])([^"'`$]{1,100})\1/.exec(text)?.[2];
  const open = after("open").map((text) => /^\s*\{[^}]*\bfield\s*:\s*(["'`])([^"'`$]{1,100})\1/.exec(text)?.[2]);
  const file = after("file").map((text) => /^[^,;]{1,200},\s*(["'`])([^"'`$]{1,100})\1/.exec(text)?.[2]);
  const openForm = after("openForm").map(first);
  const submitForm = after("submitForm").map(first);
  const onViewport = after("onViewport").length > 0;
  const scrollTo = after("scrollTo").length > 0;
  return { open: once(open), openForm: once(openForm), submitForm: once(submitForm), file: once(file), onViewport, scrollTo, any: onViewport || scrollTo || [open, file, openForm, submitForm].some((all) => all.length > 0) };
}

/**
 * Whether a frame's page asks for a WebGL context, read from its text (Graview
 * HQ feature:f-frame-view-poster-for-pictures): `getContext("webgl2")` or
 * `"webgl"` said outright, or three's `WebGLRenderer`. A browser that pictures
 * a page has no WebGL, so what such a page draws there is its poster, or a blank.
 */
export function asksForWebgl(page: string): boolean {
  const source = page.slice(0, 8_000_000).replace(/<!--[\s\S]*?-->/g, " ");
  return /\bgetContext\s*\(\s*(["'`])(?:webgl2?|experimental-webgl)\1/i.test(source) || /\bWebGL(?:1|2)?Renderer\b/.test(source);
}
