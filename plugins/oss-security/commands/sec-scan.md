---
description: Run the open-source security scanners (Gitleaks, Trivy, OSV-Scanner, Opengrep, Checkov) on this repo and report findings and gaps
argument-hint: "[path] [--only secrets,deps,iac,sast] [--fail-on high] [--strict]"
---

Run the oss-security scan and report the result.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.mjs" $ARGUMENTS` from the repo root. If `${CLAUDE_PLUGIN_ROOT}` is not set, use `node plugins/oss-security/scripts/scan.mjs $ARGUMENTS`.
2. Start your answer with the verdict line and the **NOT SCANNED** categories, before any finding. A scan that covered nothing is not a pass.
3. For each missing scanner, give the install command from the report and its size. Do not install anything without the user's yes.
4. List findings by severity, with file and line, and the fix when the report gives one. Never print a secret value; the scanners redact them.
5. Do not edit code to fix findings unless the user asks.
