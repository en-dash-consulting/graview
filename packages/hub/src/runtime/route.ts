import { isoToday, weekdayAsRead, type Principal } from "@graview/core";
import { admit, askWithin, counted, named, reachAll, readable, seatsIn, some, urlIn } from "./fan.js";
import { UNTRUSTED } from "./find.js";
import { routable, shapeSeenBy, type AppShape, type RouteSummary } from "./shape.js";
import { isRefused, type AppAddress, type AppRouteCandidates, type ReachedApp, type Refused, type RouteAnswer, type RouteCandidate, type UniverseHost, type UniverseSeat } from "./types.js";
import { CLOSE, closeCount, dayNamed, namingWords, plainConfidences, scoreApp, type Scored } from "./words.js";

/*
 * ROUTE: WHICH APP, WHICH RECORD, WHICH ACT (moved from Graview Cloud's
 * connector, `mcp/route.ts`, its plain matching unchanged).
 *
 * The person names no app ("change tomorrow's family dinner to be pizza");
 * route takes what they said and names, across every app the seat reaches,
 * the app, the records and an act the seat may run there, ranked. It never
 * acts.
 *
 *  1. Admit; reach; the kept shapes, each trimmed to the seat it holds there.
 *  2. Score every app's shape against the sentence's words (a day said is read
 *     against each app's own today, in the app). Open the best few.
 *  3. Each opened app answers the `route` question as the seat: its best
 *     records, and for each the first act that fits that its store says the
 *     seat may run, nothing run.
 *  4. Plain confidences. When several are close, the host's tie-break (if it
 *     has one) reorders the close ones only; a refusal leaves plain order
 *     standing and says why.
 */

/** A summary for an app with no shape yet: matched by its name alone until a later call builds one. */
const byName = (app: ReachedApp): RouteSummary => ({ shape: 0, name: app.name, about: "", zone: null, kinds: [], acts: [] });

/** A day as an answer says it: "Thursday, Nov 12 (tomorrow)". */
const daySaid = (day: string, phrase?: string) => `${weekdayAsRead(day)}${phrase && !/^\d/.test(phrase) ? ` (${phrase})` : ""}`;

interface Opened {
  readonly app: ReachedApp;
  readonly summary: RouteSummary;
  readonly scored: Scored;
  readonly answer: AppRouteCandidates;
}

export interface RouteOptions {
  /** The host's note on text people wrote; `UNTRUSTED` when unsaid. */
  readonly untrusted?: string;
  /** The person's own time zone, when the host knows it: a day said is read against their today. */
  readonly zone?: string;
}

