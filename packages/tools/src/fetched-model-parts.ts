/*
 * WHERE A MODEL'S ANSWER SAYS TO GO, fetched with the first answer that
 * names a place, as a page and Node load it. Reached as
 * `#graview-tools/model-parts`, from `./seat-model.ts` alone, so a page's
 * bundler keeps it in the chunk a page fetches with the first ask a model
 * answers. In workerd the package's `imports` hands
 * `./bundled-model-parts.ts` instead (`./agent/fetched-parts.ts` says why).
 */
export const going = (): Promise<typeof import("./go.js")> => import("./go.js");
