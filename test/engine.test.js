'use strict';
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const createEngine = require('../app/engine'), { tweaks, presets, recommended, game } = require('../app/tweaks');
const checks = require('../app/checks'), clean = require('../app/cleaner'), fakeWindows = require('./fake-windows');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cfzc-'));
const engine = (w, more = {}) => createEngine({ tweaks, run: w.run, elevate: w.elevate, sid: w.sid, backupFile: path.join(tmp(), 'b.json'), ...more });
const DX = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
const seed = { 'HKCU\\Control Panel\\Mouse|MouseSpeed': ['REG_SZ', '2'], [DX + '|DirectXUserGlobalSettings']: ['REG_SZ', 'VRROptimizeEnable=0;'] };
const ids = tweaks.map(t => t.id), get = (list, id) => list.find(t => t.id === id);

test('alles an, Neustart des Programms, alles zurueck: genau wie vorher, nur je eine Admin-Abfrage', async () => {
  const w = fakeWindows(tweaks, seed), before = w.snap(), o = { backupFile: path.join(tmp(), 'b.json') };
  const r = await engine(w, o).set(ids, true);
  assert.deepEqual([r.failed, r.declined, w.asks()], [[], false, 1]);
  assert.deepEqual((await engine(w, o).state()).filter(t => !t.on).map(t => t.id), []);
  assert.match(w.reg.get(DX + '|DirectXUserGlobalSettings')[1], /SwapEffectUpgradeEnable=1;.*VRROptimizeEnable=1;/);
  assert.equal(w.reg.get('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\NamingTemplates|ShortcutNameTemplate')[1], '"%s.lnk"');
  assert.deepEqual((await engine(w, o).undo()).failed, []);
  assert.equal(w.asks(), 2); assert.equal(w.snap(), before);
});
test('Binaere Werte: Windows-Taste sperren und wieder freigeben, eigene Belegung bleibt erhalten', async () => {
  const k = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Keyboard Layout|Scancode Map', w = fakeWindows(tweaks, { [k]: ['REG_BINARY', '0000000000000000020000001D003A0000000000'] }), before = w.snap(), e = engine(w);
  assert((await e.set('winkey', true)).tweaks[0].on); assert.match(w.reg.get(k)[1], /5BE000005CE0/); await e.undo(); assert.equal(w.snap(), before);
});
test('Mehrere Dienste: fehlt einer, werden nur die vorhandenen geaendert und keiner angelegt', async () => {
  const k = n => 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\' + n + '|Start', w = fakeWindows(tweaks), e = engine(w);
  w.reg.delete(k('UnistoreSvc')); const before = w.snap();
  const r = await e.set('s_contacts', true);
  assert(r.tweaks[0].on && !r.failed.length); assert(!w.reg.has(k('UnistoreSvc'))); assert.equal(w.reg.get(k('UserDataSvc'))[1], 4);
  await e.undo(); assert.equal(w.snap(), before);
  for (const n of ['PimIndexMaintenanceSvc', 'UserDataSvc']) w.reg.delete(k(n));
  assert((await e.state(['s_contacts']))[0].unavailable);
});
test('Admin abgelehnt: normale Optionen bleiben an, der Rest ist unveraendert', async () => {
  const w = fakeWindows(tweaks, {}, { decline: true }), e = engine(w), r = await e.set(['mouse', 'widgets', 's_maps'], true);
  assert(r.declined); assert.deepEqual(r.failed, ['widgets', 's_maps']);
  assert.deepEqual(r.tweaks.map(t => [t.id, t.on, t.changed]).sort(), [['mouse', true, true], ['s_maps', false, false], ['widgets', false, false]]);
});
test('Ein Admin-Wert ist gesperrt: nur diese Option scheitert und wird ganz zurueckgesetzt', async () => {
  const K = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge|BackgroundModeEnabled', w = fakeWindows(tweaks, {}, { blocked: [K] }), before = w.snap(), e = engine(w);
  assert.deepEqual((await e.set(['edgebg', 'widgets'], true)).failed, ['edgebg']);
  assert(!w.reg.has('HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge|StartupBoostEnabled'));
  await e.undo(); assert.equal(w.snap(), before);
});
test('Energie-Werte: jeder Plan hat seine eigene Sicherung', async () => {
  const w = fakeWindows(tweaks), before = w.snap(), e = engine(w);
  await e.set('usb', true); const r = await e.set('power', true);
  assert(get(r.tweaks, 'power').on && get(r.tweaks, 'pcie').on, 'Werte des neuen Plans kommen mit zurueck');
  await e.set('pcie', false); await e.undo(); assert.equal(w.snap(), before);
});
test('Fehlende Dienste und Energie-Werte sind nicht verfuegbar und werden nie angelegt', async () => {
  const w = fakeWindows(tweaks, {}, { noServices: true, noPower: ['intelgpu'] }), before = w.snap(), e = engine(w), s = await e.state();
  assert(get(s, 's_fax').unavailable && get(s, 'intelgpu').unavailable && !get(s, 'usb').unavailable);
  assert.deepEqual((await e.set(['s_fax', 'intelgpu'], true)).failed, ['s_fax', 'intelgpu']); assert.equal(w.snap(), before);
});
test('Verlauf und einzelnes Zuruecknehmen', async () => {
  const w = fakeWindows(tweaks, seed), before = w.snap(), log = [], e = engine(w, { log: x => log.push(x.id + ':' + x.action) });
  const s = get((await e.set('mouse', true)).tweaks, 'mouse'); assert(s.on && s.changed); assert.equal(s.details[0].now, '0');
  assert.equal((await e.undo(['mouse'])).tweaks[0].changed, false); assert.equal(w.snap(), before);
  await e.set('mouse', false); assert.deepEqual(log, ['mouse:on', 'mouse:undo']);
});
test('Fehler mittendrin: alter Zustand bleibt', async () => {
  const w = fakeWindows(tweaks, seed, { failAt: 2 }), before = w.snap(), r = await engine(w).set('mouse', true);
  assert.deepEqual(r.failed, ['mouse']); assert.equal(w.snap(), before); assert(!r.tweaks[0].changed);
});
test('Energieplan nicht uebernommen: Fehler', async () => {
  assert.deepEqual((await engine(fakeWindows(tweaks, {}, { stuck: true })).set('power', true)).failed, ['power']);
});
test('war schon an: aus und wieder zurueck', async () => {
  const w = fakeWindows(tweaks, { 'HKCU\\Software\\Microsoft\\GameBar|AutoGameModeEnabled': ['REG_DWORD', '1'] }), before = w.snap(), e = engine(w);
  assert.equal((await e.set('gamemode', false)).tweaks[0].on, false); await e.undo(); assert.equal(w.snap(), before);
});
test('Windows-Standard ohne Eintrag gilt als an, wo das stimmt', async () => {
  const s = await engine(fakeWindows(tweaks)).state();
  assert(get(s, 'gamemode').on && get(s, 'capture').on && !get(s, 'mouse').on);
});
test('Spiel: andere Optionen bleiben, unbekannte Pfade werden abgelehnt', async () => {
  const exe = 'C:\\Spiele\\Mein @Spiel.exe', k = DX + '|' + exe, w = fakeWindows(tweaks, { [k]: ['REG_SZ', 'AutoHDREnable=1;GpuPreference=0;'] });
  const e = engine(w, { extra: () => [game(exe)] });
  await e.set('game:' + exe, true); assert.equal(w.reg.get(k)[1], 'AutoHDREnable=1;GpuPreference=2;');
  await e.undo(); assert.equal(w.reg.get(k)[1], 'AutoHDREnable=1;GpuPreference=0;');
  await assert.rejects(e.set('game:C:\\x.exe', true));
});
test('Temp: nur alte Dateien, keine Links', async () => {
  const d = tmp(), out = tmp(), now = Date.now() + 2 * 864e5;
  fs.writeFileSync(path.join(d, 'alt'), 'x'); fs.writeFileSync(path.join(out, 'wichtig'), 'x'); fs.symlinkSync(out, path.join(d, 'link'));
  assert.equal((await clean(d, { remove: true })).files, 0);
  assert.equal((await clean(d, { remove: true, now })).files, 1);
  assert(fs.existsSync(path.join(out, 'wichtig')));
});
test('PC-Check', () => {
  const now = Date.parse('2026-12-22'), stick = { rated: 3200, now: 3200 };
  assert.deepEqual(checks({ ram: 16, uptimeDays: 1, gpu: [{ name: 'X', driver: '2026-11-01' }], sticks: [stick, stick], disk: { size: 1e12, free: 5e11 }, media: 'SSD', hags: 2 }, now), []);
  assert.equal(checks({ ram: 16, uptimeDays: 9, gpu: [{ name: 'X', driver: '2025-11-01' }, { name: 'Y' }], sticks: [{ rated: 6000, now: 4800 }], disk: { size: 5e11, free: 1e10 }, media: 'HDD', hags: 1 }, now).length, 8);
  assert.deepEqual(checks({}), []);
});
test('Liste ist sauber: zwei Sprachen, keine doppelten ids oder Werte, Sicherheit bleibt an', () => {
  assert.equal(new Set(ids).size, ids.length); assert(ids.length >= 160);
  const seen = new Set();
  for (const t of tweaks) {
    for (const p of [t.name, t.text, t.note].filter(Boolean)) assert(p.length === 2 && p.every(x => x.length > 1), t.id);
    assert(/^\w+$/.test(t.id), t.id);
    for (const r of t.reg || []) {
      const k = (r.key || r.id) + '|' + (r.option || r.name); assert(!seen.has(k), 'doppelt: ' + k); seen.add(k);
      assert(r.pcfg || /^(HKCU|HKLM)\\/.test(r.key), t.id);
      // Diese Bereiche sind tabu
      assert(!/Windows Defender|DeviceGuard|SmartScreen|EnableLUA|WindowsFirewall|\\Services\\(WinDefend|wuauserv|WpcMonSvc|mpssvc|wscsvc)|NoAutoUpdate/i.test(k), 'Sicherheit: ' + k);
    }
  }
  for (const p of presets) { assert(p.ids.length >= 20 && new Set(p.ids).size === p.ids.length, p.id); for (const id of p.ids) assert(ids.includes(id), id); }
  assert.equal(new Set(recommended).size, recommended.length); for (const id of recommended) assert(ids.includes(id), id);
  for (const c of new Set(tweaks.map(t => t.cat))) assert(tweaks.filter(t => t.cat === c).length >= 20, 'weniger als 20: ' + c), assert(tweaks.some(t => t.cat === c && recommended.includes(t.id)), c);
});
// Laeuft nur auf echtem Windows mit Admin-Rechten, zum Beispiel bei GitHub Actions
test('echtes Windows: alles an, alles zurueck', { skip: process.platform !== 'win32' || !process.env.CI, timeout: 300000 }, async () => {
  const { run } = require('../app/run');
  const elevate = async text => { const f = path.join(tmp(), 'x.reg'); fs.writeFileSync(f, '\ufeff' + text, 'utf16le'); await run('reg.exe', ['import', f]); };
  const sid = async () => (await run('whoami.exe', ['/user', '/fo', 'csv', '/nh'])).match(/S-1-5-[\d-]+/)[0];
  const e = engine({ run, elevate, sid });
  const show = async () => JSON.stringify((await e.state()).map(t => [t.id, t.on, t.changed, t.unavailable, t.details.map(d => d.now)]));
  const before = await show(), usable = (await e.state()).filter(t => !t.unavailable).map(t => t.id), r = await e.set(usable, true);
  console.log(`${usable.length} von ${ids.length} verfuegbar, nicht geklappt: ${r.failed.join(', ') || 'keine'}`);
  assert(r.failed.length <= 3, r.failed.join(', '));
  assert.deepEqual((await e.undo()).failed, []); assert.equal(await show(), before);
});
