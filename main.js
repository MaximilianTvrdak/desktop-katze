/* =========================================================================
   Desktop-Katze – Hauptprozess (Electron)
   - transparentes, klick-durchlässiges Overlay über dem Bildschirm
   - Sensoren: Maus, Leerlauf, Fenster (Windows), Tastatur/Maus global,
     Zwischenablage, Downloads, CPU, Akku/Strom, Sperren/Entsperren
   - Tray-Menü, Einstellungsfenster, Autostart
   ========================================================================= */
'use strict';
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor, Notification, net,
  clipboard, shell, desktopCapturer, session, globalShortcut, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const IS_WIN = process.platform === 'win32';
const DEV = process.argv.includes('--dev');
const DEMO = process.argv.includes('--demo');   // Testmodus: simulierte Fenster (für Linux-Test)
const STARTED_BY_AUTOSTART = process.argv.includes('--autostart');

app.setAppUserModelId('de.desktopkatze.app');
// Keine Hintergrund-Verbindungen des Chromium-Unterbaus (Komponenten-Updates)
app.commandLine.appendSwitch('disable-component-update');
const GOT_LOCK = app.requestSingleInstanceLock();
if (!GOT_LOCK) app.exit(0);

// ------------------------------------------------------------------ Einstellungen
const DEFAULTS = {
  skin: 'ginger',
  name: 'Mimi',
  size: 1.5,               // Größe (1 = klein, 1.5 = mittel, 2 = groß, 3 = riesig)
  activity: 'normal',      // ruhig | normal | verspielt
  look: { hat: 'auto', face: 'keine', neck: 'keins' },
  bubbles: true,
  sounds: false,
  features: {
    windows: true,         // auf Fenster springen
    game: true,            // Spiel-Modus (zuschauen, HUD, Kills)
    vision: true,          // Bildschirm-Erkennung im Spiel
    input: true,           // Tastatur/Maus-Reaktionen
    downloads: true,
    clipboard: true,
    breaks: true,          // Pausen-Erinnerung
    hideFullscreen: false, // bei Vollbild ausblenden statt zuschauen
    desktopVision: true    // Bildschirm erkunden: auf Elementen sitzen und springen
  },
  autostart: true,
  displayId: null,
  firstRun: true,
  settingsVersion: 2
};
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = loadSettings();

function deepMerge(base, add) {
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  for (const k of Object.keys(add || {})) {
    if (add[k] && typeof add[k] === 'object' && !Array.isArray(add[k]) && base && typeof base[k] === 'object') out[k] = deepMerge(base[k], add[k]);
    else out[k] = add[k];
  }
  return out;
}
function loadSettings() {
  let s;
  try { s = deepMerge(DEFAULTS, JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))); }
  catch (_) { return deepMerge(DEFAULTS, {}); }
  // Umstellung von Version 1: Sprechblasen jetzt standardmäßig an
  if (!s.settingsVersion || s.settingsVersion < 2) { s.bubbles = true; s.features.desktopVision = true; s.settingsVersion = 2; }
  return s;
}
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch (e) { console.error(e); }
  }, 300);
}

// ------------------------------------------------------------------ Fenster
let overlay = null, settingsWin = null, tray = null;
let currentDisplay = null;
let gameMode = false, hiddenByUser = false, hiddenByFullscreen = false;
let interactive = false;

function pickDisplay() {
  const all = screen.getAllDisplays();
  return all.find(d => d.id === settings.displayId) || screen.getPrimaryDisplay();
}

function overlayBounds(d, full) {
  // Normal: Arbeitsbereich (ohne Taskleiste). Die Katze läuft auf der Taskleiste (Unterkante).
  // 1px kürzer, damit Windows das Overlay nicht als Vollbild-App einstuft.
  const b = full ? d.bounds : d.workArea;
  const h = (!full && b.height === d.bounds.height) ? b.height - 1 : b.height;
  return { x: b.x, y: b.y, width: b.width, height: h };
}

