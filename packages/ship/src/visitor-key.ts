/**
 * THE KEY A HOST NAMES A SIGNED-OUT VISITOR BY (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor): `Principal.visitorKey`, kept
 * as it is handed (`visitorAskerOf`) and read by the app's owners. Made
 * here, where the host forms the seat, from what only the host and that
 * visitor hold — a cookie's id, say — as a SHA-256 digest, so the key a
 * store keeps grants nothing. Runs wherever `globalThis.crypto.subtle` is:
 * Node 22, Workers and Deno alike; the page that draws the app never needs it.
 *
 * `scope` keeps one host's keys apart from another's for the same secret:
 * the app's address, say.
 */
export async function visitorKeyOf(secret: string, scope = ""): Promise<string> {
  const bytes = new TextEncoder().encode(`${scope}\u0000${secret}`);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  let hex = "";
  for (const byte of digest.subarray(0, 16)) hex += byte.toString(16).padStart(2, "0");
  return hex;
}
