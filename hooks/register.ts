import type { Register } from 'claude-code'

// Clawd animations from rar-file/claude-rpc (MIT).
const IMG = {
  working: 'https://cdn.qualit.ly/clawd-working-building.gif',
  thinking: 'https://cdn.qualit.ly/clawd-working-typing.gif',
  idle: 'https://cdn.qualit.ly/clawd-sleeping.gif',
}

let file: string | undefined
const since = Date.now()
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
  await $.fs.write(file, JSON.stringify({ tool: 'claude', details, state, image, model, since, at: Date.now() })).catch(() => {})
}

// Singleton: a second bridge exits at once, so starting one on every prompt just revives it if the editor's closed.
function startBridge($: any) {
  void (async () => {
    const child = $.process.spawn({ argv: ['node', `${$.plugin.root}/bridge/rpc.js`] })
    for await (const { text } of child) $.ui.log(`discord-rpc: ${text}`, { to: 'debug' })
  })().catch(() => {})
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    // Shared with the Codex and VS Code adapters: ~/.ai-discord-rpc/claude.json
    const { stdout } = await $.process.run(['node', '-p', "require('os').homedir()"])
    const home = stdout.trim().replace(/\\/g, '/')
    if (!home) return r
    file = `${home}/.ai-discord-rpc/claude.json`
    const cwd = String(e.cwd ?? '')
    scratch = /scratch-workspaces/i.test(cwd)
    project = scratch ? 'Claude Code' : cwd.split(/[\\/]/).pop() || 'project'
    startBridge($)
    await set($, 'Idle', IMG.idle)
    return r
  })

  on('prompt.submit', async ($, e, next) => {
    startBridge($)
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
