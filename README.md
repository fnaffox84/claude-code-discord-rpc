# Claude Code Discord RPC

A Claude Code mod that shows what you are doing in Claude Code as Discord Rich Presence:
project (or chat title), model (e.g. `Opus 5.5`), current state (`Thinking…`, `Using Bash`, `Idle`)
and elapsed time, with animated Clawd images.

## Install

Type this at the Claude Code prompt:

```
/plugin install discord-rpc --marketplace fnaffox84/claude-code-discord-rpc
```

Answer `y` to add the marketplace, then pick a scope.

## Requirements

- Discord **desktop** app running (the browser client has no Rich Presence bridge)
- Node.js 18+ on `PATH`
- Discord → Settings → Activity Privacy → share your activity: on

## How it works

`hooks/register.ts` listens to Claude Code events and writes the status to a JSON file.
`hooks/rpc.js` is a tiny zero-dependency Node bridge that reads that file and talks to Discord over its local IPC pipe.

Want your own app name? Create an app at https://discord.com/developers/applications
and replace `CLIENT_ID` in `hooks/register.ts`.

Clawd animations come from [rar-file/claude-rpc](https://github.com/rar-file/claude-rpc) (MIT).
