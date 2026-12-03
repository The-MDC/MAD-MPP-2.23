---
name: oss-security-scan
description: Scan this repo for leaked secrets, vulnerable dependencies, IaC misconfigurations and code flaws with Gitleaks, Trivy, OSV-Scanner, Opengrep and Checkov, and report what was NOT scanned. Use before a PR, for dependency or secret audits, or when asked for an open-source Aikido/Snyk alternative.
---

The full instructions live in `plugins/oss-security/skills/oss-security-scan/SKILL.md`. Read that file and follow it.

Quick start from the repo root:

```
node plugins/oss-security/scripts/scan.mjs --status
node plugins/oss-security/scripts/scan.mjs . --fail-on high --strict
```

Lead with the verdict and any NOT SCANNED categories. Install nothing without the user's yes.
