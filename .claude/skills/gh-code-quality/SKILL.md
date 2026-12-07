---
name: gh-code-quality
description: Use GitHub Code Quality, coverage reporting and rulesets to turn quality findings into enforceable merge rules. Use when asked about code quality gates, coverage thresholds, branch rulesets, or "ship with quality".
---

Based on the GitHub Skills course "Ship with Quality" (MIT), rewritten for this repo. The course describes Code Quality as a GitHub feature; availability and billing for this account are not verified. Check the Security and quality tab and the billing note before relying on it.

## The idea
Move from optional checks to enforced policy, in four layers:
1. **Standard findings**: static-analysis (CodeQL-based) maintainability and reliability findings across the codebase
2. **AI findings**: Copilot-driven review of recently changed files, on any language; may be empty on a quiet repo
3. **Coverage**: tests upload Cobertura coverage with `actions/upload-code-coverage`; the workflow needs `code-quality: write`; results appear as a PR comment
4. **Rulesets**: turn finding severity and coverage into merge requirements (block when unresolved findings exceed a threshold or coverage drops)

Enabling Code Quality starts an analysis workflow on the default branch and uses Actions minutes.

## Read-only checks
```
gh api repos/{owner}/{repo}/rulesets --jq '.[] | "\(.id) \(.name) \(.enforcement) \(.target)"'
gh api repos/{owner}/{repo}/branches/main/protection --jq '.required_status_checks.contexts' 
```
(the second call errors if classic protection is not used; that is fine.)

## Before adding any gate
- Count what the gate actually checks. A required check or coverage filter that matches zero files passes silently; this repo has had exactly that (`contracts/script/**`, `master-maths/`, Placeholder Guard pathspecs)
- A required check name must match the real job name, or the PR can never merge or is never blocked
- Coverage here must come from CI: no local test run is available in the agent container
- Roll out in "evaluate" mode first, then "active"

## Rules
- Creating or editing a ruleset changes who can merge: propose it, wait for a yes
- Never lower a threshold to get a PR through
