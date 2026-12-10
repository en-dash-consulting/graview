import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * EVERY HARNESS TELLS THE WATCH IT TAKES THE KEYBOARD OFF. The watch judges
 * a press a second or two after it (keyboard-lands-nowhere), and a harness
 * that blurred the focused control in between, so the keys that follow are
 * the page's, had its own blur charged to the press before it when the next
 * step was slow. So a harness blurs through `takeKeyboardOff`
 * (`scripts/lib/leave.mjs`), which says `leave()` to the watch first, or
 * says it itself just before, inside a page's own script.
 */
const scripts = resolve(__dirname, "../scripts");
/** Any blur: the focused element's in the page, or a locator's or a handle's from the harness. */
const BLUR = /\.blur\??\.?\(\s*\)/;
const SAID = /__graviewWatch\??\.leave\b/;
/** Where the blur is the helper itself. */
const OWN = new Set(["lib/leave.mjs"]);

describe("the harnesses", () => {
  it("blur only after telling the watch the keyboard is taken off on purpose", () => {
    const files = [
      ...readdirSync(scripts).filter((file) => file.endsWith(".mjs")),
      ...readdirSync(resolve(scripts, "lib")).filter((file) => file.endsWith(".mjs")).map((file) => `lib/${file}`),
    ].filter((file) => !OWN.has(file));
    const unsaid = files.flatMap((file) => {
      const lines = readFileSync(resolve(scripts, file), "utf8").split("\n");
      return lines.flatMap((line, index) => {
        if (!BLUR.test(line)) return [];
        const before = lines.slice(Math.max(0, index - 3), index + 1).join("\n");
        return SAID.test(before) ? [] : [`scripts/${file}:${index + 1}: ${line.trim().slice(0, 100)}`];
      });
    });
    expect(unsaid).toEqual([]);
  });
});
