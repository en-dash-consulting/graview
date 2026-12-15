import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

/** The folder of the repository `path` is in, by git's own `.git` (a folder or a worktree's file), walking up; undefined outside any. */
export function repositoryTopOf(path: string): string | undefined {
  for (let at = path; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return undefined;
  }
}
