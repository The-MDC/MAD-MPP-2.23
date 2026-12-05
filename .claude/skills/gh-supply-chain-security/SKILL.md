---
name: gh-supply-chain-security
description: Inspect and manage this repo's dependency supply chain on GitHub: dependency graph, Dependabot alerts, security updates, version updates, dependency review and SBOM. Use for Dependabot alerts or PRs, vulnerable-package questions, or lockfile changes.
---

Based on the GitHub Skills course "Secure your repository supply chain" (MIT), rewritten for this repo.

## The pieces
| Feature | What it does |
|---|---|
| Dependency graph | Lists packages from manifests and lockfiles; needed by the rest |
| Dependabot alerts | Flags a dependency that matches the GitHub Advisory Database (vulnerabilities and malware) |
| Security updates | Opens a PR automatically to fix an alert |
| Version updates | Opens PRs to keep versions current, configured in `.github/dependabot.yml` |
| Dependency review | Blocks a PR that adds a vulnerable dependency (`actions/dependency-review-action`) |

## Read-only checks
```
gh api "repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=100" --jq '.[] | "#\(.number) \(.security_advisory.severity) \(.dependency.package.name) \(.dependency.manifest_path) fix:\(.security_vulnerability.first_patched_version.identifier // "none")"'
gh api repos/{owner}/{repo} --jq '.security_and_analysis'
gh api repos/{owner}/{repo}/dependency-graph/sbom --jq '.sbom.packages | length'
gh pr list --author "app/dependabot" --state open
```

## Handling a Dependabot PR
1. Read what changed; a major bump needs a changelog read.
2. **Never hand-edit `package-lock.json`.** Every CI job runs `npm ci`; the lockfile changes only through Dependabot or a tool run, and CI is the only real verification here.
3. Do not merge all of them at once. Merging one can change transitive dependencies, and Dependabot closes the PRs that become obsolete.
4. Merging is the user's call.

## Enabling things (settings changes: ask first)
```
gh api -X PUT repos/{owner}/{repo}/vulnerability-alerts
gh api -X PUT repos/{owner}/{repo}/automated-security-fixes
```
Version updates are a file: add `.github/dependabot.yml` with an `updates:` entry per ecosystem (`npm` for `/verify`, `github-actions` for `/`, others as needed) and a schedule. Check the existing file before adding.

## Rules
- A vulnerable package with no patched version needs a decision (replace, pin, accept), not a silent dismiss
- Prefer pinning GitHub Actions to a commit SHA; Dependabot can keep them updated
- For a local, multi-scanner pass, use the `oss-security-scan` skill (Trivy and OSV-Scanner cover dependencies)
