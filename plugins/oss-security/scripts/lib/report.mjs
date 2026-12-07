// Output formats: markdown for people, JSON for scripts, SARIF 2.1.0 for GitHub code scanning.
import { CATEGORY_LABEL, SEVERITIES } from "./model.mjs";

const STATUS_TEXT = {
  scanned: "scanned",
  "not-scanned": "NOT SCANNED",
  empty: "NOT SCANNED (tool looked at nothing)",
  "nothing-to-scan": "nothing to scan",
};

const VERDICT_TEXT = {
  clean: "CLEAN: every requested category was scanned and nothing was found.",
  "clean-partial": "NO FINDINGS, BUT INCOMPLETE: some categories were not scanned (see below). This is not a pass.",
  findings: "FINDINGS: see below.",
  "no-coverage": "NOTHING WAS SCANNED. No scanner ran successfully, so there is no evidence either way.",
};

const cell = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

function installHint(i) {
  if (!i) return "";
  if (i.winget) return `winget install ${i.winget} (${i.sizeMB} MB)`;
  if (i.pip) return `${i.note ?? `pip install ${i.pip}`}`;
  return i.manual ?? "";
}

export function statusMarkdown(status) {
  const rows = status.map((s) =>
    `| ${s.label} | ${s.categories.join(", ")} | ${s.found ? `installed (${cell(s.version) || "version unknown"})` : "MISSING"} | ${s.found ? "" : cell(installHint(s.install))} |`,
  );
  return ["| Scanner | Covers | State | Install |", "|---|---|---|---|", ...rows].join("\n");
}

export function toMarkdown(result, { maxShown = 50 } = {}) {
  const L = [];
  L.push(`# Security scan: ${result.root}`, "", `**${VERDICT_TEXT[result.verdict]}**`, "");
  const s = result.summary;
  L.push(
    `Findings: ${s.total} (${SEVERITIES.slice().reverse().map((x) => `${x} ${s.bySeverity[x] ?? 0}`).join(", ")}). ` +
      `Minimum severity shown: ${result.minSeverity}. Took ${(result.durationMs / 1000).toFixed(1)}s.`,
    "",
    "## Coverage",
    "",
    "| Category | Status | Scanners that ran | Missing | Failed | Relevant files | Checked |",
    "|---|---|---|---|---|---|---|",
  );
  for (const c of result.categories) {
    const v = result.coverage.byCategory[c];
    L.push(
      `| ${CATEGORY_LABEL[c]} | ${STATUS_TEXT[v.status]} | ${v.ran.join(", ") || "none"} | ${v.missing.join(", ") || "-"} | ${v.errored.join(", ") || "-"} | ${v.filesRelevant} | ${v.checked ?? "not reported"} |`,
    );
  }
  if (result.coverage.truncated) L.push("", "File discovery stopped at 250,000 files; relevant-file counts are a floor.");
  if (result.coverage.uncovered.length) {
    L.push("", `**NOT SCANNED:** ${result.coverage.uncovered.map((c) => CATEGORY_LABEL[c]).join(", ")}.`);
  }

  L.push("", "## Scanners", "", "| Scanner | State | Raw findings | Notes |", "|---|---|---|---|");
  for (const t of result.tools) {
    const state = t.status === "ok" ? `ran (${cell(t.version) || "version unknown"})` : t.status === "missing" ? "MISSING" : "FAILED";
    const note = t.status === "missing" ? installHint(t.install) : t.status === "error" ? t.error : t.warnings.join("; ");
    L.push(`| ${t.label} | ${state} | ${t.status === "ok" ? t.rawFindings : "-"} | ${cell(note)} |`);
  }

  if (result.findings.length) {
    L.push("", "## Findings");
    for (const cat of result.categories) {
      const list = result.findings.filter((f) => f.category === cat);
      if (!list.length) continue;
      L.push("", `### ${CATEGORY_LABEL[cat]} (${list.length})`, "");
      for (const f of list.slice(0, maxShown)) {
        const loc = f.file ? `${f.file}${f.line ? `:${f.line}` : ""}` : "(no file)";
        L.push(`- **${f.severity.toUpperCase()}** \`${f.ruleId}\` at \`${loc}\` [${f.tools.join("+")}]`);
        L.push(`  ${cell(f.message || f.title)}`);
        if (f.fix) L.push(`  Fix: ${cell(f.fix)}`);
      }
      if (list.length > maxShown) L.push("", `…and ${list.length - maxShown} more in this category (use --format json for all).`);
    }
    if (result.truncated) L.push("", `${result.truncated} further findings were cut by --max-findings.`);
  }
  return `${L.join("\n")}\n`;
}

export const toJson = (result) => `${JSON.stringify(result, null, 2)}\n`;

const SARIF_LEVEL = { critical: "error", high: "error", medium: "warning", low: "note", info: "note" };

export function toSarif(result) {
  // One run per scanner that executed, so a clean scan still records which scanners looked.
  const byTool = new Map(result.tools.filter((t) => t.status === "ok").map((t) => [t.tool === "opengrep" && t.bin && /semgrep/i.test(t.bin) ? "semgrep" : t.tool, []]));
  for (const f of result.findings) {
    const key = f.tools?.[0] ?? f.tool;
    if (!byTool.has(key)) byTool.set(key, []);
    byTool.get(key).push(f);
  }
  const runs = [...byTool].map(([tool, list]) => {
    const rules = new Map();
    for (const f of list) {
      if (!rules.has(f.ruleId)) {
        rules.set(f.ruleId, {
          id: f.ruleId,
          name: f.title,
          shortDescription: { text: String(f.title ?? f.ruleId).slice(0, 200) },
          ...(f.url ? { helpUri: f.url } : {}),
        });
      }
    }
    return {
      tool: { driver: { name: tool, informationUri: "https://github.com", rules: [...rules.values()] } },
      results: list.map((f) => ({
        ruleId: f.ruleId,
        level: SARIF_LEVEL[f.severity] ?? "warning",
        message: { text: `${f.message || f.title}${f.fix ? ` Fix: ${f.fix}` : ""}` },
        locations: f.file
          ? [{ physicalLocation: { artifactLocation: { uri: f.file }, ...(f.line ? { region: { startLine: f.line, ...(f.endLine ? { endLine: f.endLine } : {}) } } : {}) } }]
          : [],
        partialFingerprints: { "ossSecurity/v1": f.id },
        properties: { category: f.category, severity: f.severity, alsoFoundBy: f.tools },
      })),
    };
  });
  return `${JSON.stringify({ version: "2.1.0", $schema: "https://json.schemastore.org/sarif-2.1.0.json", runs }, null, 2)}\n`;
}
