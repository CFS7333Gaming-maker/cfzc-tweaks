'use strict';
const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, screen, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { tweaks, presets, recommended, game } = require('./tweaks');
const { run, ps, SYS } = require('./run');
const createEngine = require('./engine');
const clean = require('./cleaner');
const checks = require('./checks');
const jsonFile = require('./files');

const HISTORY_MAX = 300;
const data = name => path.join(app.getPath('userData'), name);

function tempDir() {
  const base = process.env.LOCALAPPDATA;
  if (!base) throw new Error('Temp-Ordner nicht gefunden');
  return fs.realpathSync(path.join(base, 'Temp'));
}

// Zwischenspeicher der Grafikkarten. Spiele bauen ihn von selbst neu auf.
function shaderDirs() {
  const local = process.env.LOCALAPPDATA;
  if (!local) return [];
  const low = path.join(local, '..', 'LocalLow');
  return [[local, 'D3DSCache'], [local, 'NVIDIA', 'DXCache'], [local, 'NVIDIA', 'GLCache'], [local, 'AMD', 'DxCache'], [local, 'AMD', 'DxcCache'],
    [local, 'AMD', 'GLCache'], [local, 'AMD', 'VkCache'], [low, 'NVIDIA', 'PerDriverVersion', 'DXCache'], [low, 'Intel', 'ShaderCache']]
    .map(p => path.join(...p)).filter(p => fs.existsSync(p));
}
async function shaders(remove) {
  const sum = { bytes: 0, files: 0, skipped: 0 };
  for (const dir of shaderDirs()) { const r = await clean(dir, { remove, minAge: 0 }); for (const k in sum) sum[k] += r[k]; }
  return sum;
}

// Importiert Admin-Werte. Windows zeigt dabei genau eine Abfrage.
async function elevate(text) {
  const file = data(`admin-${process.pid}-${Date.now()}.reg`);
  fs.writeFileSync(file, '\ufeff' + text, 'utf16le');
  try { await ps('admin.ps1', { CFZC_REG: file }, 180000); }
  catch (e) { if (e.code === 2) e.code = 'DECLINED'; throw e; }
  finally { fs.rmSync(file, { force: true }); }
}
let userSid = null;
async function sid() {
  if (!userSid) userSid = (await run('whoami.exe', ['/user', '/fo', 'csv', '/nh'])).match(/S-1-5-[\d-]+/)?.[0];
  if (!userSid) throw new Error('Benutzer nicht erkannt');
  return userSid;
}

// Minecraft Java startet ueber javaw.exe in einem dieser Ordner
function findMinecraft() {
  const env = process.env, found = [];
  const roots = [
    path.join(env.LOCALAPPDATA || '', 'Packages', 'Microsoft.4297127D64EC6_8wekyb3d8bbwe', 'LocalCache', 'Local', 'runtime'),
    path.join(env.APPDATA || '', '.minecraft', 'runtime'),
    path.join(env['ProgramFiles(x86)'] || '', 'Minecraft Launcher', 'runtime'),
  ];
  const walk = (dir, depth) => {
    let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (e.isDirectory() && depth) walk(path.join(dir, e.name), depth - 1);
      else if (e.name.toLowerCase() === 'javaw.exe') found.push(path.join(dir, e.name));
    }
  };
  for (const r of roots) if (path.isAbsolute(r)) walk(r, 5);
  return found;
}

// Prozessorlast seit dem letzten Aufruf
let lastCpu = null;
function live() {
  const now = os.cpus().reduce((a, c) => {
    const total = Object.values(c.times).reduce((x, y) => x + y, 0);
    return { idle: a.idle + c.times.idle, total: a.total + total };
  }, { idle: 0, total: 0 });
  const d = lastCpu && now.total - lastCpu.total, cpu = d ? 100 * (1 - (now.idle - lastCpu.idle) / d) : null;
  lastCpu = now;
  return { cpu, used: os.totalmem() - os.freemem(), total: os.totalmem() };
}