function createOverlay() {
  currentDisplay = pickDisplay();
  const b = overlayBounds(currentDisplay, false);
  overlay = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, alwaysOnTop: true,
    show: false, backgroundColor: '#00000000', title: 'Desktop-Katze',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, nodeIntegration: false }
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.loadFile(path.join(__dirname, 'src', 'overlay.html'));
  overlay.once('ready-to-show', () => { overlay.showInactive(); sendLayout(); });
  // nach jedem (Neu-)Laden: wieder klick-durchlässig und Layout schicken
  overlay.webContents.on('did-finish-load', () => {
    interactive = false;
    try { overlay.setIgnoreMouseEvents(true, { forward: true }); } catch (_) {}
    sendLayout();
  });
  overlay.webContents.on('render-process-gone', () => { setTimeout(() => { try { overlay.reload(); } catch (_) {} }, 1000); });
  if (DEV) overlay.webContents.openDevTools({ mode: 'detach' });
}

function layoutPayload() {
  if (!overlay || overlay.isDestroyed() || !currentDisplay) return null;
  const d = currentDisplay;
  return { bounds: overlay.getBounds(), workArea: d.workArea, displayBounds: d.bounds, scaleFactor: d.scaleFactor, gameMode, platform: process.platform };
}
function sendLayout() { const l = layoutPayload(); if (l) send('layout', l); }

let fullOverlay = false;
// full = Overlay über den ganzen Bildschirm (Vollbild-Apps), game = Spiel-Modus
function setOverlayMode(full, game) {
  if (!overlay) return;
  if (full === fullOverlay && game === gameMode) return;
  fullOverlay = full; gameMode = game;
  overlay.setBounds(overlayBounds(currentDisplay, full));
  if (game) setInteractive(false);
  sendLayout();
}
function setGameMode(on) { setOverlayMode(on || fullOverlay, on); }

function setInteractive(on) {
  if (!overlay || overlay.isDestroyed()) return;
  if (gameMode) on = false;   // im Spiel niemals Klicks abfangen!
  if (on === interactive) return;
  interactive = on;
  overlay.setIgnoreMouseEvents(!on, { forward: true });
}

function send(ch, data) {
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send(ch, data);
}

function applyVisibility() {
  if (!overlay) return;
  const hide = hiddenByUser || hiddenByFullscreen;
  if (hide && overlay.isVisible()) overlay.hide();
  else if (!hide && !overlay.isVisible()) overlay.showInactive();
}

// ------------------------------------------------------------------ Einstellungsfenster
function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 980, height: 720, minWidth: 820, minHeight: 600, title: 'Desktop-Katze – Einstellungen',
    backgroundColor: '#14161f', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  settingsWin.loadFile(path.join(__dirname, 'src', 'settings.html'));
  settingsWin.once('ready-to-show', () => settingsWin.show());
  settingsWin.on('closed', () => { settingsWin = null; });
}

// ------------------------------------------------------------------ Tray & Menü
function menuTemplate() {
  return [
    { label: `🐾  ${settings.name}`, enabled: false },
    { type: 'separator' },
    { label: 'Füttern', click: () => send('command', { cmd: 'feed' }) },
    { label: 'Leckerli werfen', click: () => send('command', { cmd: 'treat' }) },
    { label: 'Wollknäuel', click: () => send('command', { cmd: 'yarn' }) },
    { label: 'Laserpointer (20 s)', click: () => send('command', { cmd: 'laser' }) },
    { label: 'Streicheln & Kuscheln', click: () => send('command', { cmd: 'cuddle' }) },
    { type: 'separator' },
    { label: 'Herkommen', accelerator: 'Ctrl+Alt+K', click: () => send('command', { cmd: 'come' }) },
    { label: 'Schlafen schicken', click: () => send('command', { cmd: 'sleep' }) },
    { label: 'Aufwecken', click: () => send('command', { cmd: 'wake' }) },
    { type: 'separator' },
    { label: 'Aussehen & Einstellungen …', click: openSettings },
    { label: hiddenByUser ? 'Katze zeigen' : 'Katze ausblenden', accelerator: 'Ctrl+Alt+H', click: toggleHidden },
    { label: 'Mit Windows starten', type: 'checkbox', checked: !!settings.autostart, visible: IS_WIN, click: (i) => { settings.autostart = i.checked; applyAutostart(); saveSettings(); } },
    { type: 'separator' },
    { label: 'Beenden', click: () => { app.isQuitting = true; app.quit(); } }
  ];
}
function popupMenu() {
  const m = Menu.buildFromTemplate(menuTemplate());
  m.popup({ window: overlay });
}
function toggleHidden() {
  hiddenByUser = !hiddenByUser;
  applyVisibility();
  refreshTray();
}
function refreshTray() { if (tray) tray.setContextMenu(Menu.buildFromTemplate(menuTemplate())); }
function createTray() {
  const iconPath = path.join(__dirname, 'build', 'tray.png');
  let img = nativeImage.createFromPath(iconPath);
  if (img.isEmpty()) img = nativeImage.createEmpty();
  tray = new Tray(img);
  tray.setToolTip('Desktop-Katze');
  refreshTray();
  tray.on('click', () => send('command', { cmd: 'come' }));
  tray.on('double-click', openSettings);
}

