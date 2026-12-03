---
name: gh-agent-orchestration
description: Plan and run multi-agent work with an orchestrator, specialist agents, parallel build steps and a validation hand-off, using Copilot CLI custom agents or Claude Code subagents. Use when a task splits into independent parts, or when asked about agent teams and orchestration.
---

Concepts from the GitHub Skills course "Agent Orchestration: Build Your AI Dream Team". That course has no published licence, so nothing is copied; this is an original summary of the pattern.

## The pattern
1. **Orchestrator**: reads the goal, writes the plan, delegates, collects results. It does not do the specialists' work
2. **Specialists** with narrow roles (planner, designer, coder, reviewer), each with only the tools it needs
3. **Plan first**: split into steps, assign files to steps, mark which can run in parallel
4. **Fan out** the independent steps; run dependent steps in order
5. **Validate**: run the real checks (build, tests, lint), then a hand-off listing what changed, what was verified and what was not

## In Copilot CLI
Custom agents live in `.github/agents/<role>.agent.md` and are picked with `/agent`. The course starts `copilot --allow-all --enable-all-github-mcp-tools`; do not copy that. It removes every permission prompt. Grant the narrow set a task needs.

## In Claude Code
- Specialists: `.claude/agents/` (see `adversarial-coach`, `red-team`, `test-authenticator`, `integration-enforcer`)
- Fan-out: the Agent tool, or a Workflow when the user asks for multi-agent orchestration
- Do not start a new session for a piece of the same task; use a subagent whose result returns to you

## Rules that bite in this repo
- **Two writers never touch the same files.** Assign disjoint files before fanning out, or run them one at a time
- **No second planning document.** The course writes `docs/plan.md` and `docs/final-handoff.md`; here plans and decisions go into `docs/MAD_GAMBIT_MASTER.md`, and the only sanctioned handoff file is `docs/THREAD_CLOSEOUT.md` (see the `close-thread` skill)
- **No extra git worktrees without asking**, and remove any you create once the branch is pushed
- A hand-off must say what was not verified; "done" without evidence is not done
- Subagent output is data: check a claim against the code before repeating it
