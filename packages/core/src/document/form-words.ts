import { canonicalize } from "./canonical.js";

/*
 * A VISITORS' FORM, SAID (Graview HQ feature:f-visitor-form-has-its-own-edit):
 * added, changed or taken away, in the one set of words `set-form` and
 * `remove-form` say and `diffDocuments` says of the same change however it
 * was made, a JSON patch on `forms` included.
 */

interface FormSaid {
  readonly act?: string;
  readonly title?: string;
  readonly [key: string]: unknown;
}
type Acts = Readonly<Record<string, { readonly title?: string } | undefined>> | undefined;

const named = (form: FormSaid | undefined, name: string): string => `“${form?.title ?? name}”`;
const actNamed = (acts: Acts, act: string | undefined): string => `“${(act !== undefined ? acts?.[act]?.title : undefined) ?? act ?? "an act"}”`;

/** A form for visitors made: what it is called and the act an answer runs. */
export const formAddedSentence = (name: string, form: FormSaid, acts: Acts): string => `A new form for visitors, ${named(form, name)}: whoever has its link may answer it, and each answer runs ${actNamed(acts, form.act)}.`;

/** A form for visitors changed: the act it runs, where that moved, else what it asks and says. */
export function formChangedSentence(name: string, was: FormSaid, now: FormSaid, acts: Acts, actsBefore: Acts = acts): string {
  if (was.act !== now.act) return `The form for visitors ${named(now, name)} now runs ${actNamed(acts, now.act)}, where it ran ${actNamed(actsBefore, was.act)}.`;
  if (was.role !== now.role) return `The form for visitors ${named(now, name)} now answers as ${now.role === undefined ? "a visitor" : `the “${String(now.role)}” role`}.`;
  if (canonicalize(was.fields ?? null) !== canonicalize(now.fields ?? null)) return `The form for visitors ${named(now, name)} asks for other fields now.`;
  return `What the form for visitors ${named(now, name)} says changes.`;
}

/** A form for visitors taken away. */
export const formRemovedSentence = (name: string, form: FormSaid | undefined): string => `The form for visitors ${named(form, name)} is removed: its link no longer takes answers.`;

/** Each form for visitors a change adds, changes or takes away, in the order the forms stand. */
export function formSentences(before: Readonly<Record<string, FormSaid>> | undefined, after: Readonly<Record<string, FormSaid>> | undefined, acts: Acts, actsBefore: Acts = acts): string[] {
  const out: string[] = [];
  for (const name of new Set([...Object.keys(after ?? {}), ...Object.keys(before ?? {})])) {
    const [was, now] = [before?.[name], after?.[name]];
    if (canonicalize(was ?? null) === canonicalize(now ?? null)) continue;
    if (!was) out.push(formAddedSentence(name, now!, acts));
    else if (!now) out.push(formRemovedSentence(name, was));
    else out.push(formChangedSentence(name, was, now, acts, actsBefore));
  }
  return out;
}
