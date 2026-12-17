# AI Discord RPC

Discord Rich Presence for **Claude Code**, **Codex** and **Antigravity** (also VS Code and Cursor).
One shared bridge talks to Discord; each tool has a small adapter that reports what you are doing:
project (or chat title), model (`Opus 5.5`, `GPT-6.3 Astra`), state (`Thinking…`, `Using Bash`, `Editing app.ts`, `Idle`) and elapsed time.
When several tools run, the card shows the one used most recently.

Requirements: Discord **desktop** app, Node.js 18+ on `PATH`, and Discord → Settings → Activity Privacy → share your activity.

## Claude Code

Type at the Claude Code prompt:

```
/plugin install discord-rpc --marketplace fnaffox84/claude-code-discord-rpc
```

Answer `y` to add the marketplace, then pick a scope.

### Settings (Claude Code)

`/rpc name <text>` sets the name shown for the current folder (`/rpc name` alone clears it).

`/rpc lang en`, `/rpc github off` (works in the desktop app too), `/config` → **discord-rpc** in a terminal, or in `~/.claude/settings.json`:

```json
"pluginConfigs": { "discord-rpc": { "options": { "language": "en", "githubButton": true } } }
```

- `language`: `original` (chat title as is), `en`, `pl`
- `githubButton`: show a "Get it on GitHub" button on the card (default on). Discord hides buttons on your own card; others see them.

## Codex

```sh
git clone https://github.com/fnaffox84/claude-code-discord-rpc
node claude-code-discord-rpc/codex/install.js
```

This adds hooks to `~/.codex/hooks.json` (existing hooks are kept, a `.bak` is written). Open Codex and trust the new hooks in `/hooks`.
Remove with `node codex/install.js --uninstall`.

## Antigravity / VS Code / Cursor

Download `ai-discord-rpc-*.vsix` from [Releases](https://github.com/fnaffox84/claude-code-discord-rpc/releases/latest),
then in the editor: Extensions → `…` → **Install from VSIX…**

Build it yourself: `cd vscode && npm run package`.

## How it works

- `bridge/rpc.js`: zero-dependency Node bridge. Reads `~/.ai-discord-rpc/<tool>.json`, shows the newest one over Discord's local IPC pipe. Only one runs per machine (it holds `127.0.0.1:47613`).
- `hooks/register.ts`: the Claude Code mod.
- `codex/hook.js`: the Codex hook.
- `vscode/extension.js`: the editor extension (runs the bridge in-process).

Tests: `node bridge/rpc.test.js`.

Claude Code setting: **Discord card language** (`original`, `en`, `pl`) in the plugin's config menu translates the chat title and labels.

Want your own Discord app name? Create an app at https://discord.com/developers/applications and set `DISCORD_CLIENT_ID`, or change the default in `bridge/rpc.js`.

Codex and Antigravity mascots in `assets/` are original art made for this project (MIT).
Codex card uses the pixel robot sprites in `assets/` (idle, thinking, working, plus done, error, wave, jump, walk). Clawd animations come from [rar-file/claude-rpc](https://github.com/rar-file/claude-rpc) (MIT).
