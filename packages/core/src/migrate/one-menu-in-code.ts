import type { HandChange, SourceFile } from "./registry.js";
import { closing, codeOnly, keysNamed, lineAt, valueEnd } from "./source.js";

/*
 * ONE MENU, IN CODE (0.3.0). A host handed the bar two lists — `appMenu`
 * rows and `hostActions` — to `mount`, `<Embed>`, `PagesApp` and the Shell;
 * now it hands one menu, `menu: { app?, workspace?, global? }`, each section
 * `{ rows }`, and a handle's `setAppMenu` and `setHostActions` are one
 * `setMenu`. Both lists were about the app, so both go under `app`; a row
 * about the person (their account, Sign out) belongs under `global`.
 */

export function oneMenuInCode({ text }: SourceFile): HandChange[] {
  if (!/\b(hostActions|appMenu|setHostActions|setAppMenu)\b/.test(text)) return [];
  const code = codeOnly(text);
  const changes: HandChange[] = [];
  for (const key of ["hostActions", "appMenu"]) {
    for (const at of keysNamed(code, key, { attribute: true })) {
      const attribute = code.slice(at.keyStart + key.length).trimStart().startsWith("=");
      if (attribute) {
        // A JSX attribute: hostActions={rows}.
        if (code[at.valueStart] !== "{") continue;
        const close = closing(code, at.valueStart);
        if (close === -1) continue;
        const rows = text.slice(at.valueStart + 1, close).trim();
        changes.push({
          line: lineAt(text, at.keyStart),
          says: `${key} is one menu's rows now: write menu={{ app: { rows: ${rows} } }} for ${text.slice(at.keyStart, close + 1)}${key === "hostActions" ? ", beside appMenu's rows in the same section" : ""} (a row about the person, like Sign out, goes under global).`,
          write: `menu={{ app: { rows: ${rows} } }}`,
        });
        continue;
      }
      const end = valueEnd(code, at.valueStart);
      const rows = text.slice(at.valueStart, end).trim();
      if (rows === "") continue;
      changes.push({
        line: lineAt(text, at.keyStart),
        says: `${key} is one menu's rows now: write menu: { app: { rows: ${rows} } } for ${text.slice(at.keyStart, end).replace(/\s+/g, " ")}${key === "hostActions" ? ", beside appMenu's rows in the same section" : ""} (a row about the person, like Sign out, goes under global).`,
        write: `menu: { app: { rows: ${rows} } }`,
      });
    }
  }
  for (const [name, section] of [["setHostActions", "app"], ["setAppMenu", "app"]] as const) {
    for (const match of code.matchAll(new RegExp(`\\.${name}\\s*\\(`, "g"))) {
      const open = match.index + match[0].length - 1;
      const close = closing(code, open);
      if (close === -1) continue;
      const rows = text.slice(open + 1, close).trim();
      changes.push({
        line: lineAt(text, match.index),
        says: `handle.${name} is handle.setMenu now: write .setMenu({ ${section}: { rows: ${rows} } }), with the menu's other sections as they are, since setMenu sets the whole menu.`,
        write: `.setMenu({ ${section}: { rows: ${rows} } })`,
      });
    }
  }
  return changes.sort((a, b) => a.line - b.line);
}
