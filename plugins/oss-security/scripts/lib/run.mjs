// Orchestrates the scanners: detect, run, parse, merge, and say honestly what was and was not covered.
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { defaultExec, parseJsonLoose } from "./exec.mjs";
import { countFiles } from "./files.mjs";
import { CATEGORIES, DEFAULT_EXCLUDES, SEVERITIES, fingerprint, isExcluded, sevRank } from "./model.mjs";
import { TOOLS, TOOL_NAMES, envBinName } from "./tools.mjs";

const firstLine = (s) =>
  String(s ?? "")
    .split(/\r?\n/)
    .find((l) => l.trim())
    ?.trim()
    .slice(0, 160) ?? "";

/** Find a scanner on PATH (or via OSS_SECURITY_<TOOL>_BIN). Never throws. */
export async function detectTool(name, exec = defaultExec, env = process.env) {
  const t = TOOLS[name];
  const candidates = [env[envBinName(name)], t.bin, t.fallbackBin].filter(Boolean);
  for (const c of candidates) {
    const r = await exec(c, t.versionArgs, { timeoutMs: 20000, env });
    if (r.error || r.timedOut) continue;
    if (r.code === 0 || String(r.stdout).trim()) {
      return {
        found: true,
        bin: c,
        name: t.fallbackBin && c === t.fallbackBin ? t.fallbackBin : name,
        version: firstLine(r.stdout || r.stderr),
      };
    }
  }
  return { found: false, bin: null, name, version: null };
}

/** Which of the five scanners are installed. */
export async function getStatus(exec = defaultExec, env = process.env) {
  return Promise.all(
    TOOL_NAMES.map(async (name) => {
      const t = TOOLS[name];
      const d = await detectTool(name, exec, env);
      return { tool: name, label: t.label, categories: t.categories, found: d.found, bin: d.bin, version: d.version, install: t.install };
    }),
  );
}

function absorb(prev, item) {
  prev.tools = [...new Set([...prev.tools, ...item.tools])];
  if (sevRank(item.severity) > sevRank(prev.severity)) prev.severity = item.severity;
  prev.ids = [...new Set([...(prev.ids ?? []), ...(item.ids ?? [])])];
  prev.fix ??= item.fix;
  prev.url ??= item.url;
}

/** De-duplicate across scanners: secrets by file:line, dependencies by package and shared advisory id. */
export function mergeFindings(list) {
  const out = [];
  const exact = new Map();
  const secrets = new Map();
  const deps = new Map();
  for (const f of list) {
    const item = { ...f, ids: [...(f.ids ?? [])], tools: [f.tool] };
    let prev;
    if (f.category === "secrets" && f.file && f.line != null) {
      const k = `${f.file}:${f.line}`;
      prev = secrets.get(k);
      if (!prev) secrets.set(k, item);
    } else if (f.category === "deps" && f.pkg) {
      const k = `${f.file}|${f.pkg}|${f.version}`;
      const bucket = deps.get(k) ?? [];
      prev = bucket.find((o) => o.ids.some((i) => item.ids.includes(i)));
      if (!prev) {
        bucket.push(item);
        deps.set(k, bucket);
      }
    } else {
      const k = [f.tool, f.ruleId, f.file, f.line ?? "", f.pkg ?? "", f.message ?? ""].join("|");
      prev = exact.get(k);
      if (!prev) exact.set(k, item);
    }
    if (prev) absorb(prev, item);
    else out.push(item);
  }
  for (const f of out) f.id = fingerprint(f);
  return out;
}

export function summarize(findings) {
  const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  const byCategory = {};
  const byTool = {};
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
    byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
    for (const t of f.tools ?? [f.tool]) byTool[t] = (byTool[t] ?? 0) + 1;
  }
  return { total: findings.length, bySeverity, byCategory, byTool };
}

const emptyRun = { findings: [], checked: null, warnings: [] };

