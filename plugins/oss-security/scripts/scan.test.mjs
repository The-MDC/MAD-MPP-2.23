// Run: node --test "plugins/**/*.test.mjs"   (a directory argument fails on Node 22+; CI: .github/workflows/plugins.yml)
// These tests use canned scanner output. They prove the plumbing (parse, merge, coverage, exit codes,
// path confinement). They do NOT prove the parsers match every real scanner version; run the real
// scanners once on this repo to confirm that.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { toJson, toMarkdown, toSarif } from "./lib/report.mjs";
import { exitCodeFor, runScan } from "./lib/run.mjs";
import { handle, confine } from "./mcp-server.mjs";
import { parseArgs } from "./scan.mjs";

const SECRET = "SUPERSECRETVALUE123";
let root;

before(() => {
  root = mkdtempSync(join(tmpdir(), "oss-sec-test-"));
  mkdirSync(join(root, "src"));
  mkdirSync(join(root, "node_modules"));
  writeFileSync(join(root, "package-lock.json"), "{}");
  writeFileSync(join(root, "src", "config.js"), "x");
  writeFileSync(join(root, "main.tf"), "x");
});
after(() => rmSync(root, { recursive: true, force: true }));

const ALL = ["gitleaks", "trivy", "osv-scanner", "opengrep", "checkov"];
const p = (rel) => `${root.replace(/\\/g, "/")}/${rel}`;

const fixtures = () => ({
  gitleaks: [
    { RuleID: "aws-access-token", Description: "AWS Access Key", StartLine: 3, EndLine: 3, File: p("src/config.js"), Match: SECRET, Secret: SECRET },
    { RuleID: "generic-api-key", Description: "Key", StartLine: 1, EndLine: 1, File: p("node_modules/a.js"), Secret: SECRET },
  ],
  trivy: {
    Results: [
      { Target: "package-lock.json", Vulnerabilities: [{ VulnerabilityID: "CVE-2024-1", PkgName: "lodash", InstalledVersion: "4.17.0", FixedVersion: "4.17.21", Severity: "HIGH", Title: "Prototype pollution", PrimaryURL: "https://avd.aquasec.com/nvd/cve-2024-1" }] },
      { Target: "src/config.js", Secrets: [{ RuleID: "aws-access-key-id", Title: "AWS Access Key ID", Severity: "CRITICAL", StartLine: 3, EndLine: 3, Match: SECRET }] },
    ],
  },
  "osv-scanner": {
    results: [{ source: { path: p("package-lock.json") }, packages: [{ package: { name: "lodash", version: "4.17.0" }, vulnerabilities: [{ id: "GHSA-xxxx", aliases: ["CVE-2024-1"], summary: "Prototype pollution", database_specific: { severity: "HIGH" }, affected: [{ ranges: [{ events: [{ introduced: "0" }, { fixed: "4.17.21" }] }] }] }] }] }],
  },
  opengrep: {
    results: [{ check_id: "javascript.lang.security.audit.eval", path: p("src/config.js"), start: { line: 9 }, end: { line: 9 }, extra: { message: "eval is dangerous", severity: "ERROR", metadata: { cwe: ["CWE-95: Eval Injection"], references: ["https://owasp.org"] } } }],
    errors: [],
    paths: { scanned: ["src/config.js"] },
  },
  checkov: { check_type: "terraform", results: { failed_checks: [{ check_id: "CKV_AWS_20", check_name: "S3 public read ACL", file_path: "/main.tf", repo_file_path: "/main.tf", file_line_range: [1, 5], resource: "aws_s3_bucket.b", guideline: "https://docs.example/x", severity: null }] }, summary: { passed: 0, failed: 1, parsed_file_count: 1 } },
});

