// Counts the files each scan category could look at. This is the denominator for the coverage report:
// a scanner that exits 0 on a repo it never opened must not read as "clean".
import { readdir } from "node:fs/promises";
import { isExcluded } from "./model.mjs";

const LOCKFILES = new Set([
  "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "npm-shrinkwrap.json", "bun.lock", "bun.lockb",
  "requirements.txt", "poetry.lock", "Pipfile.lock", "uv.lock", "go.mod", "go.sum", "Cargo.lock",
  "Gemfile.lock", "composer.lock", "pom.xml", "gradle.lockfile", "packages.lock.json", "mix.lock", "pubspec.lock",
]);

const CODE = /\.(js|jsx|mjs|cjs|ts|tsx|py|go|java|rb|php|cs|rs|kt|swift|sol|c|cc|cpp|h|hpp)$/i;
const IAC_FILE = /(\.(tf|tfvars)$|^dockerfile|^docker-compose.*\.ya?ml$|^(main|template|serverless)\.ya?ml$)/i;

const MATCH = {
  deps: (name) => LOCKFILES.has(name),
  iac: (name, rel) => IAC_FILE.test(name) || rel.startsWith(".github/workflows/") || /(^|\/)(k8s|kubernetes|helm|charts|deploy|infra)\//i.test(rel),
  sast: (name) => CODE.test(name),
  secrets: () => true,
};

const MAX_FILES = 250000;

/** Walk `root`, skipping excluded directories. Returns { total, byCategory, truncated }. */
export async function countFiles(root, excludes, categories) {
  const byCategory = Object.fromEntries(categories.map((c) => [c, 0]));
  let total = 0;
  let truncated = false;
  const stack = [""];
  while (stack.length) {
    const rel = stack.pop();
    let entries;
    try {
      entries = await readdir(rel ? `${root}/${rel}` : root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      if (isExcluded(childRel, excludes)) continue;
      if (e.isDirectory()) {
        stack.push(childRel);
      } else if (e.isFile()) {
        if (++total > MAX_FILES) {
          truncated = true;
          return { total: MAX_FILES, byCategory, truncated };
        }
        for (const c of categories) if (MATCH[c]?.(e.name, childRel)) byCategory[c]++;
      }
    }
  }
  return { total, byCategory, truncated };
}