async function runTool(name, cats, ctx) {
  const t = TOOLS[name];
  const { exec, env, root, excludes, timeoutMs, opengrepConfig } = ctx;
  const det = await detectTool(name, exec, env);
  const base = { tool: name, label: t.label, categories: cats, bin: det.bin, version: det.version };
  if (!det.found) return { ...base, status: "missing", install: t.install, ...emptyRun };
  const fail = (error) => ({ ...base, status: "error", error, ...emptyRun });
  let dir = null;
  try {
    let reportPath;
    if (t.reportFile) {
      dir = await mkdtemp(join(tmpdir(), "oss-security-"));
      reportPath = join(dir, "report.json");
    }
    const args = t.build({ root, categories: cats, excludes, opengrepConfig, reportPath });
    const r = await exec(det.bin, args, { cwd: root, timeoutMs, env });
    if (r.timedOut) return fail(`timed out after ${Math.round(timeoutMs / 1000)}s`);
    if (r.error) return fail(String(r.error.message ?? r.error));
    if (!t.okCodes.includes(r.code)) return fail(`exit code ${r.code}: ${firstLine(r.stderr) || "no message"}`);
    if (r.truncated) return fail("output larger than 128 MB, not parsed");
    const raw = t.reportFile ? await readFile(reportPath, "utf8").catch(() => "") : r.stdout;
    const warnings = [];
    let data = parseJsonLoose(raw);
    if (data === undefined) {
      if (String(raw).trim()) return fail("output was not valid JSON");
      data = null;
      if (!t.reportFile) warnings.push("scanner produced no output");
    }
    const parsed = t.parse(data, { root }, det.name);
    return { ...base, status: "ok", findings: parsed.findings, checked: parsed.checked, warnings: [...warnings, ...parsed.warnings] };
  } catch (e) {
    return fail(`could not read results: ${e?.message ?? e}`);
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

function coverageFor(cat, tools, counts) {
  const ok = tools.filter((t) => t.status === "ok" && t.categories.includes(cat));
  const files = counts.byCategory[cat] ?? 0;
  const seen = ok.map((t) => t.checked).filter((n) => n != null);
  const checked = seen.length ? Math.max(...seen) : null;
  let status;
  if (!ok.length) status = "not-scanned";
  else if (checked === 0) status = files > 0 ? "empty" : "nothing-to-scan";
  else if (checked == null && files === 0) status = "nothing-to-scan";
  else status = "scanned";
  return {
    status,
    ran: ok.map((t) => t.tool),
    missing: tools.filter((t) => t.status === "missing" && t.categories.includes(cat)).map((t) => t.tool),
    errored: tools.filter((t) => t.status === "error" && t.categories.includes(cat)).map((t) => t.tool),
    filesRelevant: files,
    checked,
  };
}

/**
 * Run a scan. `opts`: root, categories, tools, minSeverity, excludes, noDefaultExcludes, maxFindings,
 * timeoutMs, opengrepConfig, env. `deps.exec` replaces the process runner (tests).
 */
export async function runScan(opts = {}, deps = {}) {
  const started = Date.now();
  const exec = deps.exec ?? defaultExec;
  const env = opts.env ?? process.env;
  const root = resolve(opts.root ?? process.cwd());
  const st = await stat(root).catch(() => null);
  if (!st?.isDirectory()) throw new Error(`Not a directory: ${root}`);

  const badCat = (opts.categories ?? []).filter((c) => !CATEGORIES.includes(c));
  if (badCat.length) throw new Error(`Unknown categories: ${badCat.join(", ")} (valid: ${CATEGORIES.join(", ")})`);
  const badTool = (opts.tools ?? []).filter((t) => !TOOL_NAMES.includes(t));
  if (badTool.length) throw new Error(`Unknown tools: ${badTool.join(", ")} (valid: ${TOOL_NAMES.join(", ")})`);

  const categories = opts.categories?.length ? opts.categories : [...CATEGORIES];
  const wanted = opts.tools?.length ? opts.tools : TOOL_NAMES;
  const excludes = [...(opts.noDefaultExcludes ? [] : DEFAULT_EXCLUDES), ...(opts.excludes ?? [])];
  const minSeverity = opts.minSeverity ?? "low";
  const timeoutMs = opts.timeoutMs ?? 600000;
  const maxFindings = opts.maxFindings ?? 500;

  const plan = wanted
    .map((name) => ({ name, cats: TOOLS[name].categories.filter((c) => categories.includes(c)) }))
    .filter((p) => p.cats.length);
  const ctx = { exec, env, root, excludes, timeoutMs, opengrepConfig: opts.opengrepConfig };
  const [runs, counts] = await Promise.all([
    Promise.all(plan.map((p) => runTool(p.name, p.cats, ctx))),
    countFiles(root, excludes, categories),
  ]);

  const raw = runs.flatMap((r) => r.findings);
  const kept = raw.filter((f) => !isExcluded(f.file, excludes) && sevRank(f.severity) >= sevRank(minSeverity));
  const merged = mergeFindings(kept).sort(
    (a, b) => sevRank(b.severity) - sevRank(a.severity) || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0),
  );
  const summary = summarize(merged);

  const byCategory = Object.fromEntries(categories.map((c) => [c, coverageFor(c, runs, counts)]));
  const uncovered = categories.filter((c) => ["not-scanned", "empty"].includes(byCategory[c].status));
  const anyScanned = categories.some((c) => byCategory[c].status === "scanned");
  const verdict = !anyScanned ? "no-coverage" : merged.length ? "findings" : uncovered.length ? "clean-partial" : "clean";

  return {
    root,
    durationMs: Date.now() - started,
    categories,
    excludes,
    minSeverity,
    tools: runs.map(({ findings, ...r }) => ({ ...r, rawFindings: findings.length })),
    coverage: { filesDiscovered: counts.total, truncated: counts.truncated, byCategory, uncovered },
    findings: merged.slice(0, maxFindings),
    truncated: Math.max(0, merged.length - maxFindings),
    summary,
    verdict,
  };
}

/**
 * Exit codes: 0 ok, 1 a finding at or above failOn, 3 nothing was actually scanned, 4 strict and a
 * category was not covered. 3 comes first: a green result that scanned nothing is not a pass.
 */
export function exitCodeFor(result, { failOn, strict = false, allowEmpty = false } = {}) {
  if (result.verdict === "no-coverage" && !allowEmpty) return 3;
  if (failOn) {
    const min = sevRank(failOn);
    if (result.summary.total && SEVERITIES.some((s) => sevRank(s) >= min && result.summary.bySeverity[s] > 0)) return 1;
  }
  if (strict && result.coverage.uncovered.length) return 4;
  return 0;
}