function applyAutostart() {
  if (!IS_WIN || !app.isPackaged) return;
  // Autostart: startet still im Hintergrund (nur die Katze, kein Fenster)
  try { app.setLoginItemSettings({ openAtLogin: !!settings.autostart, path: process.execPath, args: ['--autostart'], name: 'Desktop-Katze' }); } catch (_) {}
}

// ------------------------------------------------------------------ Sensoren
const timers = [];
function every(ms, fn) { const t = setInterval(() => { try { fn(); } catch (e) { if (DEV) console.error(e); } }, ms); timers.push(t); return t; }

function startSensors() {
  // Maus-Position (für Blicke, Jagen, Streicheln)
  let last = null;
  every(33, () => {
    if (!overlay || overlay.isDestroyed()) return;
    const p = screen.getCursorScreenPoint();
    const b = overlay.getBounds();
    const k = p.x + ',' + p.y;
    if (k !== last) { last = k; send('cursor', { x: p.x - b.x, y: p.y - b.y }); }
  });
  // Leerlauf
  every(1000, () => send('idle', { seconds: powerMonitor.getSystemIdleTime() }));
  // System-Ereignisse
  for (const ev of ['lock-screen', 'unlock-screen', 'suspend', 'resume', 'on-ac', 'on-battery']) {
    powerMonitor.on(ev, () => send('sys', { type: ev }));
  }
  // CPU-Last
  let prev = cpuTimes();
  every(3000, () => {
    const now = cpuTimes();
    const idle = now.idle - prev.idle, total = now.total - prev.total;
    prev = now;
    if (total > 0) send('cpu', { load: Math.round(100 * (1 - idle / total)) });
  });
  startClipboardWatch();
  startDownloadWatch();
  startWindowTracker();
  startTaskbarTracker();
  startInputHooks();
  screen.on('display-metrics-changed', onDisplaysChanged);
  screen.on('display-added', onDisplaysChanged);
  screen.on('display-removed', onDisplaysChanged);
}
function cpuTimes() {
  let idle = 0, total = 0;
  for (const c of os.cpus()) { for (const k in c.times) total += c.times[k]; idle += c.times.idle; }
  return { idle, total };
}
function onDisplaysChanged() {
  if (!overlay) return;
  currentDisplay = pickDisplay();
  overlay.setBounds(overlayBounds(currentDisplay, fullOverlay));
  sendLayout();
}

// ---- Zwischenablage (Inhalt wird nie gelesen oder gespeichert – nur „es wurde kopiert“)
let win32 = null;  // Win32-Funktionen (koffi)
function startClipboardWatch() {
  let lastSeq = null, lastFormats = '';
  every(800, () => {
    if (!settings.features.clipboard) return;
    let changed = false;
    if (win32 && win32.GetClipboardSequenceNumber) {
      const s = win32.GetClipboardSequenceNumber();
      if (lastSeq !== null && s !== lastSeq) changed = true;
      lastSeq = s;
    } else {
      const f = clipboard.availableFormats().join('|') + ':' + (clipboard.readText() || '').length;
      if (lastFormats && f !== lastFormats) changed = true;
      lastFormats = f;
    }
    if (changed) {
      const formats = clipboard.availableFormats();
      const image = formats.some(f => f.startsWith('image/'));
      send('clip', { kind: image ? 'image' : 'text' });
    }
  });
}

