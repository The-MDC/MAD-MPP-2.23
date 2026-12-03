// One parser per scanner. Each takes the scanner's parsed JSON and returns
//   { findings: Finding[], checked: number | null, warnings: string[] }
// `checked` is how much the scanner says it looked at (null = it does not say).
// Parsers are defensive: every field is optional, because scanner output changes between versions.
//
// SECRET HANDLING: no parser copies a matched secret value. Gitleaks runs with --redact, and the Trivy
// `Match` field and Gitleaks `Match`/`Secret` fields are never read.
import { cvssToSeverity, normSeverity, toRel } from "./model.mjs";

const arr = (x) => (Array.isArray(x) ? x : []);

export function parseGitleaks(data, ctx) {
  const findings = arr(data).map((r) => ({
    tool: "gitleaks",
    category: "secrets",
    ruleId: r.RuleID ?? "secret",
    title: r.Description || r.RuleID || "Possible secret",
    severity: "high",
    file: toRel(ctx.root, r.File),
    line: r.StartLine ?? null,
    endLine: r.EndLine ?? r.StartLine ?? null,
    message: `Possible secret (${r.RuleID ?? "unknown rule"}); value redacted`,
    fix: "Rotate the credential, remove it from the file and from git history, and load it from an environment variable or secret manager.",
    url: null,
    ids: [],
  }));
  return { findings, checked: null, warnings: [] };
}

export function parseTrivy(data, ctx) {
  const findings = [];
  const results = arr(data?.Results);
  for (const res of results) {
    const file = toRel(ctx.root, res.Target);
    for (const v of arr(res.Vulnerabilities)) {
      findings.push({
        tool: "trivy",
        category: "deps",
        ruleId: v.VulnerabilityID ?? "vulnerability",
        title: v.Title || v.VulnerabilityID || "Vulnerable dependency",
        severity: normSeverity(v.Severity, "medium"),
        file,
        line: null,
        endLine: null,
        pkg: v.PkgName ?? null,
        version: v.InstalledVersion ?? null,
        message: `${v.PkgName}@${v.InstalledVersion} is affected by ${v.VulnerabilityID}`,
        fix: v.FixedVersion ? `Upgrade ${v.PkgName} to ${v.FixedVersion}` : "No fixed version has been published",
        url: v.PrimaryURL ?? null,
        ids: [v.VulnerabilityID].filter(Boolean),
      });
    }
    for (const m of arr(res.Misconfigurations)) {
      if (m.Status && m.Status !== "FAIL") continue;
      findings.push({
        tool: "trivy",
        category: "iac",
        ruleId: m.AVDID || m.ID || "misconfiguration",
        title: m.Title || m.ID || "Misconfiguration",
        severity: normSeverity(m.Severity, "medium"),
        file,
        line: m.CauseMetadata?.StartLine ?? null,
        endLine: m.CauseMetadata?.EndLine ?? null,
        message: m.Message || m.Description || "",
        fix: m.Resolution || null,
        url: m.PrimaryURL ?? null,
        ids: [],
      });
    }
    for (const s of arr(res.Secrets)) {
      findings.push({
        tool: "trivy",
        category: "secrets",
        ruleId: s.RuleID ?? "secret",
        title: s.Title || s.RuleID || "Possible secret",
        severity: normSeverity(s.Severity, "high"),
        file,
        line: s.StartLine ?? null,
        endLine: s.EndLine ?? s.StartLine ?? null,
        message: `Possible ${s.Title || "secret"}; value not shown`,
        fix: "Rotate the credential and remove it from the file and from git history.",
        url: null,
        ids: [],
      });
    }
  }
  // A clean Trivy run reports no Results at all, so "0" cannot be told apart from "looked at nothing".
  return { findings, checked: results.length || null, warnings: [] };
}

function osvSeverity(v, groups) {
  const db = v.database_specific?.severity;
  if (db) return normSeverity(db, "medium");
  const g = arr(groups).find((x) => arr(x.ids).includes(v.id) || arr(x.aliases).includes(v.id));
  return cvssToSeverity(g?.max_severity) ?? "medium";
}

