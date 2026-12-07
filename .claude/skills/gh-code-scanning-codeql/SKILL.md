---
name: gh-code-scanning-codeql
description: Check, triage and fix GitHub code scanning (CodeQL) alerts on this repo with the gh CLI. Use when a CodeQL or "Analyze" check fails on a PR, when asked about code scanning alerts, or before a security review.
---

Based on the GitHub Skills course "Introduction to CodeQL" (MIT), rewritten for this repo.

## What it is
CodeQL is GitHub's static analyser. It runs on pushes and PRs (the `Analyze (...)` checks), and its results appear under Security > Code scanning. It finds injection, XSS and similar flaws, each labelled with a CWE.

## Check the setup (read-only)
```
gh api repos/{owner}/{repo}/code-scanning/default-setup
gh api repos/{owner}/{repo}/code-scanning/analyses --jq '.[0:5] | .[] | "\(.created_at) \(.tool.name) \(.category) \(.ref)"'
```
Confirm which languages are covered. CodeQL has no Solidity support (contracts use Slither) and `master-maths/` (Kotlin) needs the `java-kotlin` language; check whether it is in the list before assuming coverage.

## List and read alerts
```
gh api "repos/{owner}/{repo}/code-scanning/alerts?state=open&per_page=100" --jq '.[] | "#\(.number) \(.rule.security_severity_level // .rule.severity) \(.rule.id) \(.most_recent_instance.location.path):\(.most_recent_instance.location.start_line)"'
gh api repos/{owner}/{repo}/code-scanning/alerts/<n> --jq '{rule: .rule.id, desc: .rule.description, state, url: .html_url}'
```

## Fix flow
1. Read the alert and its data-flow path (source to sink) before editing.
2. Fix at the sink, not by hiding the input. SQL in this repo goes through the shared `pg` Pool (ADR-008): use placeholders, for example `pool.query("... WHERE name LIKE $1", [`%${name}%`])`, never string concatenation.
3. Open a PR. CodeQL re-scans it; after merge to main the alert closes by itself and keeps an audit trail.

## Dismissing is a decision
Dismiss only when the user agrees, with the reason and a comment:
```
gh api -X PATCH repos/{owner}/{repo}/code-scanning/alerts/<n> -f state=dismissed -f dismissed_reason="false positive" -f dismissed_comment="<why>"
```
Valid reasons: `false positive`, `won't fix`, `used in tests`. Never dismiss to make a check green.

## Rules
- A passing check is only evidence if the language of the changed files is in the analysed set
- Changing the code scanning setup (default vs advanced workflow) is a settings change: ask first
