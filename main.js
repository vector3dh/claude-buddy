// Critter Buddy - desktop pet that reacts to Claude Code hook events.
// Listens on http://127.0.0.1:47321/event (localhost only) and forwards events to the window.
const { app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage, globalShortcut } = require('electron');
const chat = require('./chat-main');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 47321;
const SIZES = { Small: 5, Medium: 7, Large: 9 };
const STAGE_UNITS = { w: 64, h: 34 };          // must match renderer

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const prefsFile = path.join(app.getPath('userData'), 'prefs.json');
let prefs = { size: 'Medium', bubble: true, x: null, y: null, chatModel: 'haiku', speak: false, voiceCulture: '' };
try { Object.assign(prefs, JSON.parse(fs.readFileSync(prefsFile, 'utf8'))); } catch {}
const savePrefs = () => { try { fs.writeFileSync(prefsFile, JSON.stringify(prefs)); } catch {} };

let win, tray, dragTimer = null;

function winSize() {
  const u = SIZES[prefs.size] || 7;
  return { width: STAGE_UNITS.w * u, height: STAGE_UNITS.h * u, u };
}

function defaultPos(w, h) {
  const wa = screen.getPrimaryDisplay().workArea;
  return { x: wa.x + wa.width - w - 40, y: wa.y + wa.height - h };
}

// Keep the critter reachable: the strip it walks in (units 9..55) and its body must stay inside the
// work area of a display. The window itself may hang off the edges where it is only empty space.
const WALK = { left: 9, right: 55 }, FEET = 31, HEAD = 21;   // in stage units, must match renderer
function clampPos(x, y, ref) {
  const { u } = winSize();
  const d = screen.getDisplayNearestPoint(ref || { x: Math.round(x + 32 * u), y: Math.round(y + FEET * u) }).workArea;
  x = Math.min(Math.max(x, d.x - WALK.left * u), d.x + d.width - WALK.right * u);
  y = Math.min(Math.max(y, d.y - HEAD * u), d.y + d.height - FEET * u);
  return { x: Math.round(x), y: Math.round(y) };
}
function reclamp() {
  if (!win || win.isDestroyed() || dragTimer) return;
  const b = win.getBounds(), p = clampPos(b.x, b.y);
  if (p.x !== b.x || p.y !== b.y) { win.setPosition(p.x, p.y); prefs.x = p.x; prefs.y = p.y; savePrefs(); }
}

function createWindow() {
  const { width, height, u } = winSize();
  const start = prefs.x == null ? defaultPos(width, height) : { x: prefs.x, y: prefs.y };
  const { x, y } = clampPos(start.x, start.y);

  win = new BrowserWindow({
    width, height, x, y,
    transparent: true, frame: false, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });   // click-through until the cursor is over the critter
  win.loadFile('index.html', { query: { u: String(u), bubble: prefs.bubble ? '1' : '0' } });
  win.once('ready-to-show', () => win.showInactive());

  // cursor position for eye tracking
  const track = setInterval(() => {
    if (!win || win.isDestroyed()) return clearInterval(track);
    const c = screen.getCursorScreenPoint(), b = win.getBounds();
    win.webContents.send('cursor', { x: c.x - b.x, y: c.y - b.y });
  }, 80);
}

function rebuild(keepPos = true) {
  if (win && !win.isDestroyed()) {
    if (keepPos) {   // keep the critter's feet and centre where they were when the size changes
      const b = win.getBounds(), n = winSize();
      prefs.x = Math.round(b.x + b.width / 2 - n.width / 2); prefs.y = b.y + b.height - n.height;
    }
    win.destroy();
  }
  savePrefs();
  createWindow();
}

