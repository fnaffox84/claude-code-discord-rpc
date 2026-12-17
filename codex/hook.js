#!/usr/bin/env node
// Codex hook: reads the hook event JSON on stdin, writes ~/.ai-discord-rpc/codex.json, starts the bridge.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process')
const { writeStatus, STATUS_DIR } = require('../bridge/rpc.js')

function configModel() {
  try {
    const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
    return /^model\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(home, 'config.toml'), 'utf8'))?.[1]
  } catch {}
}

// "gpt-6.3-astra" -> "GPT-6.3 Astra"
function prettyModel(id = '') {
  return id.replace(/^gpt/i, 'GPT').split('-').map((p, i) => i > 1 || (i === 1 && !/^\d/.test(p)) ? ' ' + p[0].toUpperCase() + p.slice(1) : (i ? '-' : '') + p).join('')
}

let input = ''
if (require.main === module) process.stdin.on('data', d => (input += d)).on('end', () => {
  let e = {}
  try { e = JSON.parse(input) } catch {}
  const ev = e.hook_event_name || process.argv[2] || ''
  const project = path.basename(e.cwd || process.cwd())
  const model = prettyModel(e.model || configModel())
  let prev = {}
  try { prev = JSON.parse(fs.readFileSync(path.join(STATUS_DIR, 'codex.json'), 'utf8')) } catch {}
  const since = ev === 'SessionStart' || !prev.since ? Date.now() : prev.since
  const state = { UserPromptSubmit: 'Thinking…', PreToolUse: `Using ${e.tool_name || 'a tool'}`, PreModelRequest: 'Thinking…' }[ev] || 'Idle'
  const image = `https://raw.githubusercontent.com/fnaffox84/claude-code-discord-rpc/main/assets/codex-${state === 'Idle' ? 'idle' : 'working'}.png`
  writeStatus('codex', { details: model ? `${project} · ${model}` : project, state, model, since, image })
  if (ev === 'SessionStart') {
    spawn(process.execPath, [path.join(__dirname, '../bridge/rpc.js')], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  }
})

module.exports = { prettyModel }
