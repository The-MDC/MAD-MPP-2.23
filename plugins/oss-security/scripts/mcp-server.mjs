#!/usr/bin/env node
// Minimal MCP server (stdio, newline-delimited JSON-RPC) exposing the scanners as tools.
// Paths are confined to OSS_SECURITY_ROOT (default: the working directory).
import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { statusMarkdown, toJson, toMarkdown } from "./lib/report.mjs";
import { getStatus, runScan } from "./lib/run.mjs";

const SEV = ["info", "low", "medium", "high", "critical"];

const scanProps = {
  path: { type: "string", description: "Directory to scan, inside the allowed root. Default: the root." },
  min_severity: { type: "string", enum: SEV, description: "Hide findings below this severity. Default low." },
  tools: { type: "array", items: { type: "string", enum: ["gitleaks", "trivy", "osv-scanner", "opengrep", "checkov"] }, description: "Restrict to these scanners." },
  exclude: { type: "array", items: { type: "string" }, description: "Extra directory names or paths to skip." },
  max_findings: { type: "integer", minimum: 1, maximum: 2000, description: "Cap on findings listed. Default 50." },
  format: { type: "string", enum: ["md", "json"], description: "md (default) or json." },
};

const TOOLS = [
  { name: "sec_scan_status", description: "Show which of Gitleaks, Trivy, OSV-Scanner, Opengrep and Checkov are installed, with install commands for the missing ones.", inputSchema: { type: "object", properties: {} } },
  { name: "sec_scan", description: "Scan a directory for secrets, vulnerable dependencies, IaC misconfigurations and code flaws with every installed scanner. Reports what was NOT scanned.", inputSchema: { type: "object", properties: scanProps } },
  { name: "sec_scan_secrets", description: "Secrets only (Gitleaks, Trivy).", inputSchema: { type: "object", properties: scanProps } },
  { name: "sec_scan_deps", description: "Vulnerable dependencies only (Trivy, OSV-Scanner).", inputSchema: { type: "object", properties: scanProps } },
  { name: "sec_scan_iac", description: "Infrastructure-as-code misconfigurations only (Trivy, Checkov).", inputSchema: { type: "object", properties: scanProps } },
  { name: "sec_scan_code", description: "Static analysis of source code only (Opengrep or Semgrep).", inputSchema: { type: "object", properties: scanProps } },
];

const ONLY = { sec_scan_secrets: ["secrets"], sec_scan_deps: ["deps"], sec_scan_iac: ["iac"], sec_scan_code: ["sast"] };

/** Resolve `path` inside `allowedRoot` or throw. Rejects `..` escapes and other drives. */
export function confine(allowedRoot, path) {
  const base = resolve(allowedRoot);
  const target = resolve(base, path ?? ".");
  const rel = relative(base, target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error(`Path is outside the allowed root (${base})`);
  return target;
}

const text = (t, isError = false) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });

export async function callTool(name, args = {}, { root = process.env.OSS_SECURITY_ROOT || process.cwd(), deps } = {}) {
  if (name === "sec_scan_status") return text(statusMarkdown(await getStatus(deps?.exec)));
  if (!TOOLS.some((t) => t.name === name)) return text(`Unknown tool ${name}`, true);
  try {
    const result = await runScan(
      {
        root: confine(root, args.path),
        categories: ONLY[name],
        tools: args.tools,
        minSeverity: args.min_severity,
        excludes: args.exclude,
        maxFindings: args.max_findings ?? 50,
      },
      deps,
    );
    return text(args.format === "json" ? toJson(result) : toMarkdown(result));
  } catch (e) {
    return text(`Scan failed: ${e.message}`, true);
  }
}

export async function handle(msg, ctx = {}) {
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: msg.id, error: { code, message } });
  if (msg.id === undefined) return null; // notification
  switch (msg.method) {
    case "initialize":
      return reply({ protocolVersion: msg.params?.protocolVersion ?? "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "oss-security", version: "0.1.0" } });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call":
      return reply(await callTool(msg.params?.name, msg.params?.arguments, ctx));
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

function serve() {
  let buf = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", async (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`);
        continue;
      }
      const out = await handle(msg);
      if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) serve();