let win;
function createWindow() {
  const file = jsonFile(data('window.json'), {}), old = file.read();
  // Nur wiederherstellen, wenn der Monitor von damals noch da ist
  const visible = Number.isFinite(old.x) && screen.getAllDisplays().some(({ workArea: a }) =>
    old.x + 100 < a.x + a.width && old.x + old.width - 100 > a.x && old.y >= a.y - 10 && old.y + 60 < a.y + a.height);
  win = new BrowserWindow({
    width: old.width || 1180, height: old.height || 820, ...(visible ? { x: old.x, y: old.y } : {}),
    minWidth: 860, minHeight: 600, show: false, backgroundColor: '#09090b', title: 'CFZC Tweaks',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#09090b', symbolColor: '#a5a2a0', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  });
  if (old.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => { try { file.write({ ...win.getNormalBounds(), max: win.isMaximized() }); } catch { /* nicht wichtig */ } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'index.html'));
}

// Selbsttest fuer GitHub Actions: liest alles einmal und schreibt das Ergebnis in eine Datei. Aendert nichts.
async function smokeTest(handlers, file) {
  const result = { ok: true };
  for (const name of ['info', 'state', 'system', 'live', 'running', 'autostart', 'scanTemp', 'scanShaders', 'history']) {
    try { result[name] = await handlers[name](); } catch (e) { result.ok = false; result[name] = 'FEHLER: ' + e.message; }
  }
  await new Promise(r => setTimeout(r, 1500));
  result.page = await win.webContents.executeJavaScript('document.querySelectorAll("#main > *").length').catch(() => 0);
  if (!result.page) result.ok = false;
  fs.writeFileSync(file, JSON.stringify(result, null, 1));
  app.exit(result.ok ? 0 : 1);
}

function start() {
  Menu.setApplicationMenu(null);
  const historyFile = jsonFile(data('history.json'), []), gamesFile = jsonFile(data('games.json'), []);
  const minecraft = findMinecraft();
  let games = gamesFile.read().filter(g => typeof g === 'string');
  const allGames = () => [...new Set([...minecraft, ...games])];

  let engine;
  try {
    engine = createEngine({
      tweaks, run, elevate, sid, backupFile: data('backup.json'), extra: () => allGames().map(game),
      log: entry => { try { historyFile.write([{ ...entry, time: Date.now() }, ...historyFile.read()].slice(0, HISTORY_MAX)); } catch { /* Verlauf ist nur zur Anzeige */ } },
      // Klappt das Sofort-Laden nicht, gilt der Wert ab der naechsten Anmeldung
      after: async what => { if (what === 'mouse') await ps('mouse.ps1').catch(() => {}); },
    });
  } catch {
    dialog.showErrorBox('CFZC Tweaks', `Die Sicherung ist beschädigt. / The backup file is damaged.\n\n${data('backup.json')}\n\n` +
      'Das Programm startet nicht, damit deine alten Einstellungen nicht verloren gehen. / The app will not start, so your old settings are not lost.');
    app.quit(); return;
  }

  // Aenderungen laufen nacheinander, nie gleichzeitig
  let queue = Promise.resolve();
  const inOrder = fn => (...a) => (queue = queue.catch(() => {}).then(() => fn(...a)));
  const self = path.basename(process.execPath, '.exe');

  const handlers = {
    info: () => ({ version: app.getVersion(), presets, recommended }),
    state: () => engine.state(),
    set: inOrder((ids, on) => engine.set([ids].flat().map(String), on === true)),
    undo: inOrder(ids => engine.undo(ids == null ? undefined : [ids].flat().map(String))),
    history: () => historyFile.read(),
    system: async () => {
      const info = { cpu: os.cpus()[0]?.model.trim(), ram: Math.round(os.totalmem() / 2 ** 30), gpu: [], screens: [], uptimeDays: os.uptime() / 86400 };
      try {
        for (const [k, v] of Object.entries(JSON.parse(await ps('system.ps1')))) {
          if (Array.isArray(v)) info[k] = v.filter(Boolean); else if (v !== null) info[k] = v;
        }
        info.complete = !!(info.cpu && info.gpu.length && info.sticks?.length && info.disk);
      } catch { /* PowerShell gesperrt: dann nur die Grunddaten */ }
      return { ...info, checks: checks(info) };
    },
    live,
    running: async () => JSON.parse(await ps('running.ps1', { CFZC_SELF: self })),
    closeProgram: inOrder(async name => JSON.parse(await ps('running.ps1', { CFZC_SELF: self, CFZC_CLOSE: String(name) }))),
    restartExplorer: inOrder(async () => { await ps('explorer.ps1'); }),
    autostart: async () => JSON.parse(await ps('autostart.ps1')),
    setAutostart: inOrder(async (name, on) => JSON.parse(await ps('autostart.ps1', { CFZC_NAME: String(name), CFZC_ON: on === true ? '1' : '0' }))),
    scanTemp: () => clean(tempDir(), { remove: false }),
    cleanTemp: inOrder(() => clean(tempDir(), { remove: true })),
    scanShaders: () => shaders(false),
    cleanShaders: inOrder(() => shaders(true)),
    restorePoint: inOrder(async () => { try { await ps('restorepoint.ps1', {}, 300000); return 'ok'; } catch (e) { return e.code === 2 ? 'declined' : 'error'; } }),
    care: inOrder(async task => { try { await ps('care.ps1', { CFZC_TASK: String(task) }, 180000); return 'ok'; } catch (e) { return e.code === 2 ? 'declined' : 'error'; } }),
    copy: text => clipboard.writeText(String(text).slice(0, 4000)),
    openSettings: what => {
      if (what === 'display') return shell.openExternal('ms-settings:display-advanced');
      if (what === 'graphics') return shell.openExternal('ms-settings:display-advancedgraphics');
      if (what === 'restore') return shell.openPath(path.join(SYS, 'SystemPropertiesProtection.exe'));
    },
    addGame: async () => {
      const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'EXE', extensions: ['exe'] }] });
      if (r.canceled) return null;
      const exe = r.filePaths[0];
      if (!allGames().includes(exe)) { games = [...games, exe]; gamesFile.write(games); }
      return handlers.set('game:' + exe, true);
    },
  };
  for (const [name, fn] of Object.entries(handlers)) ipcMain.handle(name, (_event, ...args) => fn(...args));
  createWindow();
  if (process.env.CFZC_SMOKE) smokeTest(handlers, process.env.CFZC_SMOKE);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start);
}