// ---- Downloads-Ordner beobachten
function startDownloadWatch() {
  let dir;
  try { dir = app.getPath('downloads'); } catch (_) { return; }
  if (!dir || !fs.existsSync(dir)) return;
  const seen = new Map(), reported = new Map();
  const TEMP = /\.(crdownload|part|partial|tmp|download|opdownload)$|^~\$|^\.|desktop\.ini$/i;
  try {
    const w = fs.watch(dir, (ev, name) => {
      if (!name || TEMP.test(name) || !settings.features.downloads) return;
      const full = path.join(dir, name);
      clearTimeout(seen.get(name));
      seen.set(name, setTimeout(() => {
        fs.stat(full, (err, st) => {
          if (err || !st.isFile() || st.size === 0) return;
          if (Date.now() - st.mtimeMs > 60000 && Date.now() - st.birthtimeMs > 60000) return; // alt -> ignorieren
          const key = name + '|' + st.size;
          if (reported.has(key) && Date.now() - reported.get(key) < 120000) return;   // schon gemeldet
          reported.set(key, Date.now());
          if (reported.size > 200) reported.clear();
          send('download', { name, path: full, size: st.size });
        });
      }, 1500));
    });
    w.on('error', () => {});
  } catch (_) {}
}

// ---- Fenster-Erkennung (nur Windows, über koffi/user32)
const GAME_EXE = /^(fortniteclient-win64-shipping|valorant-win64-shipping|cs2|csgo|r5apex|robloxplayerbeta|minecraft|javaw|leagueoflegends|league of legends|overwatch|cod|modernwarfare|rocketleague|gta5|gtav|eldenring|cyberpunk2077|eurotrucks2|fifa\d*|fc\d+|eafc\d*|destiny2|pubg|tslgame|rainbowsix|r6|dota2|hl2|witcher3|starfield|palworld|forzahorizon\d|genshinimpact|valheim|terraria|stardew valley|among us|fallguys_client|thefinals|marvelrivals|deadlock|helldivers2)(\.exe)?$/i;
const BROWSER_EXE = /^(chrome|msedge|firefox|opera|brave|vivaldi|arc|iexplore)\.exe$/i;

function loadWin32() {
  if (!IS_WIN) return null;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const kernel32 = koffi.load('kernel32.dll');
    const dwmapi = koffi.load('dwmapi.dll');
    const RECT = koffi.struct('KATZE_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    const EnumProc = koffi.proto('int __stdcall KatzeEnumProc(intptr_t hwnd, intptr_t lparam)');
    const W = {
      koffi, RECT,
      EnumWindows: user32.func('int __stdcall EnumWindows(KatzeEnumProc *cb, intptr_t lparam)'),
      GetForegroundWindow: user32.func('intptr_t __stdcall GetForegroundWindow()'),
      IsWindowVisible: user32.func('int __stdcall IsWindowVisible(intptr_t hwnd)'),
      IsIconic: user32.func('int __stdcall IsIconic(intptr_t hwnd)'),
      IsZoomed: user32.func('int __stdcall IsZoomed(intptr_t hwnd)'),
      GetWindowRect: user32.func('int __stdcall GetWindowRect(intptr_t hwnd, _Out_ KATZE_RECT *rect)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(intptr_t hwnd, void *buf, int max)'),
      GetClassNameW: user32.func('int __stdcall GetClassNameW(intptr_t hwnd, void *buf, int max)'),
      GetWindowLongPtrW: user32.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int idx)'),
      GetWindowThreadProcessId: user32.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)'),
      GetClipboardSequenceNumber: user32.func('uint32_t __stdcall GetClipboardSequenceNumber()'),
      FindWindowW: user32.func('intptr_t __stdcall FindWindowW(str16 cls, str16 name)'),
      OpenProcess: kernel32.func('intptr_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)'),
      CloseHandle: kernel32.func('int __stdcall CloseHandle(intptr_t h)'),
      QueryFullProcessImageNameW: kernel32.func('int __stdcall QueryFullProcessImageNameW(intptr_t h, uint32_t flags, void *buf, _Inout_ uint32_t *size)'),
      DwmGetRect: dwmapi.func('DwmGetWindowAttribute', 'int32', ['intptr_t', 'uint32_t', koffi.out(koffi.pointer(RECT)), 'uint32_t']),
      DwmGetInt: dwmapi.func('DwmGetWindowAttribute', 'int32', ['intptr_t', 'uint32_t', koffi.out(koffi.pointer('int32')), 'uint32_t'])
    };
    return W;
  } catch (e) {
    console.error('Win32-Funktionen nicht verfügbar:', e && e.message);
    return null;
  }
}

