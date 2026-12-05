---
name: verify-cli-commands
description: Verify a terminal command against the installed CLI, the tool's shipped docs, or a current docs source before giving it to the user. Use whenever you are about to hand over a shell, PowerShell, git, gh, npm, vercel, forge, orca or other CLI command — "what do I run", "give me the command", "how do I install/start/deploy X" — and before telling an agent to run one. The founder's standing rule (2026-12-04): never give a command from memory.
---

# Verify CLI commands before you give them

The rule is in `.claude/rules/common-cli-verification.md`. This is the procedure.

## 1 · Is the tool here?

```bash
command -v <tool> && <tool> --version
<tool> --help
<tool> <subcommand> --help
```

If the tool is installed in the agent container, run the `--help` and quote what it printed. The
user's machine is Windows PowerShell, so also work out whether the same flags exist there.

## 2 · Not installed here? Read its own docs

Clone or open the tool's repo at the version in use and read the docs it ships (README, `docs/`,
`skill-guides/`, `--help` text in source). Search the clone for the exact subcommand:
`grep -rn "worker-start" <clone>/docs <clone>/skill-guides`. Record the file path you used.

## 3 · Still unsure? Use a current docs source

| Tool | Where to check |
|---|---|
| Vercel | `vercel --help`; MCP `search_vercel_documentation` |
| Neon | MCP `search_docs` / `get_doc` |
| Supabase | MCP `search_docs`; `supabase --help` |
| Microsoft / Azure / PowerShell | MCP `microsoft_docs_search`, `microsoft_docs_fetch` |
| Sentry | MCP `search_docs` |
| Foundry | `forge --help`, `cast --help` |
| GitHub | In the agent container use `gh api` REST only (GraphQL porcelain such as `gh pr` is refused); check `gh api --help` |
| Anything else | `firecrawl_search` for the tool's official docs, newest page first |

## 4 · Fit it to the user

- **Shell:** Windows PowerShell. A bare `<` is reserved, `&&` needs PowerShell 7, there are no
  heredocs, env vars are `$env:NAME`, paths use `\`.
- **Who runs it:** a human at a prompt, or an agent inside a session. Do not give a human a flag
  that only an agent session can satisfy.
- **Where:** name the directory. A command that needs a repo fails from `AppData\Local\Temp`.
- **Placeholders:** none inside a runnable line. Real values, or a separate "replace these" list.

## 5 · Report it

Under the command, one line: what you checked (`--help` v…, file path, or URL and date) and what
you could not. If nothing could be checked, write **untested** and give the `--help` check first.

## Incident that earned this (2026-12-04)

Handed to the user from memory: `orca orchestration worker-start … --name <slug> --agent codex`.
It failed twice in PowerShell (`<slug>` is a reserved operator), and it was the form a
coordinator agent runs inside Orca, not a human. The correct human form, found in
`skill-guides/orca-cli.md`, was `orca worktree create --name <name> --no-parent --agent codex
--prompt "<brief>" --json` run from the repo, after `orca agent installed --json`.
