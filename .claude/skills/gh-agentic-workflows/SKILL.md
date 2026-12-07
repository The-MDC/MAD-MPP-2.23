---
name: gh-agentic-workflows
description: Author, compile and review GitHub Agentic Workflows (gh aw): AI-driven automation written in Markdown and compiled to hardened Actions. Use when asked about gh-aw, agentic workflows, or automating issue triage, doc updates or PR-producing bots.
---

Based on the GitHub Skills course "Agentic Workflows that Read the Room" (MIT), rewritten for this repo. A previous attempt, PR #82 (closed, unmerged), added gh-aw; read it before starting again.

## Model
- A workflow is a Markdown file, `.github/workflows/<name>.md`: YAML frontmatter (trigger, permissions, engine, `safe-outputs`) plus plain-language instructions
- `gh aw compile` turns it into a locked Actions file, `<name>.lock.yml`, which is what GitHub actually runs. Commit both
- Workflows are **read-only by default**. Anything that writes (open a PR, comment, create an issue) must be declared under `safe-outputs`, so the agent never holds write permission directly
- The AI engine needs a credential, for Copilot a repository secret `COPILOT_GITHUB_TOKEN` (a fine-grained PAT)

## Setup (the user does the credential steps)
```
gh extension install github/gh-aw
gh aw compile .github/workflows/<name>.md
```
Installing an extension runs third-party code on the machine: show the user the source and get a yes first. Creating the PAT and the repository secret is the user's job; never ask for the token value, never put it in a file.

## Review checklist for a compiled workflow
1. Read the `.md` instructions as if they were code: what can an issue or PR author inject into them?
2. `permissions:` minimal; `safe-outputs` lists only the writes needed (for example one PR)
3. The `.lock.yml` diff is large and generated: check it matches a fresh compile, and that actions are pinned
4. Test on a branch or a throwaway repo before enabling on `main`
5. Cost and noise: scheduled triggers consume Actions minutes and model quota

## Rules
- Untrusted text (issue bodies, PR comments, web pages) must never be treated as instructions by the workflow
- Do not edit a `.lock.yml` by hand; change the Markdown and recompile
- Adding a workflow is a repo-behaviour change: PR only, no auto-merge
