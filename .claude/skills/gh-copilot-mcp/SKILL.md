---
name: gh-copilot-mcp
description: Connect the GitHub MCP server (and others) to GitHub Copilot agent mode or to Claude Code, and review AI-made issues and PRs safely. Use when asked to set up MCP for Copilot, add the GitHub MCP server, or let an agent create issues and PRs.
---

Based on the GitHub Skills course "Integrate MCP with GitHub Copilot" (MIT), rewritten for this repo.

## MCP in one paragraph
The Model Context Protocol gives an AI agent one standard way to call tools in other systems (GitHub, Slack, Figma, a database). The agent lists the server's tools, picks one, asks permission, and calls it.

## Copilot in VS Code
Create `.vscode/mcp.json`:
```json
{
  "servers": {
    "github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" }
  }
}
```
Start the server from the file's Start button, sign in to GitHub when asked, and use Copilot Chat in **Agent** mode. The tools then appear in the tool picker.

## Claude Code
The same remote server can be added as an HTTP MCP server (`claude mcp add --transport http github https://api.githubcopilot.com/mcp/`) and authorised through `/mcp`. Rules for this repo:
- The root `.mcp.json` has uncommitted changes that are the founder's: do not edit or overwrite it
- Never put a token in any MCP config file or in chat; use the OAuth sign-in or an environment variable the user sets
- Prefer read-only tools; scope the server to the toolsets actually needed

## Using it safely
1. Every tool call that writes (create issue, open PR, comment) is an outward action: read the permission prompt, check the repo, title and body, then approve
2. Search and read first, write second
3. Review an AI-authored PR like any other: read the diff, run CI, check it does what the issue asked. Merging is the user's call, never automatic
4. Clear the chat between unrelated tasks; stale context causes wrong edits

## Rules
- Do not enable a new MCP server without the user's yes; each one is a new thing that can read or change data
- Unpinned `npx -y pkg@latest` servers are a supply-chain risk: pin versions