export async function route<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, saidGiven: string, options: RouteOptions = {}): Promise<RouteAnswer | Refused> {
  const admitted = await admit(host, seat, "route");
  if (isRefused(admitted)) return admitted;
  const limits = admitted.limits;
  const said = saidGiven.trim().slice(0, 500);
  const untrusted = options.untrusted ?? UNTRUSTED;
  const reach = (await reachAll(host, seat)).filter(readable);
  const nothing = (lead: string): RouteAnswer => ({ said, ranked: "plain", candidates: [], reached: reach.length, lead, untrusted });
  if (reach.length === 0) return nothing("No apps that this seat can reach.");

  // 1–2. Every app scored on its shape as kept; only those with a score are given a seat and scored again on what that seat may see of it.
  const kept = await host.shapes(reach).catch(() => new Map<AppAddress, AppShape>());
  const words = namingWords(said);
  const dayWasSaid = dayNamed(said, isoToday(options.zone)) !== null;
  const first = reach.map((app) => {
    const shape = kept.get(app.address);
    return { app, shape, scored: scoreApp(shape ? routable(shape) : byName(app), words, dayWasSaid) };
  });
  const worth = reach.length === 1 ? first : first.filter((one) => one.scored.score > 0);
  const seats = await seatsIn(
    host,
    seat,
    worth.map((one) => one.app),
    limits.concurrent,
  );
  const ranked = worth
    .flatMap((one) => {
      const principal = seats.get(one.app.address)!;
      if (isRefused(principal)) return [];
      const summary = one.shape ? routable(shapeSeenBy(one.shape, principal)) : byName(one.app);
      return [{ app: one.app, principal, summary, scored: scoreApp(summary, words, dayWasSaid) }];
    })
    .sort((x, y) => y.scored.score - x.scored.score);
  const opening = (reach.length === 1 ? ranked : ranked.filter((r) => r.scored.score > 0)).slice(0, limits.routeOpens);

  // 3. Each opened app answers as the seat: its records, and the act it may run on each.
  const deadline = Date.now() + limits.callMs;
  const opened = (
    await some(opening, limits.concurrent, async (one): Promise<Opened | null> => {
      const got = await askWithin(host, seat, one.app, one.principal as Principal, { q: "route", said, most: limits.routeRecords, ...(admitted.readOnly ? { readOnly: true } : {}), ...(options.zone ? { zone: options.zone } : {}), budget: limits.questionBudget }, Math.min(limits.perAppMs, deadline - Date.now()));
      return "answer" in got ? { app: one.app, summary: one.summary, scored: one.scored, answer: got.answer } : null;
    })
  ).filter((one): one is Opened => one !== null);

  type Building = { candidate: Omit<RouteCandidate, "confidence" | "why">; about: string; score: number };
  const building: Building[] = [];
  for (const one of opened) {
    const name = one.summary.name || one.app.name;
    const head = one.scored.why.length ? `${name}: ${one.scored.why.join(", ")}` : name;
    for (const r of one.answer.records) {
      const on = r.day ? ` is on ${daySaid(r.day, one.answer.day?.phrase)}` : "";
      building.push({
        candidate: { app: named(one.app), records: [{ id: r.id, kind: r.kind, label: r.label, url: urlIn(one.app, r.path), ...(r.day ? { day: r.day } : {}) }], act: r.act, score: one.scored.score + r.score },
        about: `${head}; “${r.label}” (${r.noun})${on || " matches the words said"}`,
        score: one.scored.score + r.score,
      });
    }
    // No record matched: the app alone is a candidate only when its own words matched (a day said is not enough), or it is the only app.
    if (one.answer.records.length === 0 && (one.scored.score >= 1 || reach.length === 1)) {
      building.push({ candidate: { app: named(one.app), records: [], act: one.answer.alone.act, score: one.scored.score + one.answer.alone.score }, about: `${head}; no record matches`, score: one.scored.score + one.answer.alone.score });
    }
  }
  const best = building.sort((x, y) => y.score - x.score).slice(0, limits.routeCandidates);
  const day = opened.find((one) => one.answer.day)?.answer.day ?? null;
  if (best.length === 0) return nothing(`Nothing in the ${reach.length === 1 ? "app" : counted(reach.length, "app")} this seat can reach matches “${said}”. Ask which app is meant, then describe it and find there.`);

  // 4. Plain confidences; the close ones to the tie-break, once; a refusal leaves plain order and says why.
  const confidences = plainConfidences(best.map((b) => b.score));
  let candidates: RouteCandidate[] = best.map((b, i) => ({ ...b.candidate, confidence: confidences[i]!, why: `${b.about}${b.candidate.act ? `; ${b.candidate.act.title} (${b.candidate.act.name}) fits what was said` : "; no act this seat may run fits it"}.` }));
  let rankedBy: RouteAnswer["ranked"] = "plain";
  let note: string | undefined;
  let credits: number | undefined;
  const closeOnes = closeCount(candidates.map((c) => c.score), CLOSE);
  const close = closeOnes > 1;
  if (close) {
    if (!host.tieBreak) note = "Ranked by plain matching only; no tie-break was asked: this host has none.";
    else {
      const today = isoToday(options.zone ?? opened.find((one) => one.app.address === candidates[0]!.app.address)?.summary.zone ?? undefined);
      const head = candidates.slice(0, closeOnes);
      let broken: Awaited<ReturnType<NonNullable<UniverseHost<H>["tieBreak"]>>>;
      try {
        broken = await host.tieBreak(seat, said, today, head);
      } catch {
        broken = { refused: "The tie-break could not be asked." };
      }
      if (isRefused(broken)) note = `Ranked by plain matching only; the tie-break was not asked: ${broken.refused}`;
      else {
        rankedBy = "tie-break";
        if (broken.credits !== undefined) credits = broken.credits;
        const reordered = head
          .map((c, i) => ({ ...c, confidence: Math.round((broken.probabilities[i] ?? 0) * 100) / 100 }))
          .sort((x, y) => y.confidence - x.confidence || y.score - x.score);
        // Those the tie-break was not asked about stay behind, in their plain order, said as not ranked by it.
        candidates = [...reordered, ...candidates.slice(closeOnes).map((c) => ({ ...c, confidence: 0 }))];
      }
    }
  }
  const top = candidates[0]!;
  const where = top.records[0] ? `“${top.records[0].label}” in ${top.app.name}` : top.app.name;
  const lead = [
    `Most likely: ${top.act ? `${top.act.title} (act ${top.act.name}) on ` : ""}${where} — ${top.records[0]?.url ?? top.app.url}`,
    candidates.length > 1 ? `${counted(candidates.length - 1, "other candidate")} below${close ? "; they were close, so confirm with the person if the top one is not clearly right" : ""}.` : "",
    note ?? "",
    "Route changes nothing: run the act in its app with its arguments (filling what the person said), previewing first if unsure.",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    said,
    ...(day ? { day: { date: day.day, phrase: day.phrase, said: daySaid(day.day, day.phrase) } } : {}),
    ranked: rankedBy,
    ...(note ? { note } : {}),
    ...(credits !== undefined ? { credits } : {}),
    candidates,
    lead,
    untrusted,
  };
}
