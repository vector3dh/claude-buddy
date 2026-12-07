// Critter Buddy - desktop pet that reacts to Claude Code hook events.
// Listens on http://127.0.0.1:47321/event (localhost only) and forwards events to the window.
const { app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage, globalShortcut } = require('electron');
const claudeApp = require('./claude-app');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 47321;
const SIZES = { Small: 5, Medium: 7, Large: 9 };
const STAGE_UNITS = { w: 64, h: 34 };          // must match renderer
const SHORTCUT = 'Control+Shift+Space';

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const prefsFile = path.join(app.getPath('userData'), 'prefs.json');
let prefs = { size: 'Medium', bubble: true, x: null, y: null };
try { Object.assign(prefs, JSON.parse(fs.readFileSync(prefsFile, 'utf8'))); } catch {}
// drop settings of the old built-in chat
for (const k of ['chatModel', 'speak', 'voiceCulture', 'webSearch']) delete prefs[k];
if (!SIZES[prefs.size]) prefs.size = 'Medium';
const savePrefs = () => { try { fs.writeFileSync(prefsFile, JSON.stringify(prefs)); } catch {} };

let win, tray, dragTimer = null, shortcutOk = false;
const alive = w => w && !w.isDestroyed();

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
  if (!alive(win) || dragTimer) return;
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
  // a file or link dropped on the critter must not navigate its page away
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile('index.html', { query: { u: String(u), bubble: prefs.bubble ? '1' : '0' } });
  win.once('ready-to-show', () => { win.showInactive(); refreshTray(); });

  // cursor position for eye tracking
  const track = setInterval(() => {
    if (!alive(win)) return clearInterval(track);
    if (!win.isVisible()) return;
    const c = screen.getCursorScreenPoint(), b = win.getBounds();
    win.webContents.send('cursor', { x: c.x - b.x, y: c.y - b.y });
  }, 80);
}

// Change the size in place (the critter keeps its feet where they were, and remembers what it was doing).
function applySize(size) {
  prefs.size = size;
  const b = win.getBounds(), n = winSize();
  const p = clampPos(Math.round(b.x + b.width / 2 - n.width / 2), b.y + b.height - n.height);
  win.setBounds({ x: p.x, y: p.y, width: n.width, height: n.height });
  win.webContents.send('scale', n.u);
  prefs.x = p.x; prefs.y = p.y; savePrefs();
}
function resetPosition() {
  const { width, height } = winSize(), d = defaultPos(width, height), p = clampPos(d.x, d.y);
  win.setPosition(p.x, p.y);
  prefs.x = prefs.y = null; savePrefs();
}

// ---------- IPC from renderer ----------
ipcMain.on('set-ignore', (_e, ignore) => {
  if (!alive(win) || dragTimer) return;
  win.setIgnoreMouseEvents(!!ignore, { forward: true });
});
ipcMain.on('drag-start', (_e, off) => {
  if (!alive(win)) return;
  hideMenu();
  win.setIgnoreMouseEvents(false);
  clearInterval(dragTimer);
  let lastC = screen.getCursorScreenPoint();
  dragTimer = setInterval(() => {
    if (!alive(win)) { clearInterval(dragTimer); dragTimer = null; return; }
    const c = screen.getCursorScreenPoint();
    const moved = Math.hypot(c.x - lastC.x, c.y - lastC.y); lastC = c;
    if (moved > 0) win.webContents.send('drag-move', moved);
    const p = clampPos(c.x - off.x, c.y - off.y, c);   // clamp to the display under the cursor
    win.setPosition(p.x, p.y);
  }, 16);
});
ipcMain.on('drag-end', () => {
  clearInterval(dragTimer); dragTimer = null;
  if (alive(win)) { const b = win.getBounds(), p = clampPos(b.x, b.y); win.setPosition(p.x, p.y); prefs.x = p.x; prefs.y = p.y; savePrefs(); }
});

const SCENE_NAMES = { water: 'Water a plant', snack: 'Have a snack', coffee: 'Coffee break', butterfly: 'Chase a butterfly', ball: 'Play ball',
  blocks: 'Build a tower', paint: 'Paint a picture', bubbles: 'Blow bubbles', juggle: 'Juggle', stargaze: 'Look at the stars', yawn: 'Yawn',
  sweep: 'Sweep the floor', exercise: 'Exercise', fishing: 'Go fishing', readBook: 'Read a book' };

