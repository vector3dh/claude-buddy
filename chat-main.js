// Chat with the critter: a small window that sends your message to Claude Code (`claude -p`),
// streams the answer back, and lets you talk to it with Windows' offline speech recognition.
const { app, BrowserWindow, ipcMain, screen, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SYSTEM_PROMPT = [
  "You are Critter, a small orange pixel-art creature who lives on the user's Windows desktop and keeps them company while they work with Claude Code.",
  'Reply like a friendly, upbeat little buddy: short and to the point (usually 1-4 sentences), plain text, no headings or tables, at most a short list when really needed.',
  'Use the web search tool (when you have it) for questions that need current information, and name the source briefly. If search fails, say so in one short sentence and answer from what you know.',
  'Always reply in the language the user writes or speaks in.',
].join(' ');

let chatWin = null, proc = null, voiceProc = null, sessionId = null, ctx = null, recognizers = null;

function findClaude() {
  const cands = [
    path.join(process.env.APPDATA || '', 'npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe'),
    path.join(os.homedir(), '.local/bin/claude.exe'),
    path.join(os.homedir(), '.claude/local/claude.exe'),
  ];
  return cands.find(p => fs.existsSync(p)) || null;
}

// Web search: Claude Code's own WebSearch isn't available on this account, so the chat borrows the
// DuckDuckGo MCP server from the user's Claude config (and nothing else: no files, no shell).
const SEARCH_TOOL = 'mcp__duckduckgo__duckduckgo_web_search';
function searchMcpConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'));
    const ddg = cfg.mcpServers && cfg.mcpServers.duckduckgo;
    if (!ddg) return null;
    const file = path.join(app.getPath('userData'), 'chat-mcp.json');
    fs.writeFileSync(file, JSON.stringify({ mcpServers: { duckduckgo: ddg } }));
    return file;
  } catch { return null; }
}

function chatBounds() {
  const w = 360, h = 470, c = ctx.critterWin().getBounds();
  const d = screen.getDisplayNearestPoint({ x: c.x + c.width / 2, y: c.y + c.height / 2 }).workArea;
  let x = c.x + c.width / 2 - w / 2, y = c.y + Math.round(c.height * 0.35) - h;   // just above the critter
  x = Math.min(Math.max(x, d.x + 8), d.x + d.width - w - 8);
  y = Math.min(Math.max(y, d.y + 8), d.y + d.height - h - 8);
  return { x: Math.round(x), y: Math.round(y), width: w, height: h };
}

function createChat() {
  chatWin = new BrowserWindow({
    ...chatBounds(), frame: false, resizable: true, minWidth: 300, minHeight: 320, show: false,
    alwaysOnTop: true, skipTaskbar: true, backgroundColor: '#161616', title: 'Critter chat',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  chatWin.setAlwaysOnTop(true, 'floating');
  chatWin.loadFile('chat.html');
  chatWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  chatWin.webContents.on('will-navigate', e => e.preventDefault());
  chatWin.on('close', e => { if (!app.isQuitting) { e.preventDefault(); chatWin.hide(); } });
  chatWin.webContents.on('did-finish-load', () => chatWin.webContents.send('chat-init', {
    search: !!searchMcpConfig(), speak: !!ctx.prefs.speak, model: ctx.prefs.chatModel || 'haiku', hasClaude: !!findClaude(), voice: ctx.prefs.voiceCulture || '',
  }));
}

function toggleChat(show) {
  if (!chatWin || chatWin.isDestroyed()) createChat();
  const visible = chatWin.isVisible();
  if (show === false || (show === undefined && visible)) { chatWin.hide(); return; }
  if (!visible) chatWin.setBounds(chatBounds());
  chatWin.show(); chatWin.focus();
}

const toCritter = st => { const w = ctx.critterWin(); if (w && !w.isDestroyed()) w.webContents.send('chat-state', st); };
const toChat = (ch, d) => { if (chatWin && !chatWin.isDestroyed()) chatWin.webContents.send(ch, d); };

function send(text) {
  if (proc || !text || !text.trim()) return;
  const exe = findClaude();
  if (!exe) { toChat('chat-done', { error: "I couldn't find Claude Code on this PC." }); return; }
  const dir = path.join(app.getPath('userData'), 'chat');   // empty folder: no project files are loaded
  fs.mkdirSync(dir, { recursive: true });
  const mcp = ctx.prefs.webSearch !== false ? searchMcpConfig() : null;
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--model', ctx.prefs.chatModel || 'haiku', '--tools', '', '--strict-mcp-config', '--append-system-prompt', SYSTEM_PROMPT];
  if (mcp) args.push('--mcp-config', mcp, '--allowedTools', SEARCH_TOOL);
  if (sessionId) args.push('--resume', sessionId);
  proc = spawn(exe, args, { cwd: dir, env: { ...process.env, CRITTER_CHAT: '1' }, windowsHide: true });
  toCritter({ phase: 'start', text });
  let buf = '', answered = false, full = '', err = '';
  const timer = setTimeout(() => { if (proc) { err = 'That took too long, so I stopped.'; proc.kill(); } }, 180000);
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', chunk => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.session_id) sessionId = m.session_id;
      if (m.type === 'stream_event' && m.event?.type === 'content_block_delta' && m.event.delta?.type === 'text_delta') {
        if (!answered) { answered = true; toCritter({ phase: 'answer' }); }
        full += m.event.delta.text; toChat('chat-delta', { text: m.event.delta.text });
      } else if (m.type === 'stream_event' && m.event?.type === 'content_block_start' && m.event.content_block?.type === 'text' && full) {
        full += '\n\n'; toChat('chat-delta', { text: '\n\n' });   // a new text block after a tool call
      } else if (m.type === 'assistant') {
        for (const c of m.message?.content || []) if (c.type === 'tool_use' || c.type === 'server_tool_use') {
          const q = c.input?.query || c.input?.url || '';
          toChat('chat-tool', { tool: c.name, query: q }); toCritter({ phase: 'tool', tool: c.name, query: q });
          answered = false;
        }
      } else if (m.type === 'result') {
        if (m.is_error) err = m.result || 'Something went wrong.';
        else if (!full && m.result) { full = m.result; toChat('chat-delta', { text: m.result }); }
      }
    }
  });
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', d => { if (!err && /error/i.test(d)) err = String(d).trim().slice(0, 300); });
  proc.on('close', code => {
    clearTimeout(timer); proc = null;
    if (!full && !err) err = code ? `Claude Code stopped (code ${code}).` : 'No answer came back.';
    toChat('chat-done', { error: full ? '' : err, text: full });
    toCritter({ phase: 'done', error: !full });
  });
  proc.stdin.end(text);
}

