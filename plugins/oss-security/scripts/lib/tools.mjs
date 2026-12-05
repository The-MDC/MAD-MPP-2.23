// Registry of the five scanners: how to find them, how to call them, how to read their output.
// Nothing here installs anything. `install` is only a hint shown to the user.
import { parseCheckov, parseGitleaks, parseOpengrep, parseOsv, parseTrivy } from "./parsers.mjs";

const TRIVY_SCANNER = { deps: "vuln", iac: "misconfig", secrets: "secret" };

export const TOOLS = {
  gitleaks: {
    label: "Gitleaks",
    bin: "gitleaks",
    categories: ["secrets"],
    versionArgs: ["version"],
    okCodes: [0, 1],
    install: { winget: "Gitleaks.Gitleaks", sizeMB: 8, note: "Windows release zip is about 8 MB" },
    // Gitleaks writes its report to a file; the runner reads it back and deletes it.
    reportFile: true,
    build: ({ root, reportPath }) => [
      "dir",
      "--report-format",
      "json",
      "--report-path",
      reportPath,
      "--redact",
      "--no-banner",
      "--exit-code",
      "0",
      root,
    ],
    parse: parseGitleaks,
  },
  trivy: {
    label: "Trivy",
    bin: "trivy",
    categories: ["deps", "iac", "secrets"],
    versionArgs: ["--version"],
    okCodes: [0],
    install: { winget: "AquaSecurity.Trivy", sizeMB: 51, note: "Windows release zip is about 51 MB" },
    build: ({ root, categories, excludes }) => [
      "fs",
      "--format",
      "json",
      "--quiet",
      "--exit-code",
      "0",
      "--scanners",
      categories.map((c) => TRIVY_SCANNER[c]).filter(Boolean).join(","),
      ...excludes.flatMap((e) => ["--skip-dirs", e]),
      root,
    ],
    parse: parseTrivy,
  },
  "osv-scanner": {
    label: "OSV-Scanner",
    bin: "osv-scanner",
    categories: ["deps"],
    versionArgs: ["--version"],
    // 1 = vulnerabilities found, 128 = no packages found
    okCodes: [0, 1, 128],
    install: { winget: "Google.OSVScanner", sizeMB: 56, note: "Windows binary is about 56 MB" },
    build: ({ root }) => ["scan", "source", "--format", "json", "-r", root],
    parse: parseOsv,
  },
  opengrep: {
    label: "Opengrep",
    bin: "opengrep",
    fallbackBin: "semgrep", // same CLI flags and JSON shape
    categories: ["sast"],
    versionArgs: ["--version"],
    okCodes: [0, 1],
    install: {
      manual: "https://github.com/opengrep/opengrep/releases (opengrep_windows_x86.zip, about 42 MB)",
      sizeMB: 42,
      note: "Not on winget or PyPI. `pip install semgrep` also works: the runner falls back to it.",
    },
    build: ({ root, excludes, opengrepConfig }) => [
      "scan",
      "--config",
      opengrepConfig || "auto",
      "--json",
      "--quiet",
      ...excludes.flatMap((e) => ["--exclude", e]),
      root,
    ],
    parse: (data, ctx, bin) => parseOpengrep(data, ctx, bin === "semgrep" ? "semgrep" : "opengrep"),
  },
  checkov: {
    label: "Checkov",
    bin: "checkov",
    categories: ["iac"],
    versionArgs: ["--version"],
    okCodes: [0, 1],
    install: { pip: "checkov", note: "pip install checkov (3.4.14 at time of writing); use pipx or a venv, not the system Python" },
    build: ({ root, excludes }) => [
      "-d",
      root,
      "-o",
      "json",
      "--quiet",
      "--compact",
      "--soft-fail",
      ...excludes.flatMap((e) => ["--skip-path", e]),
    ],
    parse: parseCheckov,
  },
};

export const TOOL_NAMES = Object.keys(TOOLS);

export const envBinName = (tool) => `OSS_SECURITY_${tool.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_BIN`;
