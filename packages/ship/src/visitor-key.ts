/**
 * THE KEY A HOST NAMES A SIGNED-OUT VISITOR BY (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor): `Principal.visitorKey`, kept
 * on the ops that visitor made and served only to the host and that visitor
 * (`visitorsApart`); everything else names the visitor by a digest of it
 * (`visitorAskerOf`, `visitorMeOf`, a presence's session, `voterApart`). Made
 * here, where the host forms the seat, from what only the host and that
 * visitor hold — a cookie's id, say — as a SHA-256 digest, so the key a
 * store keeps grants nothing. Runs wherever `globalThis.crypto.subtle` is:
 * Node 22, Workers and Deno alike; the page that draws the app never needs it.
 *
 * `scope` is the app's own salt: its address, say. Every name a visitor is
 * given in an app — whom their talk is kept under, who they are in what an
 * act writes, their presence, their vote — is worked out from this key, so
 * a scope of its own keeps one app's visitors apart from another's, and the
 * same visitor in two apps is two visitors to anybody reading both.
 */
export async function visitorKeyOf(secret: string, scope: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${scope}\u0000${secret}`);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  let hex = "";
  for (const byte of digest.subarray(0, 16)) hex += byte.toString(16).padStart(2, "0");
  return hex;
}