// ---------- IPC from renderer ----------
ipcMain.on('set-ignore', (_e, ignore) => {
  if (!win || dragTimer) return;
  win.setIgnoreMouseEvents(ignore, { forward: true });
});
ipcMain.on('drag-start', (_e, off) => {
  if (!win) return;
  win.setIgnoreMouseEvents(false);
  clearInterval(dragTimer);
  let lastC = screen.getCursorScreenPoint();
  dragTimer = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    const moved = Math.hypot(c.x - lastC.x, c.y - lastC.y); lastC = c;
    if (moved > 0) win.webContents.send('drag-move', moved);
    const p = clampPos(c.x - off.x, c.y - off.y, c);   // clamp to the display under the cursor
    win.setPosition(p.x, p.y);
  }, 16);
});
ipcMain.on('drag-end', () => {
  clearInterval(dragTimer); dragTimer = null;
  if (win) { const b = win.getBounds(), p = clampPos(b.x, b.y); win.setPosition(p.x, p.y); prefs.x = p.x; prefs.y = p.y; savePrefs(); }
});
let animList = [], sceneList = [], needs = null;
ipcMain.on('menu', (_e, info) => { animList = info.anims || []; sceneList = info.scenes || []; needs = info.needs; buildMenu(true).popup({ window: win }); });
const bar = v => '#'.repeat(Math.round(v * 5)).padEnd(5, '.');
const SCENE_NAMES = { water: 'Water a plant', snack: 'Have a snack', coffee: 'Coffee break', butterfly: 'Chase a butterfly', ball: 'Play ball',
  blocks: 'Build a tower', paint: 'Paint a picture', bubbles: 'Blow bubbles', juggle: 'Juggle', stargaze: 'Look at the stars', yawn: 'Yawn',
  sweep: 'Sweep the floor', exercise: 'Exercise', fishing: 'Go fishing', readBook: 'Read a book' };

// ---------- start with Windows ----------
const loginOpts = () => ({ path: process.execPath, args: [app.getAppPath()] });
const startsWithWindows = () => app.getLoginItemSettings(loginOpts()).openAtLogin;
const setStartWithWindows = on => app.setLoginItemSettings({ openAtLogin: on, ...loginOpts() });

// ---------- show / hide ----------
function toggleVisible(show = !win.isVisible()) {
  if (show) { win.showInactive(); win.webContents.send('hello'); } else win.hide();
  refreshTray();
}

