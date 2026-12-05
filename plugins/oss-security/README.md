# oss-security

An open-source stand-in for the scanning half of Aikido and Vanta's tests: five scanners behind one command, one report, one MCP server.

| Category | Scanners |
|---|---|
| Secrets | [Gitleaks](https://github.com/gitleaks/gitleaks), [Trivy](https://github.com/aquasecurity/trivy) |
| Dependencies | Trivy, [OSV-Scanner](https://github.com/google/osv-scanner) |
| Infrastructure as code | [Checkov](https://github.com/bridgecrewio/checkov), Trivy |
| Code (SAST) | [Opengrep](https://github.com/opengrep/opengrep), or Semgrep as a fallback |

The scanners are **not bundled and not installed by this plugin**. Missing ones are reported with an install command and size. Node 20 or later is the only requirement for the plugin itself; it has no npm dependencies.

## Use

```powershell
node plugins/oss-security/scripts/scan.mjs --status
node plugins/oss-security/scripts/scan.mjs . --fail-on high --strict
node plugins/oss-security/scripts/scan.mjs . --format sarif --output scan.sarif
node --test plugins/oss-security/scripts/scan.test.mjs
```

As a Claude Code plugin: `/plugin marketplace add The-MDC/MAD-MPP-2.23`, then `/plugin install oss-security@mad-gambit-tools`. That adds the `/sec-scan` command, the `oss-security-scan` skill and the MCP tools `sec_scan_status`, `sec_scan`, `sec_scan_secrets`, `sec_scan_deps`, `sec_scan_iac`, `sec_scan_code`.

Scanner binaries are found on `PATH`, or set `OSS_SECURITY_<TOOL>_BIN` (for example `OSS_SECURITY_TRIVY_BIN`). The MCP server only scans inside `OSS_SECURITY_ROOT` (default: its working directory).

## What makes it different from running the five tools by hand

- **It reports what it did not scan.** Exit code `3` when no scanner ran, `4` with `--strict` when any requested category had no working scanner. A scanner that exits 0 on a repo it never opened is shown as `NOT SCANNED`, not clean.
- **Cross-scanner de-duplication.** The same secret from Gitleaks and Trivy, or the same CVE from Trivy and OSV-Scanner, becomes one finding tagged with every scanner that saw it.
- **Secrets are never copied.** Gitleaks runs with `--redact`; the parsers never read `Match` or `Secret` fields.
- **No shell, no network calls of its own, no files left behind.** Scanners run without a shell. The one temporary file (the Gitleaks report) is deleted right after it is read. Some scanners fetch rule or vulnerability databases themselves; that is their behaviour, not this plugin's.

## Known limits

- **Parsers are tested against canned output, not against every real scanner version.** Run each scanner once on a real repo after installing it and compare the counts.
- Gitleaks scans the working tree, not git history (`gitleaks git` does that).
- Gitleaks and OSV-Scanner have no exclude flag here, so `node_modules` and friends are scanned and then filtered out of the report. Use `--tools` to skip a slow scanner.
- `--fail-on` looks at reported findings, so `--min-severity` above it hides them from the check.
- Not covered: DAST, container image scanning, SBOM export, license policy, cloud posture, and everything in Vanta that is not a code scan (policies, evidence, access reviews).
