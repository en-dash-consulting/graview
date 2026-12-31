/**
 * A PART OF THE STORE A HOST DID NOT LOAD (Graview HQ
 * feature:f-port-store-serving-under-half): what an app asks of its port
 * that only a part loaded apart serves (`PortStoreOptions.parts`), refused
 * in words that name the entry, rather than answered without it. Nothing
 * was read or changed.
 */
export class PortPartNotLoaded extends Error {
  /** The part that serves it: `"arranged lists"` or `"unique within"`. */
  readonly part: "arranged lists" | "unique within";

  /** `what`: what the app asked for or declares, said after "This app". */
  constructor(part: "arranged lists" | "unique within", what: string) {
    const [name, entry] = part === "arranged lists" ? ["arrangedLists", "@graview/core/storage/arranged"] : ["uniqueWithin", "@graview/core/storage/unique-within"];
    super(`This app ${what}, which this host serves only with ${name} from ${entry} handed to openPortStore in parts. Nothing was read or changed.`);
    this.name = "PortPartNotLoaded";
    this.part = part;
  }
}
