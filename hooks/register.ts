import type { Register } from 'claude-code'

// Discord application ID (discord.com/developers/applications).
const CLIENT_ID = '1583022427644887154'

// Clawd animations from rar-file/claude-rpc (MIT).
const IMG = {
  working: 'https://cdn.qualit.ly/clawd-working-building.gif',
  thinking: 'https://cdn.qualit.ly/clawd-working-typing.gif',
  idle: 'https://cdn.qualit.ly/clawd-sleeping.gif',
}

let file: string | undefined
let project = 'project'
let scratch = false

// "claude-opus-5-5[1m]" -> "Opus 5.5"
export function prettyModel(id: string): string {
  const parts = id.replace(/\[.*\]$/, '').replace(/^claude-/, '').split('-')
  const head = parts[0] ?? ''
  if (!head) return id
  const name = head.charAt(0).toUpperCase() + head.slice(1)
  const ver = parts.slice(1).filter(x => /^\d{1,2}$/.test(x)).join('.')
  return ver ? `${name} ${ver}` : name
}

// shortcut: reads the whole transcript for the latest chat title; fine for normal sessions, cache it if transcripts get huge.
async function chatTitle($: any): Promise<string | undefined> {
  const { transcriptPath } = await $.session.info()
  const text = String(await $.fs.read(transcriptPath))
  const m = [...text.matchAll(/"customTitle":"((?:[^"\\]|\\.)*)"/g)].pop()
  return m ? JSON.parse(`"${m[1]}"`) : undefined
}

async function set($: any, state: string, image: string) {
  if (!file) return
  const model = prettyModel(await $.session.model().catch(() => ''))
  if (scratch) project = (await chatTitle($).catch(() => undefined)) ?? project
  const details = model ? `${project} · ${model}` : project
  await $.fs.write(file, JSON.stringify({ details, state, image, model })).catch(() => {})
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    const env = await $.process.hookEnv()
    file = `${env.CLAUDE_PLUGIN_DATA}/status.json`
    const cwd = String(e.cwd ?? '')
    scratch = /scratch-workspaces/i.test(cwd)
    project = scratch ? 'Claude Code' : cwd.split(/[\\/]/).pop() || 'project'
    await set($, 'Idle', IMG.idle)
    void (async () => {
      const child = $.process.spawn({
        argv: ['node', `${$.plugin.root}/hooks/rpc.js`, file!],
        env: { DISCORD_CLIENT_ID: CLIENT_ID },
      })
      for await (const { text } of child) $.ui.log(`discord-rpc: ${text}`, { to: 'debug' })
    })().catch(() => {})
    return r
  })

  on('prompt.submit', async ($, e, next) => {
    await set($, 'Thinking…', IMG.thinking)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    await set($, `Using ${String(e.tool)}`, IMG.working)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    await set($, 'Idle', IMG.idle)
    return next(e)
  })
}
