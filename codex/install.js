#!/usr/bin/env node
// Adds the Discord RPC hook to $CODEX_HOME/hooks.json (default ~/.codex). Keeps every hook already there.
// "node install.js --uninstall" removes it again.
const fs = require('fs'), os = require('os'), path = require('path')
const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
const file = path.join(home, 'hooks.json')
const hook = path.join(__dirname, 'hook.js')
const command = `node "${hook}"`
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'Stop']

let cfg = { hooks: {} }
if (fs.existsSync(file)) {
  cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
  fs.copyFileSync(file, file + '.bak')
}
cfg.hooks ||= {}
const uninstall = process.argv.includes('--uninstall')
for (const ev of EVENTS) {
  const groups = (cfg.hooks[ev] || []).filter(g => !(g.hooks || []).some(h => String(h.command).includes('ai-discord-rpc') || String(h.command).includes(hook)))
  if (!uninstall) groups.push({ hooks: [{ type: 'command', command, timeout: 5 }] })
  if (groups.length) cfg.hooks[ev] = groups; else delete cfg.hooks[ev]
}
fs.mkdirSync(home, { recursive: true })
fs.writeFileSync(file, JSON.stringify(cfg, null, 2))
console.log(`${uninstall ? 'Removed from' : 'Installed into'} ${file}`)
if (!uninstall) console.log('Open Codex and trust the new hooks when it asks (or in /hooks).')
