// Shared vocabulary for the oss-security toolset: severities, categories, path helpers, fingerprints.
import { createHash } from "node:crypto";

export const SEVERITIES = ["info", "low", "medium", "high", "critical"];
export const CATEGORIES = ["secrets", "deps", "iac", "sast"];

export const CATEGORY_LABEL = {
  secrets: "Secrets",
  deps: "Dependencies",
  iac: "Infrastructure as code",
  sast: "Code (SAST)",
};

export const sevRank = (s) => Math.max(0, SEVERITIES.indexOf(String(s ?? "").toLowerCase()));

/** Map any scanner's severity word to ours. Returns `fallback` for anything unrecognised. */
export function normSeverity(raw, fallback = "medium") {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "critical" || s === "crit") return "critical";
  if (s === "high" || s === "error" || s === "important") return "high";
  if (s === "medium" || s === "moderate" || s === "warning" || s === "warn") return "medium";
  if (s === "low" || s === "minor") return "low";
  if (s === "info" || s === "informational" || s === "note") return "info";
  return fallback;
}

export function cvssToSeverity(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  if (n >= 9) return "critical";
  if (n >= 7) return "high";
  if (n >= 4) return "medium";
  if (n > 0) return "low";
  return "info";
}

/** Root-relative, forward-slash path. `leadingSlashIsRelative` is for Checkov, which reports "/main.tf". */
export function toRel(root, p, { leadingSlashIsRelative = false } = {}) {
  if (!p) return "";
  let s = String(p).replace(/\\/g, "/");
  if (leadingSlashIsRelative) return s.replace(/^\/+/, "").replace(/^\.\//, "");
  const r = String(root).replace(/\\/g, "/").replace(/\/+$/, "");
  const win = process.platform === "win32";
  const a = win ? s.toLowerCase() : s;
  const b = win ? r.toLowerCase() : r;
  if (a.startsWith(`${b}/`)) s = s.slice(r.length + 1);
  return s.replace(/^\.\//, "");
}

/** True when `rel` sits under one of the excluded names (a bare name matches at any depth). */
export function isExcluded(rel, excludes) {
  if (!rel || !excludes?.length) return false;
  const segs = rel.split("/");
  return excludes.some((e) => {
    const x = String(e).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
    return x.includes("/") ? rel === x || rel.startsWith(`${x}/`) : segs.includes(x);
  });
}

export function fingerprint(f) {
  return createHash("sha1")
    .update([f.tool, f.ruleId, f.file, f.line ?? "", f.pkg ?? "", f.version ?? ""].join("|"))
    .digest("hex")
    .slice(0, 12);
}

export const DEFAULT_EXCLUDES = ["node_modules", ".git", ".next", "dist", "build", "coverage", ".venv", ".turbo", "out"];