function fakeExec({ installed = ALL, outputs = fixtures(), exit = {}, raw = {} } = {}) {
  return async (cmd, args) => {
    const name = cmd.replace(/\.exe$/i, "");
    if (!installed.includes(name)) return { code: null, stdout: "", stderr: "", error: Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" }), timedOut: false };
    if (args[0] === "version" || args[0] === "--version") return { code: 0, stdout: `${name} 1.2.3\n`, stderr: "" };
    if (name === "gitleaks") {
      writeFileSync(args[args.indexOf("--report-path") + 1], JSON.stringify(outputs.gitleaks ?? []));
      return { code: 0, stdout: "", stderr: "" };
    }
    return { code: exit[name] ?? 0, stdout: raw[name] ?? JSON.stringify(outputs[name] ?? {}), stderr: exit[name] ? "boom" : "" };
  };
}

describe("runScan", () => {
  it("merges the five scanners and de-duplicates across them", async () => {
    const r = await runScan({ root }, { exec: fakeExec() });
    assert.equal(r.summary.total, 4);
    const secret = r.findings.find((f) => f.category === "secrets");
    assert.deepEqual(secret.tools.sort(), ["gitleaks", "trivy"]);
    assert.equal(secret.severity, "critical");
    const dep = r.findings.find((f) => f.category === "deps");
    assert.deepEqual(dep.tools.sort(), ["osv-scanner", "trivy"]);
    assert.equal(r.findings.find((f) => f.category === "iac").file, "main.tf");
    assert.equal(r.findings.find((f) => f.category === "sast").severity, "high");
    assert.equal(r.verdict, "findings");
    assert.deepEqual(r.coverage.uncovered, []);
  });

  it("never carries a secret value into any output", async () => {
    const r = await runScan({ root }, { exec: fakeExec() });
    for (const out of [toJson(r), toMarkdown(r), toSarif(r)]) assert.ok(!out.includes(SECRET));
  });

  it("drops findings under excluded directories", async () => {
    const r = await runScan({ root }, { exec: fakeExec() });
    assert.ok(!r.findings.some((f) => f.file.startsWith("node_modules")));
  });

  it("with nothing installed it reports no coverage and exits 3, not clean", async () => {
    const r = await runScan({ root }, { exec: fakeExec({ installed: [] }) });
    assert.equal(r.verdict, "no-coverage");
    assert.equal(r.coverage.uncovered.length, 4);
    assert.equal(exitCodeFor(r), 3);
    assert.equal(exitCodeFor(r, { allowEmpty: true }), 0);
    assert.match(toMarkdown(r), /NOTHING WAS SCANNED/);
  });

  it("flags a category as incomplete when only some scanners exist", async () => {
    const r = await runScan({ root }, { exec: fakeExec({ installed: ["gitleaks"], outputs: { gitleaks: [] } }) });
    assert.equal(r.verdict, "clean-partial");
    assert.deepEqual(r.coverage.uncovered.sort(), ["deps", "iac", "sast"]);
    assert.equal(exitCodeFor(r), 0);
    assert.equal(exitCodeFor(r, { strict: true }), 4);
  });

  it("treats a scanner that checked zero packages in a repo with lockfiles as not scanned", async () => {
    const r = await runScan({ root, categories: ["deps"], tools: ["osv-scanner"] }, { exec: fakeExec({ outputs: { "osv-scanner": { results: [] } } }) });
    assert.equal(r.coverage.byCategory.deps.status, "empty");
    assert.equal(exitCodeFor(r), 3);
  });

  it("records a crashed scanner and keeps the rest", async () => {
    const r = await runScan({ root }, { exec: fakeExec({ exit: { trivy: 2 } }) });
    const trivy = r.tools.find((t) => t.tool === "trivy");
    assert.equal(trivy.status, "error");
    assert.match(trivy.error, /exit code 2/);
    assert.ok(r.findings.length > 0);
    assert.ok(r.coverage.byCategory.secrets.errored.includes("trivy"));
  });

  it("records unreadable output as a failure", async () => {
    const r = await runScan({ root, tools: ["checkov"] }, { exec: fakeExec({ raw: { checkov: "not json at all" } }) });
    assert.equal(r.tools[0].status, "error");
    assert.equal(r.verdict, "no-coverage");
  });

  it("applies the severity floor and the fail-on threshold", async () => {
    const r = await runScan({ root, minSeverity: "critical" }, { exec: fakeExec() });
    assert.equal(r.summary.total, 1);
    assert.equal(exitCodeFor(r, { failOn: "critical" }), 1);
    const none = await runScan({ root, minSeverity: "critical", categories: ["sast"] }, { exec: fakeExec() });
    assert.equal(exitCodeFor(none, { failOn: "critical" }), 0);
  });

  it("rejects unknown categories, unknown tools and missing directories", async () => {
    await assert.rejects(runScan({ root, categories: ["nope"] }, { exec: fakeExec() }), /Unknown categories/);
    await assert.rejects(runScan({ root, tools: ["nope"] }, { exec: fakeExec() }), /Unknown tools/);
    await assert.rejects(runScan({ root: join(root, "missing") }, { exec: fakeExec() }), /Not a directory/);
  });
});

describe("report", () => {
  it("emits SARIF 2.1.0 with one run per scanner that executed", async () => {
    const r = await runScan({ root }, { exec: fakeExec() });
    const s = JSON.parse(toSarif(r));
    assert.equal(s.version, "2.1.0");
    assert.ok(s.runs.length >= 4);
    const res = s.runs.flatMap((x) => x.results);
    assert.equal(res.length, 4);
    assert.ok(res.every((x) => x.ruleId && x.level && x.partialFingerprints["ossSecurity/v1"]));
  });

  it("a clean scan still lists the scanners in SARIF", async () => {
    const r = await runScan({ root }, { exec: fakeExec({ outputs: { gitleaks: [], trivy: { Results: [] }, "osv-scanner": { results: [] }, opengrep: { results: [], paths: { scanned: ["a"] } }, checkov: {} } }) });
    assert.ok(JSON.parse(toSarif(r)).runs.length >= 1);
  });
});

describe("mcp server", () => {
  it("confines paths to the allowed root", () => {
    assert.equal(confine(root, "src"), resolve(root, "src"));
    assert.equal(confine(root, undefined), resolve(root));
    assert.throws(() => confine(root, ".."), /outside/);
    assert.throws(() => confine(root, "../x"), /outside/);
    assert.throws(() => confine(root, resolve(root, "..")), /outside/);
  });

  it("speaks the protocol", async () => {
    const init = await handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } });
    assert.equal(init.result.protocolVersion, "2025-03-26");
    assert.equal(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
    const list = await handle({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.deepEqual(list.result.tools.map((t) => t.name), ["sec_scan_status", "sec_scan", "sec_scan_secrets", "sec_scan_deps", "sec_scan_iac", "sec_scan_code"]);
    assert.equal((await handle({ jsonrpc: "2.0", id: 3, method: "nope" })).error.code, -32601);
  });

  it("runs a scan through tools/call and refuses an escaping path", async () => {
    const ctx = { root, deps: { exec: fakeExec() } };
    const ok = await handle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "sec_scan_code", arguments: {} } }, ctx);
    assert.match(ok.result.content[0].text, /Code \(SAST\)/);
    const bad = await handle({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "sec_scan", arguments: { path: ".." } } }, ctx);
    assert.equal(bad.result.isError, true);
    const unknown = await handle({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "rm_rf" } }, ctx);
    assert.equal(unknown.result.isError, true);
  });
});

describe("cli args", () => {
  it("parses flags", () => {
    const o = parseArgs(["repo", "--only", "deps,iac", "--exclude", "a", "--exclude", "b", "--fail-on", "high", "--timeout", "30", "--strict"]);
    assert.equal(o.root, "repo");
    assert.deepEqual(o.categories, ["deps", "iac"]);
    assert.deepEqual(o.excludes, ["a", "b"]);
    assert.equal(o.timeoutMs, 30000);
    assert.equal(o.strict, true);
  });

  it("rejects bad input", () => {
    assert.throws(() => parseArgs(["--fail-on", "severe"]), /--fail-on/);
    assert.throws(() => parseArgs(["--nope"]), /Unknown flag/);
    assert.throws(() => parseArgs(["--only"]), /needs a value/);
    assert.throws(() => parseArgs(["--format", "xml"]), /--format/);
    assert.throws(() => parseArgs(["a", "b"]), /Unexpected/);
  });
});
