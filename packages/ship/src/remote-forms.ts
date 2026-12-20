import type { HostForms, VisitorFormAnswer } from "@graview/core";
import { servedAddress } from "./seat-headers.js";

/**
 * THE CLIENT HALF OF A VISITOR FORM SENT FROM INSIDE A VIEW (HQ
 * feature:f-frame-view-window-open-form-file): a page's `forms` over a
 * served store. The server mints the visitor, holds the answer to the
 * form's own fields and runs it as its page's own answer is run
 * (`POST /graview/forms/<name>`); nothing of the record made comes back.
 */
export const FORMS_PATH = "/graview/forms";

export interface RemoteFormsOptions {
  /** Where the server is, as `openRemote` is told. */
  readonly url: string;
  /** Every header the server needs: the seat headers (`seatHeaders`) and the host's own `authorization`. */
  readonly headers?: Readonly<Record<string, string>>;
  readonly fetch?: typeof fetch;
  /** Where each form's own page is, where the host serves one: what a view's `guest.openForm` opens. Left out, none is opened. */
  readonly href?: (form: string) => string | undefined;
}

export function remoteForms(options: RemoteFormsOptions): HostForms {
  const doFetch = options.fetch ?? fetch;
  const keyed = servedAddress(options.url, options.headers);
  const headers = { "content-type": "application/json", ...keyed.headers };
  return {
    ...(options.href ? { href: options.href } : {}),
    async submit(form, values, { view }): Promise<VisitorFormAnswer> {
      try {
        const response = await doFetch(`${keyed.url}${FORMS_PATH}/${encodeURIComponent(form)}`, { method: "POST", headers, body: JSON.stringify({ values, via: `view:${view}` }) });
        const answer = (await response.json().catch(() => ({}))) as { said?: unknown; next?: unknown; error?: unknown };
        if (response.ok && typeof answer.said === "string") return { ok: true, said: answer.said, ...(typeof answer.next === "string" ? { next: answer.next } : {}) };
        if (response.status === 429) return { ok: false, sentence: "Too many answers at once. Try again in a moment." };
        return { ok: false, sentence: typeof answer.error === "string" ? answer.error : "The form could not be sent. Try again in a moment." };
      } catch {
        return { ok: false, sentence: "The form could not be sent. Try again in a moment." };
      }
    },
  };
}
