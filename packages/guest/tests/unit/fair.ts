import { Store } from "@graview/core";
import { runVisitorForm } from "@graview/core/forms";
import type { HostForms } from "@graview/core";
import { fairApp, fairSeed } from "../../../../scripts/fixtures/fair-app.js";

export { committee, fairApp, fairSeed, passerBy, PRICES } from "../../../../scripts/fixtures/fair-app.js";

export const fair = () => new Store({ schema: fairApp.schema, mutations: fairApp.mutations ?? [], policy: fairApp.policy!, snapshot: fairSeed as never });

/** The page's forms over the store it holds: each answer taken as a visitor made for it. */
export function formsOver(store: ReturnType<typeof fair>): HostForms & { readonly sent: { form: string; view: string }[] } {
  const sent: { form: string; view: string }[] = [];
  let made = 0;
  return {
    sent,
    declared: fairApp.forms!,
    href: (form) => `https://fair.example/forms/${form}`,
    submit(form, values, { view }) {
      sent.push({ form, view });
      return Promise.resolve(runVisitorForm({ app: fairApp as never, store: store as never, form, values, id: `form:${(made += 1)}`, view }));
    },
  };
}
