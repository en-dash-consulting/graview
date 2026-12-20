import type { GuestRefusal } from "../protocol.js";
import { createGuestAsks, type GuestAsksOptions } from "./asks.js";
import type { PressedField } from "./writes.js";

/*
 * A VISITOR FORM SENT BY A PRESS IN A WORKER VIEW (HQ
 * feature:f-frame-view-window-open-form-file), fetched with the first such
 * press: `<button data-form="rsvp">`, whose scope's fields — the nearest
 * `fieldset` or `role="group"`, else the whole view — are the form's, by
 * name. The press is the host's own to see, so nothing of it waits on the
 * view's word; the form goes the way a frame's `guest.submitForm` does.
 */

/** The fields a press on `button` sends, by name: what they hold, and what the host knows of who put it there. */
export function formValues(button: Element, root: Element, fields: readonly PressedField[]): { readonly values: Readonly<Record<string, unknown>>; readonly theirs: boolean } {
  const scope = button.closest("fieldset, [role='group']") ?? root;
  const boxes = new Map<string, HTMLInputElement[]>();
  for (const one of scope.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name]')) boxes.set(one.name, [...(boxes.get(one.name) ?? []), one]);
  const values: Record<string, unknown> = {};
  for (const { name, value } of fields) Object.defineProperty(values, name, { value, enumerable: true, configurable: true, writable: true });
  /* Several boxes of one name are one answer, the values of those ticked; a select that takes several, the same. */
  for (const [name, all] of boxes) if (all.length > 1) values[name] = all.filter((one) => one.checked).map((one) => one.value);
  const lists = scope.querySelectorAll<HTMLSelectElement>("select[multiple][name]");
  for (const one of lists) values[one.name] = [...one.selectedOptions].map((option) => option.value);
  /* All of it typed by the person, or empty: nothing in it is the view's. */
  const theirs = boxes.size === 0 && lists.length === 0 && fields.every((field) => field.empty || (field.typed && !field.chosen && !field.from && !field.bounds));
  return { values, theirs };
}

export interface FormPresses {
  send(form: string, values: Readonly<Record<string, unknown>>, options: { readonly shown: boolean; readonly signal: AbortSignal }): Promise<{ readonly ok: true; readonly intent: string } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string }>;
}

export function createFormPresses(options: Omit<GuestAsksOptions, "press" | "showsForm">): FormPresses {
  let shown = false;
  const ask = createGuestAsks({ ...options, press: { take: () => Promise.resolve("yes"), used: () => undefined }, showsForm: () => shown });
  return {
    async send(form, values, by) {
      shown = by.shown;
      const answer = await ask({ type: "submit-form", form, values }, { record: () => undefined, signal: by.signal });
      if (answer.ok) return { ok: true, intent: "said" in answer ? [answer.said, answer.next].filter(Boolean).join(" ") : "" };
      const reason: GuestRefusal = answer.reason === "undeclared" || answer.reason === "rate-limited" || answer.reason === "declined" || answer.reason === "malformed" || answer.reason === "refused" ? answer.reason : "failed";
      return { ok: false, reason, message: answer.message };
    },
  };
}
