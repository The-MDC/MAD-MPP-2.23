---
name: gh-copilot-customization
description: Customise GitHub Copilot for this repo with custom instructions, file-scoped instruction files, agent skills and custom agents. Use when asked to add or fix .github/copilot-instructions.md, *.instructions.md, .github/skills or *.agent.md files.
---

Based on the GitHub Skills course "Customize your GitHub Copilot experience" (MIT), rewritten for this repo.

## The four layers
| File | Scope | Purpose |
|---|---|---|
| `.github/copilot-instructions.md` | Whole repo | Project purpose, structure, build and test commands, conventions |
| `.github/instructions/<name>.instructions.md` | Files matching `applyTo` | Rules for one area; frontmatter has `description` and `applyTo` (a glob such as `verify/lib/**/*.ts`) |
| `.github/skills/<name>/SKILL.md` | On demand | A reusable workflow. Only `name` and `description` load at startup; the body loads when the task matches; `scripts/` and `references/` load when needed (open Agent Skills standard) |
| `.github/agents/<name>.agent.md` | Chosen by the user | A specialised persona with `tools` and optional `handoffs` to another agent |

## For this repo
- **One source of truth.** `CLAUDE.md` and `docs/MAD_GAMBIT_MASTER.md` are authoritative. Keep `copilot-instructions.md` short and point to them; do not copy their rules, or the copies will drift
- **`AGENTS.md` is the in-app MADHAT'r persona, not instructions for coding agents.** Some tools read `AGENTS.md` as agent instructions; check whether Copilot does here and, if so, say so before adding anything that relies on it
- Do not create a second planning document; plans and decisions go into MASTER
- Facts that belong in instructions: Next.js app in `verify/` (Vercel root), Foundry in `contracts/`, ADR-008 (`pg` Pool in Route Handlers), `npm ci` only through CI, never hand-edit `package-lock.json`

## Writing good instructions
- Say what to do and how to verify it, in commands: build, test, lint
- Be specific and testable ("use placeholders, never string-built SQL") rather than vague ("write secure code")
- Keep each file small; split by area with `applyTo`
- Test with a real prompt and check the response cites the instruction

## Rules
- Adding these files changes how an agent behaves for everyone: propose the content, then commit via PR
- A skill or agent that grants a tool (shell, web) is a permission decision: list the tools in the PR description
