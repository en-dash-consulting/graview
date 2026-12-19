import type { AnySchema, Store } from "@graview/core";
import type { WorkerViewManifest } from "../host/manifest.js";
import { boundsBeside } from "../host/press.js";
import { kindsRead, sightIsTotal } from "../host/total.js";
import type { FieldBounds } from "../host/writes.js";
import type { TreeElement } from "./tree.js";

/*
 * WHAT THE HOST DRAWS ITS OWN WAY WHERE THE APP'S SIGHT IS NOT TOTAL, said
 * to the author before a person meets it: a slider, a number or a date
 * drawn over another range than its act's argument declares, and a slide
 * named by a word the manifest does not list.
 */

const BOUNDED = new Set(["range", "number", "date", "time", "datetime-local", "month", "week"]);

function* below(element: TreeElement): Generator<TreeElement> {
  for (const child of element.childNodes as unknown as TreeElement[]) {
    if (child.localName === undefined) continue;
    yield child;
    yield* below(child);
  }
}
const groupOf = (element: TreeElement): TreeElement | null => {
  for (let at = element.parentNode as unknown as TreeElement | null; at?.localName !== undefined; at = at.parentNode as unknown as TreeElement | null) if (at.localName === "fieldset" || at.getAttribute("role") === "group") return at;
  return null;
};
const holds = (group: TreeElement, element: TreeElement): boolean => [...below(group)].includes(element);

export function heldMoreClosely<S extends AnySchema>(root: TreeElement, store: Store<S>, manifest: WorkerViewManifest): readonly { readonly at: string; readonly key: string; readonly says: string }[] {
  if (sightIsTotal(store, kindsRead(manifest))) return [];
  const all = [...below(root)];
  const acts = all.filter((one) => one.getAttribute("data-act") !== null).map((one) => ({ one, group: groupOf(one), as: one.getAttribute("data-act")! }));
  const fields = all.flatMap((field) => {
    const name = field.getAttribute("name");
    const type = (field.getAttribute("type") ?? "text").toLowerCase();
    if (!name || field.localName !== "input" || !BOUNDED.has(type)) return [];
    const says = (one: "min" | "max" | "step") => (field.getAttribute(one) === null ? {} : { [one]: field.getAttribute(one)! });
    const bounds: FieldBounds = { type, ...says("min"), ...says("max"), ...says("step") };
    if (bounds.min === undefined && bounds.max === undefined && bounds.step === undefined) return [];
    const near = acts.filter(({ one, group }) => one === field || group === null || holds(group, field)).sort((a, b) => Number(b.one === field) - Number(a.one === field) || Number(b.group !== null) - Number(a.group !== null));
    return [{ name, bounds, acts: near.map(({ as }) => as) }];
  });
  const words = (one: Omit<FieldBounds, "type">) => (["min", "max", "step"] as const).flatMap((name) => (one[name] === undefined ? [] : [`${name} ${one[name]}`])).join(", ") || "no bounds";
  const out = new Map<string, { at: string; key: string; says: string }>();
  for (const [at, own] of boundsBeside(fields, store, manifest).entries()) {
    const { name, bounds } = fields[at]!;
    if (own) out.set(`bounds:${name}`, { at: `field ${name}`, key: `view-bounds:${manifest.name}:${name}`, says: `“${name}” is drawn with ${words(bounds)}, and in this app some records are read only by some members, so the host draws it with its act's argument's own: ${words(own)}. Say the range on the field in the declaration (min, max, step), and draw the view over the same.` });
  }
  const unlisted = manifest.present === true ? [...new Set(all.map((one) => one.getAttribute("data-slide") ?? "").filter((name) => name !== "" && !manifest.slides?.includes(name) && !store.graph.has(name)))] : [];
  if (unlisted.length > 0) out.set("slides", { at: "slides", key: `view-slides:${manifest.name}`, says: `Its slides ${unlisted.slice(0, 5).map((name) => `"${name.slice(0, 60)}"`).join(", ")} go by names its manifest does not list, so people presenting together follow them by number. List each in the manifest's slides (lower-case letters, digits and hyphens), or name a slide by a record's id.` });
  return [...out.values()];
}
