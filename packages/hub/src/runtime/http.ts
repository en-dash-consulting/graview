
import type { AppAnswerTo, AppQuestion, Refused } from "./types.js";

/*
 * ONE QUESTION CARRIED OVER HTTP to a `graview serve` or `preview` that holds
 * the store: POST the question to its `/graview/universe`, as the seat its
 * own door and seat headers say. The server answers with `answerInApp` as
 * that seat; the principal is never taken from the body.
 */

/** Where a serving app answers one universe question. */
export const UNIVERSE_PATH = "/graview/universe";

export async function askOverHttp<Q extends AppQuestion>(
  base: string,
  question: Q,
  options: { readonly headers?: Readonly<Record<string, string>>; readonly signal?: AbortSignal; readonly fetch?: typeof fetch } = {},
): Promise<AppAnswerTo<Q> | Refused> {
  const url = `${base.endsWith("/") ? base.slice(0, -1) : base}${UNIVERSE_PATH}`;
  const response = await (options.fetch ?? fetch)(url, { method: "POST", headers: { "content-type": "application/json", ...(options.headers ?? {}) }, body: JSON.stringify(question), ...(options.signal ? { signal: options.signal } : {}) });
  const body = (await response.json().catch(() => null)) as (AppAnswerTo<Q> & { refused?: string }) | { refused: string } | null;
  if (!response.ok || body === null) return { refused: body && typeof body.refused === "string" ? body.refused : `The app answered ${response.status}.` };
  return body as AppAnswerTo<Q>;
}