const exeCache = new Map();
function exeName(W, pid) {
  if (exeCache.has(pid)) return exeCache.get(pid);
  let name = '';
  try {
    const h = W.OpenProcess(0x1000, 0, pid);
    if (h) {
      const buf = Buffer.alloc(1040);
      const size = [520];
      if (W.QueryFullProcessImageNameW(h, 0, buf, size)) name = path.basename(buf.toString('utf16le', 0, size[0] * 2));
      W.CloseHandle(h);
    }
  } catch (_) {}
  if (exeCache.size > 500) exeCache.clear();
  exeCache.set(pid, name);
  return name;
}

function readWindows(W) {
  const list = [];
  const txt = Buffer.alloc(512), cls = Buffer.alloc(256);
  const fg = W.GetForegroundWindow();
  const myPid = process.pid;
  let z = 0;
  W.EnumWindows((hwnd) => {
    try {
      if (!W.IsWindowVisible(hwnd) || W.IsIconic(hwnd)) return 1;
      const ex = Number(W.GetWindowLongPtrW(hwnd, -20));
      const style = Number(W.GetWindowLongPtrW(hwnd, -16));
      if (ex & 0x80) return 1;                       // Tool-Fenster
      const cloaked = [0];
      W.DwmGetInt(hwnd, 14, cloaked, 4);
      if (cloaked[0]) return 1;                       // unsichtbare UWP-Fenster
      const pid = [0];
      W.GetWindowThreadProcessId(hwnd, pid);
      if (pid[0] === myPid) return 1;                 // eigene Fenster
      const r = {};
      if (W.DwmGetRect(hwnd, 9, r, 16) !== 0) W.GetWindowRect(hwnd, r);
      const w = r.right - r.left, h = r.bottom - r.top;
      if (w < 120 || h < 60) return 1;
      const n = W.GetClassNameW(hwnd, cls, 128);
      const className = cls.toString('utf16le', 0, n * 2);
      if (/^(Progman|WorkerW|Shell_TrayWnd|Shell_SecondaryTrayWnd|NotifyIconOverflowWindow|Windows\.UI\.Core\.CoreWindow|XamlExplorerHostIslandWindow|TopLevelWindowForOverflowXamlIsland)$/.test(className)) return 1;
      const tl = W.GetWindowTextW(hwnd, txt, 255);
      const title = txt.toString('utf16le', 0, tl * 2);
      if (!title && hwnd !== fg) return 1;
      const dip = screen.screenToDipRect(null, { x: r.left, y: r.top, width: w, height: h });
      list.push({
        id: String(hwnd), z: z++, x: dip.x, y: dip.y, w: dip.width, h: dip.height,
        title, exe: exeName(W, pid[0]), cls: className, max: !!W.IsZoomed(hwnd), fg: hwnd === fg,
        caption: (style & 0x00C00000) === 0x00C00000
      });
    } catch (_) {}
    return list.length > 60 ? 0 : 1;
  }, 0);
  return list;
}

