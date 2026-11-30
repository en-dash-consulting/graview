import { admit, askWithin, reachAll, readable, darkSaid } from "./fan.js";
import { isRefused, type AppAddress, type AppCloud, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * ONE APP'S CLOUD, FOR THE GRAVERSE PAGE (Graview HQ feature:f-graverse-page):
 * the records this seat sees in one app, asked live where its store is, as
 * the seat it holds there, capped at the host's `cloudPoints`. Nothing is
 * kept. An app outside the seat's reach is refused in the same words as an
 * app that does not exist, so nothing is said of it.
 */
export async function appCloud<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, address: string): Promise<AppCloud | Refused> {
  const admitted = await admit(host, seat, "cloud");
  if (isRefused(admitted)) return admitted;
  const wanted = address.toLowerCase();
  const app = (await reachAll(host, seat)).find((one) => one.address.toLowerCase() === wanted || (one.aliases ?? []).some((alias) => alias.toLowerCase() === wanted));
  if (!app) return { refused: `No app at ${address} is in reach.` };
  if (!readable(app)) return { refused: darkSaid(app) };
  let principal;
  try {
    principal = await host.seatIn(seat, app.address as AppAddress);
  } catch {
    return { refused: `${app.name} could not be opened.` };
  }
  if (isRefused(principal)) return principal;
  const limits = admitted.limits;
  const asked = await askWithin(host, seat, app, principal, { q: "cloud", most: limits.cloudPoints, budget: limits.questionBudget }, limits.perAppMs * 2);
  if ("slow" in asked) return { refused: `${app.name} was slow to answer. Come near it again to ask once more.` };
  if ("refused" in asked) return { refused: asked.refused };
  return asked.answer;
}
