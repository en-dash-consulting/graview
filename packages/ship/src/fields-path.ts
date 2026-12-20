/*
 * WHERE A PAGE FETCHES THE LONG TEXT AN OPEN SENT AS PREVIEWS (Graview HQ
 * feature:f-page-keeps-its-copy): the route, and how its ids are said.
 * Read by the handler and by `openRemote` alike, so it carries nothing else.
 */
/** Where a page fetches the whole long text an open sent as previews (`openDeferAbove`). */
export const FIELDS_PATH = "/graview/fields";

/** The record ids `?ids=a,b` names, and each `?id=` whole (an id that holds a comma), each once. */
export function idsOf(url: URL): string[] {
  const listed = url.searchParams.getAll("ids").flatMap((one) => one.split(","));
  return [...new Set([...listed, ...url.searchParams.getAll("id")].filter((one) => one.length > 0))];
}

/** The query that asks `/graview/fields` for these ids: `ids=` for those with no comma, `id=` for each that has one. */
export function idsQuery(ids: readonly string[]): string {
  const plain = ids.filter((id) => !id.includes(","));
  const whole = ids.filter((id) => id.includes(","));
  return [...(plain.length > 0 ? [`ids=${plain.map(encodeURIComponent).join(",")}`] : []), ...whole.map((id) => `id=${encodeURIComponent(id)}`)].join("&");
}