let lastWinKey = '';
function startWindowTracker() {
  win32 = loadWin32();
  if (!win32 && !DEMO) return;
  every(200, () => {
    let list;
    if (win32) list = readWindows(win32);
    else list = demoWindows();
    const fgw = list.find(w => w.fg) || null;
    const d = currentDisplay;
    // Vollbild-Erkennung
    let fullscreen = false;
    if (fgw && !/^(Progman|WorkerW)$/.test(fgw.cls || '')) {
      const db = d.bounds;
      fullscreen = !fgw.max && !fgw.caption &&
        fgw.x <= db.x + 2 && fgw.y <= db.y + 2 && fgw.x + fgw.w >= db.x + db.width - 2 && fgw.y + fgw.h >= db.y + db.height - 2;
    }
    const exe = (fgw && fgw.exe) || '';
    const isGame = !!fgw && (GAME_EXE.test(exe) || (fullscreen && !BROWSER_EXE.test(exe) && !/vlc|mpc|potplayer|wmplayer|video|movies|photos|powerpnt|explorer/i.test(exe)));
    const isFortnite = /fortnite/i.test(exe) || /fortnite/i.test((fgw && fgw.title) || '');
    const wantGame = settings.features.game && isGame && fullscreen;
    // Ausblenden bei Vollbild (Option)
    const hideFs = settings.features.hideFullscreen && fullscreen;
    if (hideFs !== hiddenByFullscreen) { hiddenByFullscreen = hideFs; applyVisibility(); }
    setOverlayMode(fullscreen && !hideFs, wantGame && !hideFs);
    const payload = {
      windows: list.map(w => ({ id: w.id, z: w.z, x: w.x, y: w.y, w: w.w, h: w.h, max: w.max, fg: w.fg })),
      fg: fgw ? { id: fgw.id, title: fgw.title, exe, x: fgw.x, y: fgw.y, w: fgw.w, h: fgw.h, max: fgw.max } : null,
      fullscreen, isGame, isFortnite, gameMode
    };
    const key = JSON.stringify(payload);
    if (key !== lastWinKey) { lastWinKey = key; send('windows', payload); }
  });
}

