/*
 * WHICH GENERIC FAMILY A KNOWN FACE IS DRAWN LIKE: the one knowledge a
 * document's stack (`stackOf`) and a brand's typography (`typographyOf`)
 * share, so a stack of only Lora falls back to the reader's serif on both
 * paths, and a stack of only Fira Code to their monospace. Imports nothing,
 * so the look a page draws with carries it without the document's fonts.
 */

const lower = (names: readonly string[]) => new Set(names.map((name) => name.toLowerCase()));

/** The faces on `DOCUMENT_FONTS` and `SYSTEM_FONTS` drawn with serifs. */
const SERIF_FACES = lower(["Source Serif 4", "IBM Plex Serif", "Fraunces", "Lora", "Merriweather", "Playfair Display", "EB Garamond", "Libre Baskerville", "Literata", "Crimson Pro", "Georgia", "Times New Roman", "Times", "Iowan Old Style", "Palatino", "Palatino Linotype", "Charter", "Cambria", "Baskerville"]);
/** The faces on `DOCUMENT_FONTS` and `SYSTEM_FONTS` of even width. */
const MONO_FACES = lower(["IBM Plex Mono", "JetBrains Mono", "Source Code Pro", "Fira Code", "Menlo", "Monaco", "Consolas", "SF Mono", "SFMono-Regular", "Courier New"]);

/** The families a stack names, in order, unquoted. */
export function familiesIn(stack: string): readonly string[] {
  return stack
    .split(",")
    .map((family) => family.trim().replace(/^["']|["']$/g, "").trim())
    .filter((family) => family.length > 0);
}

/** The generic family the known faces a stack names are drawn like — `monospace` where any is of even width, else `serif` where any has serifs — or none where it names no face known here. */
export function genericOfFaces(stack: string): "monospace" | "serif" | undefined {
  const faces = familiesIn(stack).map((family) => family.toLowerCase());
  if (faces.some((face) => MONO_FACES.has(face))) return "monospace";
  if (faces.some((face) => SERIF_FACES.has(face))) return "serif";
  return undefined;
}