// ---------- start with Windows ----------
const loginOpts = () => ({ path: process.execPath, args: [app.getAppPath()] });
const startsWithWindows = () => { try { return app.getLoginItemSettings(loginOpts()).openAtLogin; } catch { return false; } };
const setStartWithWindows = on => app.setLoginItemSettings({ openAtLogin: on, ...loginOpts() });
const LOGIN_LABEL = process.platform === 'darwin' ? 'Open at login' : 'Start with Windows';

// ---------- show / hide ----------
function toggleVisible(show = !win.isVisible()) {
  if (!alive(win)) return;
  if (show) { win.showInactive(); win.webContents.send('hello'); } else { hideMenu(); win.hide(); }
  refreshTray();
}

// ---------- open the Claude app ----------
async function openClaude() {
  const how = await claudeApp.open();
  if (alive(win) && win.isVisible()) win.webContents.send('opened-claude', how);
}

// ---------- actions (shared by the critter's menu and the tray menu) ----------
function doAction(act, arg) {
  if (!alive(win)) return;
  switch (act) {
    case 'open-claude': openClaude(); break;
    case 'scene': if (SCENE_NAMES[arg]) win.webContents.send('scene', arg); break;
    case 'play': if (typeof arg === 'string') win.webContents.send('play', arg); break;
    case 'demo': toggleVisible(true); win.webContents.send('demo'); break;
    case 'show': toggleVisible(true); break;
    case 'hide': toggleVisible(false); break;
    case 'toggle': toggleVisible(); break;
    case 'size': if (SIZES[arg]) applySize(arg); break;
    case 'bubble': prefs.bubble = !prefs.bubble; savePrefs(); win.webContents.send('bubble', prefs.bubble); break;
    case 'login': setStartWithWindows(!startsWithWindows()); break;
    case 'reset': resetPosition(); break;
    case 'quit': app.quit(); return;
  }
  refreshTray();
}

