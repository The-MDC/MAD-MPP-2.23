#!/usr/bin/env node
// CLI: node scan.mjs [path] [flags]. Run with --help for the flag list.
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { statusMarkdown, toJson, toMarkdown, toSarif } from "./lib/report.mjs";
import { exitCodeFor, getStatus, runScan } from "./lib/run.mjs";

const HELP = `oss-security scan: Gitleaks + Trivy + OSV-Scanner + Opengrep + Checkov, merged and de-duplicated.

Usage: node scan.mjs [path] [flags]

  --only <list>          categories: secrets,deps,iac,sast (default all)
  --tools <list>         scanners: gitleaks,trivy,osv-scanner,opengrep,checkov (default all)
  --min-severity <s>     info|low|medium|high|critical (default low)
  --fail-on <s>          exit 1 when a reported finding is at or above this severity
  --format <f>           md (default) | json | sarif
  --output <file>        write the report to a file instead of stdout
  --exclude <name|path>  extra exclusion; repeat the flag for several
  --no-default-excludes  also scan node_modules, .git, dist, build, .next, out, coverage, .venv, .turbo
  --max-findings <n>     cap the findings listed (default 500)
  --timeout <seconds>    per-scanner timeout (default 600)
  --opengrep-config <c>  rule set or path for Opengrep/Semgrep (default auto)
  --strict               exit 4 when any requested category was not scanned
  --allow-empty          do not exit 3 when nothing was scanned
  --status               show which scanners are installed, then exit

Exit codes: 0 ok, 1 findings at --fail-on, 2 usage or runtime error, 3 nothing scanned, 4 strict and a gap.`;

const list = (v) => String(v).split(",").map((x) => x.trim()).filter(Boolean);
const VALUE_FLAGS = new Set(["--only", "--tools", "--min-severity", "--fail-on", "--format", "--output", "--exclude", "--max-findings", "--timeout", "--opengrep-config"]);
const BOOL_FLAGS = new Set(["--no-default-excludes", "--strict", "--allow-empty", "--status", "--help", "-h"]);

export function parseArgs(argv) {
  const o = { root: undefined, excludes: [], format: "md" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (BOOL_FLAGS.has(a)) {
      if (a === "--help" || a === "-h") o.help = true;
      else if (a === "--no-default-excludes") o.noDefaultExcludes = true;
      else if (a === "--strict") o.strict = true;
      else if (a === "--allow-empty") o.allowEmpty = true;
      else o.status = true;
    } else if (VALUE_FLAGS.has(a)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
      if (a === "--only") o.categories = list(v);
      else if (a === "--tools") o.tools = list(v);
      else if (a === "--min-severity") o.minSeverity = v;
      else if (a === "--fail-on") o.failOn = v;
      else if (a === "--format") o.format = v;
      else if (a === "--output") o.output = v;
      else if (a === "--exclude") o.excludes.push(v);
      else if (a === "--max-findings") o.maxFindings = Number(v);
      else if (a === "--timeout") o.timeoutMs = Number(v) * 1000;
      else o.opengrepConfig = v;
    } else if (a.startsWith("-")) {
      throw new Error(`Unknown flag ${a}`);
    } else if (o.root === undefined) {
      o.root = a;
    } else {
      throw new Error(`Unexpected argument ${a}`);
    }
  }
  if (!["md", "json", "sarif"].includes(o.format)) throw new Error(`--format must be md, json or sarif`);
  for (const k of ["maxFindings", "timeoutMs"]) if (k in o && !(o[k] > 0)) throw new Error(`${k === "timeoutMs" ? "--timeout" : "--max-findings"} must be a positive number`);
  for (const k of ["minSeverity", "failOn"]) {
    if (o[k] && !["info", "low", "medium", "high", "critical"].includes(o[k])) throw new Error(`${k === "minSeverity" ? "--min-severity" : "--fail-on"} must be info, low, medium, high or critical`);
  }
  return o;
}

export async function main(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    io.err(`${e.message}\n\n${HELP}\n`);
    return 2;
  }
  if (opts.help) {
    io.out(`${HELP}\n`);
    return 0;
  }
  try {
    if (opts.status) {
      io.out(`${statusMarkdown(await getStatus())}\n`);
      return 0;
    }
    const result = await runScan(opts);
    const body = opts.format === "json" ? toJson(result) : opts.format === "sarif" ? toSarif(result) : toMarkdown(result);
    if (opts.output) {
      await writeFile(opts.output, body, "utf8");
      io.err(`Report written to ${opts.output}\n`);
      io.out(`${VERDICT(result)}\n`);
    } else {
      io.out(body);
    }
    return exitCodeFor(result, opts);
  } catch (e) {
    io.err(`oss-security: ${e.message}\n`);
    return 2;
  }
}

const VERDICT = (r) => `verdict=${r.verdict} findings=${r.summary.total} uncovered=${r.coverage.uncovered.join(",") || "none"}`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
