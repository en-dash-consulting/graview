import type { ActingSeat } from "../mutations/types.js";

/**
 * WHO IS ACTING, AS ONE ID: the acting seat as itself — an agent by its own
 * id, or its name, never as the person it acts for. What a message's author
 * is kept as, and who holds a persona it acts as (`graview:act-as`).
 */
export function seatIdOf(by: ActingSeat | undefined, me: string | undefined | (() => string | undefined)): string {
  if (by?.kind === "agent") {
    if (by.id !== undefined) return by.id;
    // An agent with no id of its own is itself for the person it acts for: two people's agents of one name are two authors.
    const name = (by.name ?? "agent").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agent";
    return `agent:${name}${by.person?.id !== undefined ? `@${by.person.id}` : ""}`;
  }
  // Who the act is done as is read only where the seat has no id of its own: a seat asked to sign in posts as itself.
  // A visitor's seat with no id of its own is said as its kind, never as who an act is done as.
  return by?.id ?? (by?.visitor === true ? undefined : typeof me === "function" ? me() : me) ?? by?.kind ?? "someone";
}
