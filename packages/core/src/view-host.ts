/**
 * `@graview/core/view-host` — WHAT A HOST JUDGES A DRAWN VIEW BY, apart from
 * what a page draws with: the relations a worker view reads and is never
 * handed (`unhandedEdges`, a template's and a proposed view's one check),
 * whether its code asks for acts (`actsFromCode`), whether every member sees
 * every record whole (`everyKindSeenWhole`, where a view's act from its own
 * code may run), and who made each record, as the view is told it
 * (`madeByFor`), and the roles a place's list of roles may name and what
 * the checker says of one that names another (`declaredRolesOf`,
 * `rolesListFindings`). The guest host, the checker and a headless run read them,
 * each fetched after the page has drawn; on `@graview/core` they rode in
 * every hosted page's first chunk.
 */
export { farKindKey, farKindsRefused, unhandedEdgeProblems, unhandedEdges } from "./views/far-kinds.js";
export { actsFromCode } from "./permissions/acts-from-code.js";
export { everyKindSeenWhole } from "./permissions/total-sight.js";
export { madeByFor } from "./made-by.js";
export { declaredRolesOf, rolesListFindings } from "./views/roles-list.js";
