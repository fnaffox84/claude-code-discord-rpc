import type { Register } from 'claude-code'

// Clawd animations from rar-file/claude-rpc (MIT).
const IMG = {
  working: 'https://cdn.qualit.ly/clawd-working-building.gif',
  thinking: 'https://cdn.qualit.ly/clawd-working-typing.gif',
  idle: 'https://cdn.qualit.ly/clawd-sleeping.gif',
}

let file: string | undefined
let last: Record<string, unknown> | undefined
let beating = false
const since = Date.now()
let project = 'project'
let cwd = ''
let names = ''  // ~/.ai-discord-rpc/names.json: folder -> name set with /rpc name
let scratch = false
let lang = 'original'
let github = true
const titleCache = new Map<string, string>()

const LABELS: Record<string, Record<string, string>> = {
  pl: { Idle: 'Bezczynny', 'Thinking…': 'Myśli…', Using: 'Używa' },
}
function label(key: string): string {
  return LABELS[lang]?.[key] ?? key
}

const LANG_NAMES: Record<string, string> = { en: 'English', pl: 'Polish' }
async function translate($: any, text: string): Promise<string> {
  const to = LANG_NAMES[lang]
  if (!to) return text
  const hit = titleCache.get(text)
  if (hit) return hit
  const r = await $.model.complete({
    model: 'haiku',
    prompt: `Translate this chat title to ${to}. Reply with the translated title only, no quotes. If it is already ${to}, repeat it.\n\n${text}`,
  })
  const out = r.isAnswered ? r.text.trim().slice(0, 100) || text : text
  titleCache.set(text, out)
  return out
}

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
  // node, not $.fs.read: transcripts grow past what $.fs.read returns.
  const js = `const m=[...require('fs').readFileSync(process.argv[1],'utf8').matchAll(/"customTitle":("(?:[^"\\\\]|\\\\.)*")/g)].pop();process.stdout.write(m?JSON.parse(m[1]):'')`
  const r = await $.process.run(['node', '-e', js, transcriptPath])
  return String(r?.stdout ?? '').trim() || undefined
}

async function set($: any, state: string, image: string) {
  if (!file) return
  const model = prettyModel(await $.session.model().catch(() => ''))
  last = { tool: 'claude', github, details: await details($, model), state, image, model, since, active: Date.now() }
  await write($)
}

// Session name (chat title) when there is one, else the project folder.
async function details($: any, model: string) {
  const own = (await readNames($))[cwd]
  if (own) return model ? `${own} · ${model}` : own
  const t = await chatTitle($).catch(() => undefined)
  const name = t ? await translate($, t).catch(() => t) : project
  return model ? `${name} · ${model}` : name
}

async function write($: any) {
  if (!file || !last) return
  await $.fs.write(file, JSON.stringify({ ...last, at: Date.now() })).catch(() => {})
}

// Heartbeat: keeps `at` fresh so the bridge counts this session as open; `active` stays at the last event.
function heartbeat($: any) {
  if (beating) return
  beating = true
  const tick = async () => {
    startBridge($)
    // Picks up a /rename made while the session sat idle.
    if (last) last = { ...last, details: await details($, String(last.model ?? "")) }
    await write($)
  }
  void (async () => { for (;;) { await $.clock.sleep(60000); await tick().catch(() => {}) } })()
}

async function readNames($: any): Promise<Record<string, string>> {
  if (!names) return {}
  try { return JSON.parse(String(await $.fs.read(names))) } catch { return {} }
}

// Bridge runs detached: it outlives sessions and reloads; a second copy exits at once.
function startBridge($: any) {
  void $.process.run(['node', `${$.plugin.root}/bridge/rpc.js`, '--detach']).catch(() => {})
}

export const register: Register = (on, options) => {
  lang = String((options as any)?.language ?? 'original')
  github = (options as any)?.githubButton !== false
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await $.command.register({ name: 'rpc', description: 'Discord RPC settings: /rpc lang en, /rpc github off, /rpc name <text>' }).catch(() => {})
    // Shared with the Codex and VS Code adapters: ~/.ai-discord-rpc/claude.json
    const { stdout } = await $.process.run(['node', '-p', "require('os').homedir()"])
    const home = stdout.trim().replace(/\\/g, '/')
    if (!home) return r
    file = `${home}/.ai-discord-rpc/claude-${await $.session.id()}.json`
    names = `${home}/.ai-discord-rpc/names.json`
    cwd = String(e.cwd ?? '')
    scratch = /scratch-workspaces/i.test(cwd)
    project = scratch ? 'Claude Code' : cwd.split(/[\\/]/).pop() || 'project'
    heartbeat($)
    startBridge($)
    await set($, label('Idle'), IMG.idle)
    return r
  })

  on('command.run', { command: 'rpc' }, async ($, e) => {
    const [what, val] = String(e.args ?? '').trim().split(/\s+/)
    const help = 'Usage: /rpc lang original|en|pl  ·  /rpc github on|off  ·  /rpc name <text> (empty clears)'
    if (what === 'name') {
      const n = String(e.args ?? '').trim().slice(4).trim()
      const all = await readNames($)
      if (n) all[cwd] = n; else delete all[cwd]
      await $.fs.write(names, JSON.stringify(all, null, 2))
      if (last) { last = { ...last, details: await details($, String(last.model ?? '')) }; await write($) }
      return { text: n ? `Discord name for this folder: ${n}` : 'Custom name cleared.' }
    }
    let key: string, value: string | boolean
    if (what === 'lang' && ['original', 'en', 'pl'].includes(val ?? '')) { key = 'language'; value = val! }
    else if (what === 'github' && (val === 'on' || val === 'off')) { key = 'githubButton'; value = val === 'on' }
    else return { text: `${help}\nNow: lang ${lang}, github ${github ? 'on' : 'off'}` }
    const r: any = await $.config.set({ key: `${$.plugin.name}.${key}`, value } as any)
    return { text: r?.deny ? `Could not save: ${r.deny}` : `Saved ${key} = ${value}. The card updates on your next message.` }
  })

  on('session.end', async ($, e, next) => {
    if (file) await $.fs.write(file, JSON.stringify({ tool: 'claude', at: 0 })).catch(() => {})
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    startBridge($)
    await set($, label('Thinking…'), IMG.thinking)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    await set($, `${label('Using')} ${String(e.tool)}`, IMG.working)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    await set($, label('Idle'), IMG.idle)
    return next(e)
  })
}
