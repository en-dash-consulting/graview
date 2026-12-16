import { createPageRegistry, PageMain, pageStyles, useStoreTick, type PageComponent, type PageContext } from "@graview/pages";
import type { ReactNode } from "react";
import { addressOf, APPS } from "../domain/survey.js";
import type { LauncherSchema } from "../domain/schema.js";
import { useLiveness } from "./liveness.js";

type S = LauncherSchema;
type Ctx = PageContext<S>;

/**
 * THE DESK'S HOME: every example on this machine, and the way into each.
 *
 * Opening one runs the desk's own act, `show-app`, the same way a repair
 * or the seat would take it, so it lands in the log with an author and
 * undo closes it. The desk then mounts that example's one face in place
 * (`main.tsx`). Beside it, the honest second way in: its own port, offered
 * only while something answers there.
 */
function Home({ context }: { readonly context: Ctx }) {
  const { store } = context;
  useStoreTick(store);
  const live = useLiveness();
  return (
    <PageMain context={context} data-testid="desk-home">
      <h1 style={pageStyles.h1}>The desk</h1>
      <p style={pageStyles.lede}>Every Graview example on this machine. Open one here, in place, or at its own address.</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 20 }} data-testid="desk-apps">
        {APPS.map((entry) => {
          const node = store.graph.getNode(entry.id) as { tagline?: string } | undefined;
          return (
            <li key={entry.id} style={{ ...pageStyles.rule, display: "grid", gap: 8 }}>
              <h2 style={{ ...pageStyles.h2, margin: 0 }}>{entry.label}</h2>
              {node?.tagline ? <p style={{ margin: 0 }}>{node.tagline}</p> : null}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
                <button
                  type="button"
                  data-testid={`launch-${entry.id}`}
                  style={pageStyles.button}
                  onClick={() => store.apply({ name: "show-app", args: { appId: entry.id } }, { author: { kind: "human" } })}
                >
                  Open {entry.label} here
                </button>
                {live[entry.id] ? (
                  <a data-testid={`visit-${entry.id}`} href={`${addressOf(entry)}/`} style={pageStyles.link}>
                    Or at its own address ↗
                  </a>
                ) : (
                  <Quiet>
                    Not serving. <code>{entry.command}</code> runs it on :{entry.port}.
                  </Quiet>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </PageMain>
  );
}

function Quiet({ children }: { readonly children: ReactNode }) {
  return <p style={{ ...pageStyles.quiet, margin: 0 }}>{children}</p>;
}

/** The desk's own home over the derived pages; every other page is derived from its declaration. */
export function deskPages(schema: S) {
  return createPageRegistry<S, PageComponent<S>>(schema).surface("home", Home as PageComponent<S>);
}
