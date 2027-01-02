/**
 * `@graview/*` resolved to the workspace's own sources, for an esbuild
 * bundle that measures or serves what a product would bundle without
 * waiting on `pnpm build`. The bare name is a package's `src/index.ts`; a
 * subpath (`@graview/core/document`, `@graview/ship/browser`) is the module
 * of that name in its `src`, as the package's own `exports` map it.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * A package's own `imports` (`#graview-core/compiler`), each to the source of
 * its default target: left to esbuild, a source file would reach that
 * module's build, and every module the build imports beside the sources.
 */
export function ownImports(repo) {
  const found = new Map();
  for (const dir of readdirSync(join(repo, "packages"))) {
    const manifest = join(repo, "packages", dir, "package.json");
    if (!existsSync(manifest)) continue;
    for (const [specifier, value] of Object.entries(JSON.parse(readFileSync(manifest, "utf8")).imports ?? {})) {
      const target = typeof value === "string" ? value : value?.default;
      const built = typeof target === "string" ? /^\.\/dist\/(.+)\.js$/.exec(target) : null;
      if (built) found.set(specifier, [".ts", ".tsx"].map((ext) => join(repo, "packages", dir, "src", `${built[1]}${ext}`)).find((file) => existsSync(file)) ?? join(repo, "packages", dir, "src", `${built[1]}.ts`));
    }
  }
  return found;
}

export function graviewSources(repo) {
  return {
    name: "graview-sources",
    setup(build) {
      const own = ownImports(repo);
      build.onResolve({ filter: /^#graview-/ }, (args) => {
        const found = own.get(args.path);
        return found && existsSync(found) ? { path: found } : { errors: [{ text: `${args.path} has no source in packages/*/src` }] };
      });
      build.onResolve({ filter: /^@graview\/[^/]+(\/.*)?$/ }, (args) => {
        const [, pkg, sub] = args.path.match(/^@graview\/([^/]+)(?:\/(.*))?$/);
        const src = join(repo, "packages", pkg, "src");
        if (!existsSync(src)) return undefined;
        const candidates = sub ? [join(src, `${sub}.ts`), join(src, `${sub}.tsx`), join(src, sub, "index.ts")] : [join(src, "index.ts")];
        const found = candidates.find((candidate) => existsSync(candidate));
        // Never a built copy instead: a measure of last week's dist is a measure of nothing.
        return found ? { path: found } : { errors: [{ text: `${args.path} has no source in packages/${pkg}/src` }] };
      });
    },
  };
}
