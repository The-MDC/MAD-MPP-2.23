---
name: gh-secret-scanning
description: Check GitHub secret scanning and push protection on this repo, triage secret alerts, and handle a leaked credential safely. Use when a secret alert or push-protection block appears, when a key may have been committed, or when asked about secret scanning.
---

Based on the GitHub Skills course "Introduction to secret scanning" (MIT), rewritten for this repo.

## What it is
- **Secret scanning** finds known credential patterns already in the repo (all branches and history, plus issues and PRs). It is free on public repos.
- **Push protection** blocks a push that contains a high-confidence secret before it lands.
- This repo also runs TruffleHog in CI and can run Gitleaks through the `oss-security` plugin; they overlap, none replaces the others.

## Check the setup (read-only)
```
gh api repos/{owner}/{repo} --jq '.security_and_analysis'
```
Look for `secret_scanning` and `secret_scanning_push_protection` both `enabled`.

## List alerts without printing the secret
```
gh api "repos/{owner}/{repo}/secret-scanning/alerts?state=open&per_page=100" --jq '.[] | "#\(.number) \(.secret_type_display_name) \(.created_at)"'
```
Do not select the `secret` field and do not paste it anywhere. Locations: `gh api repos/{owner}/{repo}/secret-scanning/alerts/<n>/locations --jq '.[] | .details.path'`.

## When a real secret leaks
1. **Revoke or rotate it with the provider first.** Assume it is exposed. Removing it from the code does not undo that.
2. Tell the user which provider and which file and line; never repeat the value.
3. Remove it from the code and load it from an environment variable or secret manager.
4. Only then close the alert, with the user's agreement:
```
gh api -X PATCH repos/{owner}/{repo}/secret-scanning/alerts/<n> -f state=resolved -f resolution=revoked
```
Resolutions: `revoked`, `false_positive`, `wont_fix`, `used_in_tests`.
5. Purging history (force-push rewrite) is destructive and affects everyone: ask before proposing it.

## Push protection
If a push is blocked, fix the file instead of bypassing. Bypass reasons (`used_in_tests`, `false_positive`, `will_fix_later`) are for the user to choose, not for you.

## Rules
- Never create fake or real credentials in the repo to "test" detection
- Enabling features is a settings change: ask first
