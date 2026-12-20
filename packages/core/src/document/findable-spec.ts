import * as z from "../schema/zod.js";

/*
 * A DOCUMENT'S `findable`, as a shape (Graview HQ
 * feature:f-app-found-by-search-and-ai): a page that draws the app reads it
 * loosely and writes nothing for search, so this is reached only by the
 * checker (`documentFindableFindings`) and the JSON schema an editor reads.
 * What each name points at is the checker's (`findable-*`), in words.
 */

/* Built the first time it is read (the shape is `z.lazy` over it), not when the module loads. */
function build() {
  const text = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
  const names = z.array(text(200)).check(z.maxLength(1000));
  const FindableKindSpec = z.strictObject({
    is: z.optional(z.enum(["event", "place", "product", "article", "person", "faq"])),
    fields: z.optional(z.record(text(80), text(200))),
  });
  const FindableObjectSpec = z.strictObject({
    title: z.optional(text(200)),
    description: z.optional(text(1000)),
    ai: z.optional(z.boolean()),
    hide: z.optional(z.strictObject({ kinds: z.optional(names), places: z.optional(names), records: z.optional(names) })),
    kinds: z.optional(z.record(text(200), FindableKindSpec)),
  });
  /** `false` turns it off; an object says how. */
  const FindableSpec = z.union([z.literal(false), FindableObjectSpec]);
  return { FindableSpec, FindableObjectSpec };
}
let built: ReturnType<typeof build> | undefined;
const shapes = () => (built ??= build());

export const FindableSpec = z.lazy(() => shapes().FindableSpec);
export const FindableObjectSpec = z.lazy(() => shapes().FindableObjectSpec);
export type FindableSpec = z.infer<typeof FindableSpec>;
