// Discord IPC bridge: reads JSON lines {details,state} on stdin, sets Rich Presence.
const net = require('net')
const CLIENT_ID = process.env.DISCORD_CLIENT_ID
if (!CLIENT_ID) { console.error('DISCORD_CLIENT_ID not set'); process.exit(1) }
const start = Math.floor(Date.now() / 1000)
let sock = null, ready = false, last = null

function frame(op, obj) {
  const body = Buffer.from(JSON.stringify(obj))
  const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(body.length, 4)
  return Buffer.concat([h, body])
}
function send(a) {
  if (!ready) return
  sock.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: String(Date.now()),
    args: { pid: process.pid, activity: { name: 'Claude Code', type: 0, details: a.details, state: a.state,
      timestamps: { start },
      assets: { large_image: a.image, large_text: a.model ? `Claude Code · ${a.model}` : 'Claude Code' } } } }))
}
function connect(i = 0) {
  const path = process.platform === 'win32' ? `\\\\?\\pipe\\discord-ipc-${i}` : `${process.env.XDG_RUNTIME_DIR || '/tmp'}/discord-ipc-${i}`
  const s = net.createConnection(path)
  s.on('connect', () => { sock = s; s.write(frame(0, { v: 1, client_id: CLIENT_ID })) })
  s.on('data', () => { if (!ready) { ready = true; if (last) send(last) } })
  s.on('error', () => { if (i < 9) connect(i + 1); else setTimeout(() => connect(0), 15000) })
  s.on('close', () => { if (sock === s) { sock = null; ready = false; setTimeout(() => connect(0), 15000) } })
}
connect()
// shortcut: polls status file every 2 s, fine for presence (Discord rate-limits anyway)
const fs = require('fs')
const FILE = process.argv[2]
let seen = ''
setInterval(() => {
  try {
    const t = fs.readFileSync(FILE, 'utf8')
    if (t !== seen) { seen = t; last = JSON.parse(t); send(last) }
  } catch {}
}, 2000)
