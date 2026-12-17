#!/usr/bin/env node
// Shared Discord Rich Presence bridge for Claude Code, Codex and Antigravity/VS Code.
// Each tool writes <STATUS_DIR>/<tool>.json; the bridge shows the most recently updated one.
// One bridge per machine: a second copy sees the lock port taken and exits.
const net = require('net')
const fs = require('fs')
const os = require('os')
const path = require('path')

const CLIENT_ID = process.env.DISCORD_CLIENT_ID || '1583022427644887154'
const STATUS_DIR = process.env.AI_RPC_DIR || path.join(os.homedir(), '.ai-discord-rpc')
const LOCK_PORT = 47613
const STALE_MS = 12 * 60 * 60 * 1000 // a tool silent this long is dropped (idle sessions stay on the card)
try { fs.mkdirSync(STATUS_DIR, { recursive: true }) } catch {}

function writeStatus(tool, status) {
  fs.mkdirSync(STATUS_DIR, { recursive: true })
  fs.writeFileSync(path.join(STATUS_DIR, `${tool}.json`), JSON.stringify({ ...status, tool, at: Date.now() }))
}

const ALIVE_MS = 3 * 60 * 1000 // Claude sessions heartbeat every minute

// Newest event wins (`active`, else `at`); `sessions` counts open sessions of that tool.
function pickStatus(dir = STATUS_DIR, now = Date.now()) {
  const all = []
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!f.endsWith('.json')) continue
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      if (s.at && now - s.at < STALE_MS) all.push(s)
    } catch {}
  }
  const live = all.filter(s => s.tool !== 'claude' || now - s.at < ALIVE_MS)
  const best = live.sort((a, b) => (b.active || b.at) - (a.active || a.at))[0]
  if (!best) return null
  return { ...best, sessions: live.filter(s => s.tool === best.tool).length }
}

const NAMES = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity', vscode: 'VS Code', cursor: 'Cursor' }

const ASSETS = 'https://raw.githubusercontent.com/fnaffox84/claude-code-discord-rpc/main/assets'
const MASCOTS = { codex: ['idle', 'working', 'thinking'], antigravity: ['idle', 'working', 'thinking'] }
// Default mascot for tools that send no image of their own.
function mascot(s) {
  const kinds = MASCOTS[s.tool]
  if (!kinds) return undefined
  const st = String(s.state || '')
  const k = /^(Idle|Bezczynny)/.test(st) ? 'idle' : /^(Thinking|Myśli)/.test(st) && kinds.includes('thinking') ? 'thinking' : 'working'
  return `${ASSETS}/${s.tool}-${k}.gif`
}

const REPO_URL = 'https://github.com/fnaffox84/claude-code-discord-rpc'

function activity(s) {
  s = { ...s, image: s.image || mascot(s) }
  return {
    name: NAMES[s.tool] || s.tool, type: 0,
    details: s.details, state: s.sessions > 1 ? `${s.state} · ${s.sessions} sessions` : s.state,
    timestamps: { start: Math.floor((s.since || s.at) / 1000) },
    buttons: s.github === false ? undefined : [{ label: 'Get it on GitHub', url: REPO_URL }],
    assets: s.image ? { large_image: s.image, large_text: s.model ? `${NAMES[s.tool] || s.tool} · ${s.model}` : NAMES[s.tool] } : undefined,
  }
}

function run() {
  let sock = null, ready = false, shown = ''
  const frame = (op, obj) => {
    const body = Buffer.from(JSON.stringify(obj))
    const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(body.length, 4)
    return Buffer.concat([h, body])
  }
  const push = () => {
    if (!ready) return
    const s = pickStatus()
    const act = s ? activity(s) : null
    const key = JSON.stringify(act && { ...act, timestamps: undefined, t: s.since || s.tool })
    if (key === shown) return
    shown = key
    sock.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: String(Date.now()), args: { pid: process.pid, activity: act } }))
  }
  const connect = (i = 0) => {
    const p = process.platform === 'win32' ? `\\\\?\\pipe\\discord-ipc-${i}` : `${process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp'}/discord-ipc-${i}`
    const s = net.createConnection(p)
    s.on('connect', () => { sock = s; s.write(frame(0, { v: 1, client_id: CLIENT_ID })) })
    s.on('data', d => {
      // op 2 = Discord closed the connection (e.g. account switch): reconnect.
      if (d.length >= 4 && d.readInt32LE(0) === 2) return s.destroy()
      if (!ready) { ready = true; shown = ''; push() }
    })
    s.on('error', () => { if (i < 9) connect(i + 1); else setTimeout(() => connect(0), 5000) })
    s.on('close', () => { if (sock === s) { sock = null; ready = false; setTimeout(() => connect(0), 3000) } })
  }
  connect()
  // shortcut: polls every 2 s instead of fs.watch (unreliable across platforms); fine, Discord rate-limits presence anyway.
  setInterval(push, 2000)
  // Re-send every minute: Discord can drop presence silently (account switch, client reload).
  setInterval(() => { shown = ''; push() }, 60000)
}

// Singleton: hold a local port for the bridge's life.
// onBusy runs when another bridge already holds the lock (CLI: exit; in-process: do nothing).
function main(onBusy = () => process.exit(0)) {
  const lock = net.createServer().on('error', onBusy)
  lock.listen(LOCK_PORT, '127.0.0.1', run)
  return lock
}

// "node rpc.js set <tool> <json>" lets shell-based adapters write a status.
if (require.main === module) {
  if (process.argv[2] === '--detach') {
    // Start a bridge that outlives the caller (a Claude Code session, a Codex hook), then return.
    require('child_process').spawn(process.execPath, [__filename], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  } else if (process.argv[2] === 'set') writeStatus(process.argv[3], JSON.parse(process.argv[4] || '{}'))
  else main()
}

module.exports = { mascot, writeStatus, pickStatus, main, STATUS_DIR }
