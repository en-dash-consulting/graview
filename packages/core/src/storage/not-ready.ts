/**
 * A PORT NOT READY TO ANSWER YET (docs/storage-port.md): what the port keeps
 * is being built further, and a host that would rather refuse than be served
 * as before says so in words, with how far along it is and when to ask again.
 * One type for every such wait: an index built again in steps
 * (`holdIndexesBuilt`), and a migration of what a port keeps.
 */
export class PortNotReady extends Error {
  /** What is being built: `"index K"`, a migration's name. */
  readonly phase: string;
  /** How much of it is done, in the unit `of` counts; none where the one asking is not told (a migration's progress goes to an app's owners alone). */
  readonly done: number | undefined;
  /** How much there is in all, where it is known. */
  readonly of: number | undefined;
  /** How many milliseconds to wait before asking again. */
  readonly retryAfter: number;

  constructor({ phase, done, of, retryAfter }: { readonly phase: string; readonly done?: number; readonly of?: number; readonly retryAfter: number }) {
    const far = done === undefined ? "" : ` (${of === undefined ? `${done} done` : `${done} of ${of}`})`;
    super(`This app is not ready yet: ${phase} is being built${far}. Nothing was read or changed; ask again in ${Math.ceil(retryAfter / 1000)} s.`);
    this.name = "PortNotReady";
    this.phase = phase;
    this.done = done;
    this.of = of;
    this.retryAfter = retryAfter;
  }
}