function listRecognizers() {
  return new Promise(ok => {
    if (recognizers) return ok(recognizers);
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'listen.ps1'), '-List'],
      { windowsHide: true, timeout: 20000 }, (e, out) => {
        try { recognizers = [].concat(JSON.parse(String(out).trim() || '[]')); } catch { recognizers = []; }
        ok(recognizers);
      });
  });
}

function listen() {
  if (voiceProc) return;
  voiceProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'listen.ps1'),
    '-Culture', ctx.prefs.voiceCulture || ''], { windowsHide: true });
  toCritter({ phase: 'listen' }); toChat('voice-status', { state: 'starting' });
  let out = '';
  voiceProc.stdout.setEncoding('utf8');
  voiceProc.stdout.on('data', d => {
    out += d;
    if (out.includes('"status":"listening"')) toChat('voice-status', { state: 'listening' });
  });
  voiceProc.on('close', () => {
    voiceProc = null;
    const last = out.trim().split(/\r?\n/).filter(l => !l.includes('"status"')).pop() || '';
    let r = {}; try { r = JSON.parse(last); } catch { r = { error: out ? 'Could not understand the recognizer output.' : '' }; }
    toChat('voice-result', r); toCritter({ phase: 'listen-end' });
  });
}

function setup(c) {
  ctx = c;
  ipcMain.on('chat-send', (_e, text) => send(text));
  ipcMain.on('chat-stop', () => { if (proc) proc.kill(); });
  ipcMain.on('chat-new', () => { if (proc) proc.kill(); sessionId = null; });
  ipcMain.on('chat-hide', () => toggleChat(false));
  ipcMain.on('chat-speak-pref', (_e, v) => { ctx.prefs.speak = !!v; ctx.savePrefs(); });
  // Read aloud with a classic Windows (SAPI) voice when the app's own voices lack the language (e.g. English here).
  let sapi = null;
  const stopSapi = () => { if (sapi) { sapi.kill(); sapi = null; } };
  ipcMain.on('speak-stop', stopSapi);
  ipcMain.on('speak-sapi', (_e, { text, lang }) => {
    stopSapi();
    const script = "[Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; " +
      "$v=$s.GetInstalledVoices()|?{$_.VoiceInfo.Culture.Name -like '" + (lang === 'fr' ? 'fr' : 'en') + "*'}|select -First 1; if($v){$s.SelectVoice($v.VoiceInfo.Name)}; $s.Rate=1; $s.Speak([Console]::In.ReadToEnd())";
    sapi = spawn('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true });
    sapi.on('close', () => { sapi = null; });
    sapi.stdin.end(text);
  });
  ipcMain.on('voice-listen', () => listen());
  ipcMain.on('voice-stop', () => { if (voiceProc) voiceProc.kill(); });
  app.on('before-quit', () => { app.isQuitting = true; if (proc) proc.kill(); if (voiceProc) voiceProc.kill(); });
  listRecognizers().then(list => {   // default voice language: an installed recognizer, preferring the Windows language
    if (!ctx.prefs.voiceCulture && list.length) {
      const ui = app.getLocale();
      ctx.prefs.voiceCulture = (list.find(r => r.culture.toLowerCase().startsWith(ui.slice(0, 2).toLowerCase())) || list[0]).culture;
      ctx.savePrefs();
    }
  });
}

module.exports = { getWin: () => chatWin, setup, toggleChat, listRecognizers, isBusy: () => !!proc, getRecognizers: () => recognizers || [] };
