---
"@graview/core": patch
"@graview/tools": patch
"@graview/ship": patch
---

The names Graview Cloud's worker imports come to 8,758 bytes fewer minified (2,533,660 to 2,524,902), and 6,233 fewer gzipped (870,037 to 863,804). A Worker bundles one file, so an `import()` in it fetches nothing, and esbuild wraps the fetched module and every module it reaches in a lazy initializer: the seat's tools fetched the describer, the rule lines, the bounded reads, the drafter, one act on several records and the subscriptions, its responders fetched where a question goes and the model's turn, and a compiled app fetched the compiler, and together those wrapped 144 of the worker's modules. Each is now reached through its package's own `imports` (`#graview-tools/tool-parts`, `#graview-tools/conversation-parts`, `#graview-tools/model-parts`, `#graview-core/compiler`), which import them up front under the `workerd` condition a Worker's bundler resolves with, and fetch them as before everywhere else. No page loads more up front: a hosted page handed a compiled app loads 5 bytes less, and an embed with the studio handed in 8 less. `sourceAliases` resolves a package's own imports to their sources too, so an app running the framework from a checkout never reaches a built copy beside them.

Compatibility: nothing changes for a host but the bytes its Worker carries; a page and Node fetch each part when it is first asked for, as before.