// ---- Taskleiste (auch automatisch ausgeblendete): Oberkante, auf der die Katze sitzt
let lastTaskbar = undefined;
function startTaskbarTracker() {
  if (!win32 && !DEMO) return;
  let demoClock = 0;
  every(100, () => {
    if (!overlay || overlay.isDestroyed() || !currentDisplay) return;
    const d = currentDisplay, ob = overlay.getBounds();
    let top = null;   // null = keine sichtbare Taskleiste unten
    if (win32) {
      const h = win32.FindWindowW('Shell_TrayWnd', null);
      if (h) {
        const r = {};
        if (win32.GetWindowRect(h, r)) {
          const dip = screen.screenToDipRect(null, { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
          const db = d.bounds;
          const onThis = dip.x < db.x + db.width && dip.x + dip.width > db.x;
          const bottomBar = dip.width > db.width * 0.5 && dip.y > db.y + db.height * 0.5;
          if (onThis && bottomBar && dip.y < db.y + db.height - 6) top = Math.round(dip.y - ob.y);
        }
      }
    } else {
      // Demo: Taskleiste fährt alle 8 s für 3 s aus
      demoClock += 0.1;
      if ((demoClock % 8) > 5) top = ob.height - 48;
    }
    if (top !== null && top >= ob.height - 1) top = null;   // liegt unterhalb des Overlays (normale Taskleiste)
    if (top !== lastTaskbar) { lastTaskbar = top; send('taskbar', { top }); }
  });
}

// Simulierte Fenster für den Test unter Linux (--demo)
let demoT = 0;
function demoWindows() {
  demoT += 0.2;
  const d = currentDisplay.workArea;
  const ox = d.x, oy = d.y;
  return [
    { id: '1', z: 0, x: ox + 260 + Math.round(Math.sin(demoT / 6) * 30), y: oy + 300, w: 640, h: 420, title: 'Katzenvideos - YouTube - Google Chrome', exe: 'chrome.exe', cls: 'Chrome_WidgetWin_1', max: false, fg: true },
    { id: '2', z: 1, x: ox + 760, y: oy + 160, w: 520, h: 380, title: 'Dokument1 - Word', exe: 'WINWORD.EXE', cls: 'OpusApp', max: false, fg: false }
  ];
}

// ---- Globale Tastatur/Maus (nur Kategorien – es werden keine Texte mitgeschnitten)
let hook = null;
function startInputHooks() {
  if (!settings.features.input) return;
  try {
    const { uIOhook, UiohookKey: K } = require('uiohook-napi');
    hook = uIOhook;
    const digit = { [K[1]]: 1, [K[2]]: 2, [K[3]]: 3, [K[4]]: 4, [K[5]]: 5, [K[6]]: 6 };
    let lastSend = 0, pending = 0;
    uIOhook.on('keydown', (e) => {
      if (!settings.features.input) return;
      let kind = 'key';
      if (digit[e.keycode]) kind = 'digit';
      else if (e.keycode === K.Space) kind = 'space';
      else if (e.keycode === K.Backspace) kind = 'backspace';
      else if (e.keycode === K.Enter) kind = 'enter';
      else if (e.keycode === K.Escape) kind = 'escape';
      else if (e.keycode === K.PrintScreen) kind = 'printscreen';
      else if (e.keycode === K.CapsLock) kind = 'capslock';
      if (e.ctrlKey && e.keycode === K.S) kind = 'save';
      else if (e.ctrlKey && e.keycode === K.C) kind = 'copy';
      else if (e.ctrlKey && e.keycode === K.V) kind = 'paste';
      else if (e.ctrlKey && e.keycode === K.Z) kind = 'undo';
      if (kind === 'key') {
        // normale Tasten bündeln (nur Anzahl)
        pending++;
        const now = Date.now();
        if (now - lastSend > 250) { send('input', { type: 'typing', count: pending }); pending = 0; lastSend = now; }
        return;
      }
      send('input', { type: kind, n: digit[e.keycode] || 0 });
    });
    uIOhook.on('mousedown', (e) => {
      if (!settings.features.input || !overlay) return;
      const p = screen.getCursorScreenPoint(); const b = overlay.getBounds();
      send('input', { type: 'click', button: e.button, x: p.x - b.x, y: p.y - b.y });
    });
    uIOhook.on('wheel', (e) => { if (settings.features.input) send('input', { type: 'wheel', dir: Math.sign(e.rotation) }); });
    uIOhook.start();
  } catch (e) {
    console.error('Globale Eingaben nicht verfügbar:', e && e.message);
  }
}

// ------------------------------------------------------------------ Automatische Updates
// Sucht auf GitHub nach einer neueren Version, lädt sie, prüft die Prüfsumme und
// installiert sie still. Der Installer ersetzt die alte Version und löscht sich danach selbst.
const crypto = require('crypto');
const UPDATE_BASE = process.env.KATZE_UPDATE_URL || 'https://raw.githubusercontent.com/MaximilianTvrdak/desktop-katze/main/download/';
let updateState = 'idle';
function newer(a, b) {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0), pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) > (pb[i] || 0)) return true; if ((pa[i] || 0) < (pb[i] || 0)) return false; }
  return false;
}
async function checkForUpdate(manual) {
  if (updateState === 'downloading' || updateState === 'installing') return 'Update läuft bereits …';
  try {
    updateState = 'checking';
    const res = await net.fetch(UPDATE_BASE + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) { updateState = 'idle'; return 'Keine Update-Infos erreichbar (Repository privat oder offline).'; }
    const info = await res.json();
    if (!info || !info.version || !newer(info.version, app.getVersion())) { updateState = 'idle'; return `Du hast die neueste Version (${app.getVersion()}).`; }
    updateState = 'downloading';
    send('command', { cmd: 'say', text: 'Ich hole mir ein Update …' });
    const bin = await net.fetch(UPDATE_BASE + (info.file || 'Desktop-Katze-Setup.exe'), { cache: 'no-store' });
    if (!bin.ok) throw new Error('Download fehlgeschlagen (' + bin.status + ')');
    const buf = Buffer.from(await bin.arrayBuffer());
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if ((info.size && buf.length !== info.size) || (info.sha256 && sha !== info.sha256)) throw new Error('Prüfsumme stimmt nicht');
    const file = path.join(app.getPath('temp'), 'Desktop-Katze-Update.exe');
    fs.writeFileSync(file, buf);
    if (!IS_WIN || !app.isPackaged) { updateState = 'idle'; return `Update ${info.version} geladen (Test, nicht installiert).`; }
    updateState = 'installing';
    // Still installieren; der Installer beendet die laufende Katze und startet die neue Version
    require('child_process').spawn(file, ['/S', '/UPDATE'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => { app.isQuitting = true; app.quit(); }, 1500);
    return `Update auf ${info.version} wird installiert …`;
  } catch (e) {
    updateState = 'idle';
    return 'Update fehlgeschlagen: ' + (e && e.message);
  }
}
function startUpdater() {
  // Reste eines früheren Updates aufräumen
  try { const f = path.join(app.getPath('temp'), 'Desktop-Katze-Update.exe'); if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {}
  if (!app.isPackaged && !process.env.KATZE_UPDATE_URL) return;
  setTimeout(() => checkForUpdate(false), 45 * 1000);
  every(6 * 60 * 60 * 1000, () => checkForUpdate(false));
}

// ------------------------------------------------------------------ IPC
ipcMain.on('interactive', (_e, on) => setInteractive(!!on));
ipcMain.on('menu', () => popupMenu());
ipcMain.on('open-settings', () => openSettings());
ipcMain.on('show-item', (_e, p) => { if (typeof p === 'string' && fs.existsSync(p)) shell.showItemInFolder(p); });
ipcMain.on('quit', () => { app.isQuitting = true; app.quit(); });
ipcMain.handle('settings-get', () => settings);
ipcMain.handle('layout-get', () => layoutPayload());
ipcMain.handle('app-version', () => app.getVersion());
ipcMain.handle('check-update', () => checkForUpdate(true));
ipcMain.handle('taskbar-get', () => (lastTaskbar === undefined ? null : lastTaskbar));
ipcMain.handle('settings-set', (_e, patch) => {
  const before = JSON.stringify(settings.features);
  settings = deepMerge(settings, patch || {});
  saveSettings();
  applyAutostart();
  send('settings', settings);
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('settings', settings);
  if (patch && patch.displayId !== undefined) onDisplaysChanged();
  if (JSON.stringify(settings.features) !== before && settings.features.input && !hook) startInputHooks();
  refreshTray();
  return settings;
});
ipcMain.handle('displays', () => screen.getAllDisplays().map((d, i) => ({ id: d.id, label: `Bildschirm ${i + 1} (${d.size.width}×${d.size.height})`, primary: d.id === screen.getPrimaryDisplay().id })));
ipcMain.on('test-event', (_e, ev) => send('command', { cmd: 'test', ev }));
ipcMain.on('command', (_e, c) => send('command', c));

// ------------------------------------------------------------------ Start
app.whenReady().then(() => {
  if (!GOT_LOCK) return;
  // Bildschirmaufnahme für die Spiel-Erkennung: automatisch den Bildschirm der Katze freigeben
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }).then((sources) => {
      const s = sources.find(x => String(x.display_id) === String(currentDisplay && currentDisplay.id)) || sources[0];
      if (s) callback({ video: s }); else callback({});
    }).catch(() => callback({}));
  });
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'display-capture'));

  createOverlay();
  createTray();
  startSensors();
  applyAutostart();
  startUpdater();
  try {
    globalShortcut.register('Control+Alt+K', () => send('command', { cmd: 'come' }));
    globalShortcut.register('Control+Alt+H', toggleHidden);
  } catch (_) {}
  // Das Einstellungsfenster öffnet sich nie von selbst. Beim allerersten Start
  // gibt es nur einmal einen kleinen Hinweis von Windows.
  if (settings.firstRun) {
    settings.firstRun = false; saveSettings();
    if (!STARTED_BY_AUTOSTART) setTimeout(() => {
      const title = `${settings.name} ist eingezogen!`;
      const body = 'Ich wohne jetzt unten rechts neben der Uhr. Rechtsklick auf mich öffnet mein Menü und die Einstellungen.';
      try {
        // Sprechblase am Tray-Symbol: funktioniert unter Windows ohne weitere Registrierung
        if (IS_WIN && tray) {
          tray.displayBalloon({ iconType: 'custom', icon: nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')), title, content: body, noSound: true });
          tray.once('balloon-click', openSettings);
        } else if (Notification.isSupported()) {
          const n = new Notification({ title, body, icon: path.join(__dirname, 'build', 'icon.png'), silent: true });
          n.on('click', openSettings); n.show();
        }
      } catch (_) {}
    }, 4000);
  }
});

// Wird die App ein zweites Mal gestartet (z. B. Doppelklick aufs Desktop-Symbol),
// öffnen sich die Einstellungen – ausser beim Autostart.
app.on('second-instance', (_e, argv) => { if (!(argv || []).includes('--autostart')) openSettings(); });
app.on('window-all-closed', (e) => { /* läuft im Tray weiter */ });
app.on('before-quit', () => {
  app.isQuitting = true;
  timers.forEach(clearInterval);
  try { if (hook) hook.stop(); } catch (_) {}
  globalShortcut.unregisterAll();
});