// ---------- the critter's right-click menu: a small custom popup (menu.html) ----------
let menuWin = null, menuReady = null, menuAnchor = null, menuInfo = {}, menuWatch = null;
function menuState() {
  return {
    needs: menuInfo.needs || null,
    scenes: (menuInfo.scenes || []).filter(n => SCENE_NAMES[n]).map(id => ({ id, label: SCENE_NAMES[id] })),
    anims: menuInfo.anims || [],
    sizes: Object.keys(SIZES), size: prefs.size, bubble: prefs.bubble,
    login: startsWithWindows(), loginLabel: LOGIN_LABEL, shortcut: shortcutOk ? 'Ctrl+Shift+Space' : '',
  };
}
function createMenuWin() {
  menuWin = new BrowserWindow({
    width: 240, height: 320, show: false, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, hasShadow: false, skipTaskbar: true, alwaysOnTop: true,
    backgroundColor: '#00000000', title: 'Critter Buddy menu',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  menuWin.setAlwaysOnTop(true, 'screen-saver');
  menuWin.webContents.on('will-navigate', e => e.preventDefault());
  menuWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  menuWin.on('blur', hideMenu);
  menuWin.on('closed', () => { menuWin = null; menuReady = null; });
  menuReady = new Promise(ok => menuWin.webContents.once('did-finish-load', ok));
  menuWin.loadFile('menu.html');
}
async function showMenu(info) {
  menuInfo = info || {};
  if (!alive(menuWin)) createMenuWin();
  await menuReady;
  menuAnchor = screen.getCursorScreenPoint();
  menuWin.webContents.send('menu-open', menuState());   // the page answers with 'menu-size', which shows it
}
function placeMenu({ w, h }) {
  if (!alive(menuWin) || !menuAnchor) return;
  const PAD = 6;   // transparent margin around the panel (room for its shadow)
  const a = menuAnchor, wa = screen.getDisplayNearestPoint(a).workArea;
  w = Math.ceil(w); h = Math.ceil(h);
  let x = a.x - PAD + 2, y = a.y - PAD + 2;
  if (x + w > wa.x + wa.width) x = a.x - w + PAD;     // open to the left near the right edge
  if (y + h > wa.y + wa.height) y = a.y - h + PAD;    // open upwards near the bottom
  x = Math.max(wa.x, Math.min(x, wa.x + wa.width - w));
  y = Math.max(wa.y, Math.min(y, wa.y + wa.height - h));
  menuWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
  if (!menuWin.isVisible()) {
    menuWin.show(); menuWin.focus();
    // If Windows refused to give it focus, it will never get 'blur': close it once the mouse has left it for a while.
    clearInterval(menuWatch);
    let away = 0;
    menuWatch = setInterval(() => {
      if (!alive(menuWin) || !menuWin.isVisible()) { clearInterval(menuWatch); return; }
      if (menuWin.isFocused()) { away = 0; return; }
      const c = screen.getCursorScreenPoint(), b = menuWin.getBounds();
      const inside = c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height;
      away = inside ? 0 : away + 1;
      if (away > 10) hideMenu();
    }, 150);
  }
}
function hideMenu() {
  clearInterval(menuWatch);
  if (alive(menuWin) && menuWin.isVisible()) { menuWin.hide(); menuWin.webContents.send('menu-closed'); }
}
ipcMain.on('menu', (_e, info) => showMenu(info));
ipcMain.on('menu-size', (_e, size) => placeMenu(size || {}));
ipcMain.on('menu-close', hideMenu);
ipcMain.on('menu-action', (_e, a) => {
  if (!a || typeof a.act !== 'string') return;
  if (!a.stay) hideMenu();
  doAction(a.act, a.arg);
  if (a.stay && alive(menuWin)) menuWin.webContents.send('menu-state', menuState());
});

// ---------- tray icon menu (native, as Windows expects for the tray) ----------
function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Critter Buddy', enabled: false },
    { type: 'separator' },
    { label: 'Open Claude', accelerator: shortcutOk ? SHORTCUT : undefined, click: () => doAction('open-claude') },
    { label: win.isVisible() ? 'Hide critter' : 'Show critter', click: () => doAction('toggle') },
    { label: 'Simulate Claude session', click: () => doAction('demo') },
    { type: 'separator' },
    { label: 'Size', submenu: Object.keys(SIZES).map(s => ({ label: s, type: 'radio', checked: prefs.size === s, click: () => doAction('size', s) })) },
    { label: 'Show speech bubble', type: 'checkbox', checked: prefs.bubble, click: () => doAction('bubble') },
    { label: LOGIN_LABEL, type: 'checkbox', checked: startsWithWindows(), click: () => doAction('login') },
    { label: 'Reset position', click: () => doAction('reset') },
    { type: 'separator' },
    { label: 'Quit', click: () => doAction('quit') },
  ]);
}
function refreshTray() { if (tray && alive(win)) tray.setContextMenu(trayMenu()); }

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
// Only local tools may talk to it: web pages can't send the custom header without a CORS preflight
// (which is refused), and the Host check stops DNS-rebinding tricks.
const okHost = h => h === `127.0.0.1:${PORT}` || h === `localhost:${PORT}`;
function startServer() {
  const srv = http.createServer((req, res) => {
    if (!okHost(req.headers.host)) { res.statusCode = 403; res.end(); return; }
    if (req.method === 'GET' && req.url === '/health') { res.end('ok'); return; }
    if (process.env.CRITTER_DEBUG && req.method === 'GET' && debugRoute(req, res)) return;
    if (req.method !== 'POST' || !req.url.startsWith('/event') || !req.headers['x-critter-ts']) { res.statusCode = 404; res.end(); return; }
    let body = '', size = 0;
    req.setEncoding('utf8');
    req.on('data', c => { size += c.length; if (size < 256 * 1024) body += c; });   // big tool outputs get truncated
    req.on('end', () => {
      res.end('ok');
      let ev;
      try { ev = JSON.parse(body); } catch { ev = parseTruncated(body); }
      if (ev && typeof ev === 'object' && alive(win)) win.webContents.send('claude-event', { ...slim(ev), ts: +req.headers['x-critter-ts'] || 0 });
    });
  });
  srv.on('error', e => console.error(e.code === 'EADDRINUSE' ? `port ${PORT} is already in use: Claude Code events won't reach the critter` : 'event server error: ' + e.message));
  srv.listen(PORT, '127.0.0.1');
}
// Local-only test endpoints, enabled with CRITTER_DEBUG=1 (npm run debug).
function debugRoute(req, res) {
  const u = new URL(req.url, 'http://x'), q = u.searchParams;
  const json = r => res.end(JSON.stringify(r ?? null)), fail = e => res.end('ERR ' + (e && e.message || e));
  const png = w => w.webContents.capturePage().then(img => { res.setHeader('Content-Type', 'image/png'); res.end(img.toPNG()); }).catch(fail);
  switch (u.pathname) {
    case '/snap': png(win); return true;                                   // window screenshot
    case '/menu-snap': if (alive(menuWin)) png(menuWin); else res.end('no menu'); return true;
    case '/bounds': json({ win: win.getBounds(), menu: alive(menuWin) && menuWin.isVisible() ? menuWin.getBounds() : null,
      work: screen.getDisplayMatching(win.getBounds()).workArea, displays: screen.getAllDisplays().map(d => d.workArea) }); return true;
    case '/state':
      win.webContents.executeJavaScript('JSON.stringify({ run: run.name, base, U, label: bubbleEl.textContent, sessions: [...sessions].map(([k, s]) => [k, s.state, s.anim]) })')
        .then(s => res.end(s)).catch(fail); return true;
    case '/click': {                                                       // synthetic click(s) on the critter
      const x = +q.get('x'), y = +q.get('y'), n = +q.get('n') || 1, button = q.get('button') || 'left';
      (async () => {
        for (let i = 1; i <= n; i++) {
          win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
          win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button, clickCount: i });
          win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button, clickCount: i });
          if (button === 'right') win.webContents.sendInputEvent({ type: 'contextMenu', x, y });
          await new Promise(r => setTimeout(r, +q.get('gap') || 80));
        }
        res.end('ok');
      })();
      return true;
    }
    case '/send': { const d = q.get('d'); win.webContents.send(q.get('ch'), isNaN(+d) ? d : +d); res.end('ok'); return true; }
    case '/eval': win.webContents.executeJavaScript(q.get('js')).then(json).catch(fail); return true;
    case '/menu-eval': if (alive(menuWin)) menuWin.webContents.executeJavaScript(q.get('js')).then(json).catch(fail); else res.end('no menu'); return true;
    case '/menu': showMenu(JSON.parse(q.get('info') || '{}')).then(() => res.end('ok')); return true;
    case '/action': doAction(q.get('act'), q.get('arg')); res.end('ok'); return true;
    case '/demo': win.webContents.send('demo'); res.end('ok'); return true;
  }
  return false;
}
// A huge PostToolUse body may be cut off; keep the fields the critter needs.
function parseTruncated(s) {
  const pick = k => { const m = s.match(new RegExp('"' + k + '"\\s*:\\s*"([^"]*)"')); return m && m[1]; };
  const name = pick('hook_event_name');
  return name ? { hook_event_name: name, tool_name: pick('tool_name'), session_id: pick('session_id') } : null;
}
// Only pass what the renderer uses (never file contents).
const str = v => typeof v === 'string' ? v : '';
function slim(ev) {
  const ti = ev.tool_input && typeof ev.tool_input === 'object' ? ev.tool_input : {}, tr = ev.tool_response;
  let failed = false;
  if (tr && typeof tr === 'object') failed = !!(tr.is_error || tr.error || tr.interrupted || (typeof tr.exitCode === 'number' && tr.exitCode !== 0));
  return {
    event: str(ev.hook_event_name), tool: str(ev.tool_name), session: str(ev.session_id),
    message: str(ev.message) || str(ev.notification_type), source: str(ev.source), reason: str(ev.reason),
    failed: failed || ev.hook_event_name === 'PostToolUseFailure',
    input: {
      file_path: str(ti.file_path) || str(ti.notebook_path) || str(ti.path), command: str(ti.command), pattern: str(ti.pattern),
      query: str(ti.query), url: str(ti.url), description: str(ti.description) || str(ti.subagent_type),
      // computer use: which actions (never the typed text), and which app
      action: str(ti.action), actions: Array.isArray(ti.actions) ? ti.actions.slice(0, 12).map(a => a && str(a.action)).filter(Boolean) : [],
      app: str(ti.app) || (Array.isArray(ti.apps) ? ti.apps.slice(0, 3).filter(a => typeof a === 'string').join(', ') : ''),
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
  shortcutOk = globalShortcut.register(SHORTCUT, openClaude);
  if (!shortcutOk) console.warn('Ctrl+Shift+Space is taken by another app');
  refreshTray();
  claudeApp.warmUp();   // look up where the Claude app is installed, so opening it is instant
});
// Launching it again while it runs just brings the critter back into view.
app.on('second-instance', () => { if (alive(win)) { reclamp(); toggleVisible(true); } });
app.on('window-all-closed', () => {});   // keep running; quit from the menu or tray
app.on('will-quit', () => globalShortcut.unregisterAll());
