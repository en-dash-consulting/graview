import type { PressCheck, PressFinding } from "./presses.js";

/*
 * A REVISION IS JUDGED ON WHAT IT CHANGED (HQ f-view-select-prefill). A
 * family's kept view drew 22 controls the check, tightened since it was
 * kept, now fails; an edit to its heading was refused over all 22, though
 * it touched none of them. A revision of a kept view is judged on the
 * controls it adds or changes: one that fails the same way in the kept
 * version — the same control, drawn the same, saying the same — is
 * `standing`, said as a problem and never a refusal, and the check is `ok`
 * while every other control does what it says. A control the revision
 * broke, or one it added that fails, still fails it.
 */
const keyOf = (one: PressFinding) => `${one.does}\u0000${one.element}\u0000${one.control}\u0000${one.says}`;

/** A revision's press check, judged against the kept version's: what failed there already is standing, not a problem. */
export function againstKept(revision: PressCheck, kept: PressCheck): PressCheck {
  const before = new Map<string, number>();
  for (const one of kept.controls) if (!one.ok) before.set(keyOf(one), (before.get(keyOf(one)) ?? 0) + 1);
  const controls = revision.controls.map((one) => {
    const left = one.ok ? 0 : (before.get(keyOf(one)) ?? 0);
    if (left === 0) return one;
    before.set(keyOf(one), left - 1);
    return { ...one, kept: true as const };
  });
  const problems = controls.filter((one) => !one.ok && !one.kept);
  const standing = controls.filter((one) => one.kept === true);
  const failing = problems.length === 0 ? "every one the revision adds or changes does what it says" : `${problems.length} ${problems.length === 1 ? "fails" : "fail"}`;
  const lines = [`Presses: ${controls.length} control${controls.length === 1 ? "" : "s"} pressed, ${failing}${standing.length > 0 ? `; ${standing.length} failed already in the kept version, and ${standing.length === 1 ? "is" : "are"} said, not refused` : ""}.`];
  for (const one of controls) lines.push(`  ${one.ok ? "ok   " : one.kept ? "KEPT " : "FAILS"} ${one.says}${one.kept ? " (as in the kept version)" : ""}`);
  return { ok: problems.length === 0, controls, problems, standing, text: `${lines.join("\n")}\n` };
}
