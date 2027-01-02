# The hosted page's weight

What Graview Cloud's app shell loads from the framework before the app draws — `openRemote` plus the embed over a compiled document, built as Cloud builds it (esbuild, split, minified) — is **924.1 KB** up front (320.7 KB gzipped), against a budget of 958.3 KB (333.3 gzipped): **34.2 KB of headroom**, and -324.1 KB under the 600 KB Graview Cloud's brief set. 35.2 KB of it is zod (at most 150.0). The budget is 2% over its size at 0.4.18 (`scripts/sizes.json`).

| Package | Up front (KB, minified) |
| --- | ---: |
| @graview/core | 487.1 |
| react-dom | 176.5 |
| @graview/primitives | 74.2 |
| @graview/react | 47.6 |
| zod | 35.2 |
| @graview/embed | 34.4 |
| @graview/ship | 29.8 |
| react | 7.9 |
| @graview/guest | 5.7 |
| @graview/layout | 4.2 |
| scheduler | 3.6 |
| @graview/tools | 0.9 |
| (the page) | 0.6 |
| **Total** | **924.1** |

Before a face draws, with what it fetches as it is first drawn: the scene 1434.9 KB (510.8 KB fetched), the pages 1455.1 KB (531.0 KB fetched).

Handed the compiled app its server made (`appFromOrCompile` from `@graview/core/compiled`, FR-123), the same page loads **870.8 KB** up front (302.2 KB gzipped) against a budget of 907.3 KB — 53.4 KB less, with no compiler in it.

Before its doors were tied to what it draws first and what draws a notice came to be fetched with the first (the headroom after 0.1.29, again), the page that compiles its document loaded 536.8 KB up front (187.9 KB gzipped) and the page handed a compiled app 495.6 KB (173.5 KB gzipped): -387.3 KB (-132.8 KB gzipped) and -375.1 KB (-128.8 KB gzipped) less now.