// One menu for both the right-click on the critter and the tray icon.
function buildMenu(withAnims) {
  return Menu.buildFromTemplate([
    { label: 'Critter Buddy', enabled: false },
    { type: 'separator' },
    ...(withAnims && needs ? [{ label: `Energy ${bar(needs.energy)}   Food ${bar(1 - needs.hunger)}   Fun ${bar(needs.fun)}`, enabled: false }] : []),
    { label: 'Chat with Critter', accelerator: 'Ctrl+Shift+Space', click: () => chat.toggleChat(true) },
    { label: win.isVisible() ? 'Hide' : 'Show', click: () => toggleVisible() },
    { type: 'separator' },
    ...(withAnims && sceneList.length ? [{ label: 'Do something', submenu: sceneList.map(n => ({ label: SCENE_NAMES[n] || n, click: () => win.webContents.send('scene', n) })) }] : []),
    ...(withAnims && animList.length ? [{ label: 'Play animation', submenu: animList.map(a => ({ label: a, click: () => win.webContents.send('play', a) })) }] : []),
    { label: 'Simulate Claude session', click: () => { toggleVisible(true); win.webContents.send('demo'); } },
    { type: 'separator' },
    { label: 'Size', submenu: Object.keys(SIZES).map(s => ({ label: s, type: 'radio', checked: prefs.size === s,
        click: () => { prefs.size = s; rebuild(); } })) },
    { label: 'Show speech bubble', type: 'checkbox', checked: prefs.bubble,
      click: i => { prefs.bubble = i.checked; savePrefs(); win.webContents.send('bubble', prefs.bubble); refreshTray(); } },
    { label: 'Chat', submenu: [
      { label: 'Fast answers (Haiku)', type: 'radio', checked: (prefs.chatModel || 'haiku') === 'haiku', click: () => { prefs.chatModel = 'haiku'; savePrefs(); } },
      { label: 'Smarter answers (Sonnet)', type: 'radio', checked: prefs.chatModel === 'sonnet', click: () => { prefs.chatModel = 'sonnet'; savePrefs(); } },
      { label: 'Allow web search', type: 'checkbox', checked: prefs.webSearch !== false, click: i => { prefs.webSearch = i.checked; savePrefs(); } },
      { type: 'separator' },
      { label: 'Voice language', submenu: chat.getRecognizers().length
          ? chat.getRecognizers().map(r => ({ label: r.name, type: 'radio', checked: prefs.voiceCulture === r.culture, click: () => { prefs.voiceCulture = r.culture; savePrefs(); } }))
          : [{ label: 'No speech recognizer installed in Windows', enabled: false }] },
    ] },
    { label: 'Start with Windows', type: 'checkbox', checked: startsWithWindows(),
      click: i => { setStartWithWindows(i.checked); refreshTray(); } },
    { label: 'Reset position', click: () => { prefs.x = prefs.y = null; rebuild(false); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
}
function refreshTray() { if (tray) tray.setContextMenu(buildMenu(false)); }

// ---------- tray icon (16x16 pixel critter, drawn from a tiny bitmap) ----------
function trayIcon() {
  const art = [
    '................',
    '................',
    '................',
    '...OOOOOOOOOO...',
    '...OOOOOOOOOO...',
    '...OKKOOOOKKO...',
    '.OOOKKOOOOKKOOO.',
    '.OOOOOOOOOOOOOO.',
    '...OOOOOOOOOO...',
    '...OOOOOOOOOO...',
    '...O.O....O.O...',
    '...O.O....O.O...',
    '................', '................', '................', '................',
  ];
  const buf = Buffer.alloc(16 * 16 * 4);
  art.forEach((row, y) => [...row].forEach((ch, x) => {
    const i = (y * 16 + x) * 4;
    if (ch === 'O') { buf[i] = 0x57; buf[i + 1] = 0x77; buf[i + 2] = 0xD9; buf[i + 3] = 255; }   // BGRA
    if (ch === 'K') { buf[i] = 0x14; buf[i + 1] = 0x14; buf[i + 2] = 0x14; buf[i + 3] = 255; }
  }));
  return nativeImage.createFromBitmap(buf, { width: 16, height: 16 });
}

// ---------- local event server ----------
function startServer() {
  const srv = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') { res.end('ok'); return; }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/snap')) {   // debug: window screenshot
      win.webContents.capturePage().then(img => { res.setHeader('Content-Type', 'image/png'); res.end(img.toPNG()); });
      return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/bounds')) {
      res.end(JSON.stringify({ win: win.getBounds(), work: screen.getDisplayMatching(win.getBounds()).workArea, displays: screen.getAllDisplays().map(d => d.workArea) }));
      return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/state')) {
      win.webContents.executeJavaScript('JSON.stringify({ run: run.name, base, label: bubbleEl.textContent, sessions: [...sessions].map(([k, s]) => [k, s.state, s.anim]) })')
        .then(s => res.end(s)).catch(e => res.end(String(e)));
      return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/click')) {   // debug: synthetic click(s) on the critter
      const q = new URL(req.url, 'http://x').searchParams, x = +q.get('x'), y = +q.get('y'), n = +q.get('n') || 1;
      (async () => {
        for (let i = 1; i <= n; i++) {
          win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
          win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: i });
          win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: i });
          await new Promise(r => setTimeout(r, +q.get('gap') || 80));
        }
        res.end('ok');
      })();
      return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/send?')) {
      const q = new URL(req.url, 'http://x').searchParams, d = q.get('d');
      win.webContents.send(q.get('ch'), isNaN(+d) ? d : +d); res.end('ok'); return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/eval?')) {
      win.webContents.executeJavaScript(new URL(req.url, 'http://x').searchParams.get('js')).then(r => res.end(JSON.stringify(r ?? null))).catch(e => res.end('ERR ' + e.message));
      return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/chat-send')) {
      chat.toggleChat(true); ipcMain.emit('chat-send', {}, new URL(req.url, 'http://x').searchParams.get('text')); res.end('ok'); return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/xchat')) {
      const cw = chat.getWin();
      const js = new URL(req.url, 'http://x').searchParams.get('js');
      if (js) { cw.webContents.executeJavaScript(js).then(r => res.end(JSON.stringify(r ?? null))); return; }
      if (new URL(req.url, 'http://x').searchParams.get('text')) { cw.webContents.executeJavaScript('document.getElementById("log").innerText').then(t => res.end(t)); return; }
      cw.webContents.capturePage().then(img => { res.setHeader('Content-Type', 'image/png'); res.end(img.toPNG()); });
      return;
    }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && req.url.startsWith('/demo')) { win.webContents.send('demo'); res.end('ok'); return; }
    if (req.method !== 'POST' || !req.url.startsWith('/event')) { res.statusCode = 404; res.end(); return; }
    let body = '', size = 0;
    req.on('data', c => { size += c.length; if (size < 256 * 1024) body += c; });   // big tool outputs get truncated
    req.on('end', () => {
      res.end('ok');
      let ev;
      try { ev = JSON.parse(body); } catch { ev = parseTruncated(body); }
      if (ev && win && !win.isDestroyed()) win.webContents.send('claude-event', { ...slim(ev), ts: +req.headers['x-critter-ts'] || 0, chat: req.headers['x-critter-chat'] === '1' });
    });
  });
  srv.on('error', e => console.error('event server error:', e.message));
  srv.listen(PORT, '127.0.0.1');
}
// A huge PostToolUse body may be cut off; keep the fields the critter needs.
function parseTruncated(s) {
  const pick = k => { const m = s.match(new RegExp('"' + k + '"\\s*:\\s*"([^"]*)"')); return m && m[1]; };
  const name = pick('hook_event_name');
  return name ? { hook_event_name: name, tool_name: pick('tool_name'), session_id: pick('session_id') } : null;
}
// Only pass what the renderer uses (never file contents).
function slim(ev) {
  const ti = ev.tool_input || {}, tr = ev.tool_response;
  let failed = false;
  if (tr && typeof tr === 'object') failed = !!(tr.is_error || tr.error || tr.interrupted || (typeof tr.exitCode === 'number' && tr.exitCode !== 0));
  return {
    event: ev.hook_event_name, tool: ev.tool_name || '', session: ev.session_id || '',
    message: ev.message || ev.notification_type || '', source: ev.source || '', reason: ev.reason || '',
    failed: failed || ev.hook_event_name === 'PostToolUseFailure',
    input: {
      file_path: ti.file_path || ti.notebook_path || ti.path || '', command: ti.command || '', pattern: ti.pattern || '',
      query: ti.query || '', url: ti.url || '', description: ti.description || ti.subagent_type || '',
      // computer use: which actions (never the typed text), and which app
      action: ti.action || '', actions: Array.isArray(ti.actions) ? ti.actions.slice(0, 12).map(a => a && a.action).filter(Boolean) : [],
      app: ti.app || (Array.isArray(ti.apps) ? ti.apps.slice(0, 3).join(', ') : ''),
    },
  };
}

app.whenReady().then(() => {
  createWindow();
  startServer();
  // monitor unplugged, resolution or taskbar changed → bring the critter back on screen
  for (const ev of ['display-removed', 'display-added', 'display-metrics-changed']) screen.on(ev, () => setTimeout(reclamp, 300));
  tray = new Tray(trayIcon());
  tray.setToolTip('Critter Buddy - watching Claude Code (click to show/hide)');
  tray.on('click', () => toggleVisible());
  refreshTray();
  chat.setup({ critterWin: () => win, prefs, savePrefs });
  if (!globalShortcut.register('Control+Shift+Space', () => chat.toggleChat())) console.warn('Ctrl+Shift+Space is taken by another app');
});
// Launching it again while it runs just brings the critter back into view.
app.on('second-instance', () => { if (win) { reclamp(); toggleVisible(true); } });
app.on('window-all-closed', () => {});
app.on('will-quit', () => globalShortcut.unregisterAll());   // keep running; quit from the menu or tray
