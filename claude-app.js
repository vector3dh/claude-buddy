// Opens the Claude desktop app (or claude.ai in the browser when the app isn't installed).
// Tried in order: the app's usual install folders, the Start-menu entry Windows knows it by
// (covers the Microsoft Store / MSIX install), the claude:// link the app registers, then the website.
const { app, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const WEB = 'https://claude.ai/new';

function exeCandidates() {
  if (process.platform !== 'win32') return [];
  const local = process.env.LOCALAPPDATA || '', pf = process.env.ProgramFiles || 'C:\\Program Files';
  return [
    path.join(local, 'AnthropicClaude', 'claude.exe'),   // standard per-user install
    path.join(local, 'Programs', 'Claude', 'Claude.exe'),
    path.join(pf, 'Claude', 'Claude.exe'),
  ].filter(p => p && fs.existsSync(p));
}

// Start-menu app id ("AppUserModelID") of the app named exactly "Claude", looked up once.
let startAppId = null;
function findStartApp() {
  if (startAppId) return startAppId;
  startAppId = new Promise(ok => {
    if (process.platform !== 'win32') return ok('');
    const ps = "Get-StartApps | Where-Object { $_.Name -eq 'Claude' } | Select-Object -First 1 -ExpandProperty AppID";
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 8000 },
      (_e, out) => ok(String(out || '').trim().split(/\r?\n/)[0] || ''));
  });
  return startAppId;
}

// Starts a program detached; resolves true once it started, false if it couldn't.
function launch(cmd, args = [], opts = {}) {
  return new Promise(ok => {
    try {
      const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false, ...opts });
      p.once('error', () => ok(false));
      p.once('spawn', () => { p.unref(); ok(true); });
    } catch { ok(false); }
  });
}

async function open() {
  if (process.platform === 'darwin' && await new Promise(ok => execFile('open', ['-a', 'Claude'], e => ok(!e)))) return 'app';
  for (const exe of exeCandidates()) if (await launch(exe, [], { cwd: path.dirname(exe) })) return 'app';
  const id = await Promise.race([findStartApp(), new Promise(ok => setTimeout(() => ok(''), 3000))]);
  if (id && /^[\w.!\-{}\\ ]+$/.test(id) && await launch('explorer.exe', ['shell:AppsFolder\\' + id])) return 'app';
  try {
    if (app.getApplicationNameForProtocol('claude://')) { await shell.openExternal('claude://'); return 'app'; }
  } catch {}
  try { await shell.openExternal(WEB); return 'web'; } catch { return ''; }
}

module.exports = { open, warmUp: () => { if (!exeCandidates().length) findStartApp(); } };