export function parseOsv(data, ctx) {
  const findings = [];
  let packages = 0;
  for (const res of arr(data?.results)) {
    const file = toRel(ctx.root, res.source?.path);
    for (const p of arr(res.packages)) {
      packages++;
      const name = p.package?.name;
      const version = p.package?.version;
      for (const v of arr(p.vulnerabilities)) {
        const fixed = [
          ...new Set(
            arr(v.affected)
              .flatMap((a) => arr(a.ranges))
              .flatMap((r) => arr(r.events))
              .map((e) => e.fixed)
              .filter(Boolean),
          ),
        ].slice(0, 3);
        findings.push({
          tool: "osv-scanner",
          category: "deps",
          ruleId: v.id ?? "vulnerability",
          title: v.summary || v.id || "Vulnerable dependency",
          severity: osvSeverity(v, p.groups),
          file,
          line: null,
          endLine: null,
          pkg: name ?? null,
          version: version ?? null,
          message: `${name}@${version} is affected by ${v.id}`,
          fix: fixed.length ? `Upgrade ${name} to ${fixed.join(" or ")}` : "No fixed version has been published",
          url: v.id ? `https://osv.dev/${v.id}` : null,
          ids: [v.id, ...arr(v.aliases)].filter(Boolean),
        });
      }
    }
  }
  return {
    findings,
    checked: packages,
    warnings: packages === 0 ? ["OSV-Scanner found no lockfiles or manifests to check"] : [],
  };
}

const SAST_SEVERITY = { ERROR: "high", WARNING: "medium", INFO: "low" };

/** Opengrep and Semgrep share one JSON shape. */
export function parseOpengrep(data, ctx, tool = "opengrep") {
  const findings = arr(data?.results).map((r) => {
    const sev = String(r.extra?.severity ?? "").toUpperCase();
    const refs = r.extra?.metadata?.references;
    return {
      tool,
      category: "sast",
      ruleId: r.check_id ?? "rule",
      title: String(r.check_id ?? "rule").split(".").pop(),
      severity: SAST_SEVERITY[sev] ?? normSeverity(sev, "medium"),
      file: toRel(ctx.root, r.path),
      line: r.start?.line ?? null,
      endLine: r.end?.line ?? null,
      message: r.extra?.message ?? "",
      fix: r.extra?.fix ? `Suggested fix: ${r.extra.fix}` : null,
      url: Array.isArray(refs) ? (refs[0] ?? null) : (r.extra?.metadata?.source ?? null),
      ids: arr(r.extra?.metadata?.cwe).map((c) => String(c).split(":")[0]),
    };
  });
  const nErr = arr(data?.errors).length;
  return {
    findings,
    checked: Array.isArray(data?.paths?.scanned) ? data.paths.scanned.length : null,
    warnings: nErr ? [`${nErr} rule or parse errors were reported`] : [],
  };
}

export function parseCheckov(data, ctx) {
  const blocks = Array.isArray(data) ? data : data ? [data] : [];
  const findings = [];
  let parsed = 0;
  let sawSummary = false;
  for (const b of blocks) {
    if (b?.summary?.parsed_file_count != null) {
      parsed += Number(b.summary.parsed_file_count) || 0;
      sawSummary = true;
    }
    for (const c of arr(b?.results?.failed_checks)) {
      findings.push({
        tool: "checkov",
        category: "iac",
        ruleId: c.check_id ?? "check",
        title: c.check_name || c.check_id || "Failed check",
        severity: normSeverity(c.severity, "medium"),
        file: toRel(ctx.root, c.repo_file_path ?? c.file_path, { leadingSlashIsRelative: true }),
        line: c.file_line_range?.[0] ?? null,
        endLine: c.file_line_range?.[1] ?? null,
        message: `${c.check_name ?? c.check_id}${c.resource ? ` (${c.resource})` : ""}`,
        fix: c.guideline ? `See ${c.guideline}` : null,
        url: c.guideline ?? null,
        ids: [],
      });
    }
  }
  return {
    findings,
    checked: sawSummary ? parsed : null,
    warnings: sawSummary && parsed === 0 ? ["Checkov parsed no infrastructure files"] : [],
  };
}
