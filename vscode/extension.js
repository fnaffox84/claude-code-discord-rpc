// Writes ~/.ai-discord-rpc/<editor>.json and runs the shared bridge in-process (unless one is already running).
const vscode = require('vscode')
const path = require('path')
const { writeStatus, main } = require('./rpc.js')

function editorId() {
  const n = vscode.env.appName.toLowerCase()
  return n.includes('antigravity') ? 'antigravity' : n.includes('cursor') ? 'cursor' : 'vscode'
}

function activate(ctx) {
  const tool = editorId()
  const since = Date.now()
  const update = () => {
    const ws = vscode.workspace.name || 'No folder'
    const doc = vscode.window.activeTextEditor?.document
    const state = doc && doc.uri.scheme === 'file' ? `Editing ${path.basename(doc.fileName)}` : 'Idle'
    writeStatus(tool, { details: ws, state, since })
  }
  update()
  ctx.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(update),
    vscode.window.onDidChangeWindowState(s => s.focused && update()),
  )
  const lock = main(() => {})
  ctx.subscriptions.push({ dispose: () => lock.close() })
}

module.exports = { activate, deactivate() {} }
