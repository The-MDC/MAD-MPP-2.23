---
name: oss-security-scan
description: Scan a codebase for leaked secrets, vulnerable dependencies, infrastructure-as-code misconfigurations and code flaws with Gitleaks, Trivy, OSV-Scanner, Opengrep and Checkov, merged into one report that states what was NOT scanned. Use for security checks before a commit or PR, dependency audits, secret hunts, IaC review, or when asked for an open-source alternative to Aikido or Snyk.
---

# oss-security-scan

One command runs five open-source scanners, merges their output, removes duplicates, and reports coverage honestly.

| Category | Scanners | Covers |
|---|---|---|
| secrets | Gitleaks, Trivy | API keys, tokens, private keys in the working tree |
| deps | Trivy, OSV-Scanner | Known CVEs and advisories in lockfiles and manifests |
| iac | Checkov, Trivy | Terraform, Dockerfile, Kubernetes, GitHub Actions misconfigurations |
| sast | Opengrep (or Semgrep) | Injection, unsafe APIs and other code patterns |

## Run it

```
node plugins/oss-security/scripts/scan.mjs [path] [flags]
node plugins/oss-security/scripts/scan.mjs --status        # which scanners are installed
```

Common flags: `--only secrets,deps` · `--fail-on high` · `--min-severity medium` · `--format sarif --output out.sarif` · `--strict` · `--exclude <dir>`. Run with `--help` for all of them.

When the `oss-security` MCP server is loaded, use `sec_scan_status`, `sec_scan`, `sec_scan_secrets`, `sec_scan_deps`, `sec_scan_iac`, `sec_scan_code` instead of the shell.

## Reading the result

1. **Verdict first.** `CLEAN` means every requested category was scanned and nothing was found. `NO FINDINGS, BUT INCOMPLETE` is not a pass. `NOTHING WAS SCANNED` means no scanner ran, so there is no evidence either way.
2. **Coverage table second.** A category is `NOT SCANNED` when no scanner for it ran, or when a scanner ran but looked at nothing in a repo that has files for it. Name these gaps to the user before listing findings.
3. **Findings third**, highest severity first. A finding tagged `gitleaks+trivy` was found by both. Secret values are never shown; do not try to recover them.

Exit codes: `0` ok · `1` a finding at `--fail-on` · `2` usage error · `3` nothing scanned · `4` `--strict` and a category was not covered.

## Rules

- **Never install a scanner without the user's yes.** Each is 8 to 56 MB. `--status` prints the exact command and size.
- **A green result is only evidence if the coverage table shows the category scanned.** This repo has had gates that silently scanned nothing; check the file counts.
- Gitleaks here scans the working tree, not git history. For history: `gitleaks git <path>`.
- Do not paste a secret into chat, a commit, or an issue. If one is found, tell the user to rotate it and which file and line.
- Fix only when asked. Dependency fixes that touch `package-lock.json` must go through CI (`npm ci`), never a hand edit.
