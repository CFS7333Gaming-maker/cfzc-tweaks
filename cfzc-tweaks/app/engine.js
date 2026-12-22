'use strict';
// Liest, setzt und sichert die Tweaks. Vor der ersten Aenderung kommt der
// alte Wert in backup.json, erst danach wird geschrieben.
const fs = require('fs');
const path = require('path');

const GUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
const BALANCED = '381b4222-f694-41f0-9685-ff5bb260df2e';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// "A=1;B=0;" -> eine Option lesen oder setzen, der Rest bleibt stehen
function getOption(text, name) {
  const hit = (text || '').split(';').find(p => p.split('=')[0] === name);
  return hit === undefined ? null : hit.slice(name.length + 1);
}
function setOption(text, name, value) {
  const rest = (text || '').split(';').filter(p => p && p.split('=')[0] !== name);
  if (value !== null) rest.push(name + '=' + value);
  return rest.length ? rest.join(';') + ';' : null;
}
const parse = (type, data) => type === 'REG_DWORD' ? parseInt(data, 16) : type === 'REG_BINARY' ? (data || '').trim().toUpperCase() : (data || '').trim();


/* ---------- Admin-Aenderungen als .reg-Text ---------- */
// Windows importiert die Datei nach einer einzigen Abfrage. sid ist noetig, damit
// die Werte auch dann beim richtigen Benutzer landen, wenn ein anderer zustimmt.
const esc = v => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
function regValue(type, v) {
  if (type === 'REG_DWORD') return 'dword:' + (v >>> 0).toString(16).padStart(8, '0');
  if (type === 'REG_BINARY') return 'hex:' + (v.toLowerCase().match(/../g) || []).join(',');
  return `"${esc(v)}"`;
}
function regText(jobs, sid) {
  const lines = ['Windows Registry Editor Version 5.00', ''];
  for (const { t, values } of jobs) t.reg.forEach((r, i) => {
    const v = values[i];
    if (r.option || r.tree) throw new Error('Nicht als Admin-Wert moeglich');
    if (r.must && v === null) return;   // diesen Dienst gibt es hier nicht: nichts anlegen, nichts loeschen
    lines.push(`[${r.key.replace(/^HKLM/, 'HKEY_LOCAL_MACHINE').replace(/^HKCU/, 'HKEY_USERS\\' + sid)}]`,
      `"${esc(r.name)}"=${v === null ? '-' : regValue(r.type, v)}`, '');
  });
  return lines.join('\r\n');
}

/* ---------- powercfg ---------- */
// Die Ausgabe ist je nach Windows-Sprache anders. Sicher sind nur die GUIDs und dass die
// letzten zwei Hex-Zahlen eines Blocks "am Netz" und "Akku" sind.
function parsePower(out) {
  const values = new Map(); let id = null, hex = [];
  const close = () => { if (id && hex.length >= 2) values.set(id, parseInt(hex[hex.length - 2], 16)); };
  for (const line of out.split(/\r?\n/)) {
    const g = line.match(GUID);
    if (g) { close(); id = g[0].toLowerCase(); hex = []; }
    else { const h = line.match(/0x[0-9a-f]+\s*$/i); if (h) hex.push(h[0].trim()); }
  }
  close();
  return values;
}

module.exports = function createEngine({ tweaks, run, backupFile, after = async () => {}, extra = () => [], log = () => {}, elevate = async () => { throw new Error('Kein Admin-Zugang'); }, sid = async () => '' }) {
  let backup = {};
  // Eine kaputte Sicherung wird nie still ueberschrieben, sondern gemeldet
  if (fs.existsSync(backupFile)) backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  // Neue Versionen koennen eine Option um Werte erweitern: die gab es damals noch nicht
  for (const t of tweaks) if (Array.isArray(backup[t.id])) while (backup[t.id].length < t.reg.length) backup[t.id].push(null);
  const save = () => {
    fs.mkdirSync(path.dirname(backupFile), { recursive: true });
    fs.writeFileSync(backupFile + '.tmp', JSON.stringify(backup, null, 2));
    fs.renameSync(backupFile + '.tmp', backupFile);
  };

  /* ---------- Lesen ---------- */
  // reg.exe endet mit Code 1, wenn es den Schluessel oder Wert nicht gibt
  const query = async args => {
    try { return await run('reg.exe', ['query', ...args]); }
    catch (e) { if (e.code === 1) return null; throw e; }
  };
  async function readRaw(r) {
    if (r.tree) return await query([r.key]) === null ? null : 'da';
    for (const line of (await query([r.key, '/v', r.name]) || '').split(/\r?\n/)) {
      const m = line.match(/^\s+.+?\s+(REG_\w+)(?:\s+(.*))?$/);
      if (m) return parse(m[1], m[2]);
    }
    return null;
  }
  async function readPower(r, plan) {
    try { return parsePower(await run('powercfg.exe', ['/qh', plan, r.sub])).get(r.id) ?? null; } catch { return null; }
  }
  const read = async (r, plan) => r.pcfg ? readPower(r, plan) : r.option ? getOption(await readRaw(r), r.option) : readRaw(r);
  async function activePlan() {
    const m = (await run('powercfg.exe', ['/getactivescheme'])).match(GUID);
    if (!m) throw new Error('Energieplan nicht lesbar');
    return m[0].toLowerCase();
  }
  // Fuer den Start: jeder Schluessel und der ganze Energieplan werden nur einmal gelesen
  async function snapshot(list) {
    const keys = [...new Set(list.flatMap(t => (t.reg || []).filter(r => r.key).map(r => r.key)))], all = new Map();
    const plan = await activePlan().catch(() => null);
    const power = plan ? await run('powercfg.exe', ['/qh', plan]).then(parsePower, () => new Map()) : new Map();
    let next = 0;
    const worker = async () => {
      while (next < keys.length) {
        const key = keys[next++], out = await query([key]);
        if (out === null) continue;
        const values = new Map();
        for (const line of out.split(/\r?\n/)) {
          const m = line.match(/^ {4}(.+?) {4}(REG_\w+)(?: {4}(.*))?$/);
          if (m) values.set(m[1].toLowerCase(), parse(m[2], m[3]));
        }
        all.set(key, values);
      }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    const value = r => {
      if (r.pcfg) return power.get(r.id) ?? null;
      if (r.tree) return all.has(r.key) ? 'da' : null;
      const v = all.get(r.key)?.get(r.name.toLowerCase()) ?? null;
      return r.option ? getOption(v, r.option) : v;
    };
    return { plan, now: t => t.power ? plan : t.reg.map(value) };
  }

  /* ---------- Schreiben ---------- */
  async function write(r, value, plan) {
    if (r.pcfg) {
      await run('powercfg.exe', ['/setacvalueindex', plan, r.sub, r.id, String(value)]);
      if (plan === await activePlan()) await run('powercfg.exe', ['/setactive', plan]);   // sofort uebernehmen
      return;
    }
    if (r.tree) {
      if (value !== null) await run('reg.exe', ['add', r.key, '/ve', '/d', '', '/f']);
      else if (await readRaw(r) !== null) await run('reg.exe', ['delete', r.tree, '/f']);
      return;
    }
    if (r.option) value = setOption(await readRaw(r), r.option, value);
    if (value !== null) await run('reg.exe', ['add', r.key, '/v', r.name, '/t', r.type, '/d', String(value), '/f']);
    else if (await readRaw(r) !== null) await run('reg.exe', ['delete', r.key, '/v', r.name, '/f']);
  }
  async function writeAll(t, values, plan) {
    if (t.power) await run('powercfg.exe', ['/setactive', values]);
    else for (let i = 0; i < t.reg.length; i++) await write(t.reg[i], values[i], plan);
  }

  /* ---------- Zustand ---------- */
  const all = () => [...tweaks, ...extra()];
  const find = id => {
    const t = all().find(x => x.id === id);
    if (!t) throw new Error('Unbekannter Tweak');
    return t;
  };
  // Energie-Werte gehoeren zu einem Plan, darum hat jeder Plan seine eigene Sicherung
  const inPlan = t => !!t.reg?.[0]?.pcfg;
  const planOf = async t => inPlan(t) ? activePlan() : null;
  const keyOf = (t, plan) => inPlan(t) ? `${t.id}@${plan}` : t.id;
  const current = (t, plan) => t.power ? activePlan() : Promise.all(t.reg.map(r => read(r, plan)));
  const matches = (t, now) => t.power ? now === t.power
    : t.reg.every((r, i) => (r.must && now[i] === null) || (now[i] === null && r.missing !== undefined ? r.missing : now[i]) === r.on);
  // Bei mehreren Diensten reicht einer, den es auf diesem PC gibt
  const missing = (t, now) => now === undefined || (!t.power && (t.reg.some((r, i) => r.pcfg && now[i] === null) || (t.reg[0].must && now.every(v => v === null))));
  function describe(t, now, plan) {
    const gone = missing(t, now);
    return {
      id: t.id, cat: t.cat, gain: t.gain, name: t.name, text: t.text, note: t.note, admin: !!t.admin,
      relog: !!t.relog, explorer: !!t.explorer, restart: !!t.restart,
      changed: keyOf(t, plan) in backup, unavailable: gone, on: !gone && matches(t, now),
      details: t.power ? [{ key: 'powercfg /getactivescheme', name: '', now: now ?? null, on: t.power }]
        : t.reg.map((r, i) => ({ key: r.pcfg ? 'powercfg ' + r.sub : r.key, name: r.pcfg ? r.id : r.tree ? '' : r.option || r.name, now: now?.[i] ?? null, on: r.tree ? '' : r.on })),
    };
  }
  async function state(ids) {
    const list = all().filter(t => !ids || ids.includes(t.id)), games = list.filter(t => t.cat === 'games');
    const snap = await snapshot(list.filter(t => t.cat !== 'games'));
    return Promise.all(list.map(async t => {
      try { return describe(t, games.includes(t) ? await current(t) : snap.now(t), snap.plan); } catch { return describe(t, undefined, snap.plan); }
    }));
  }

  /* ---------- Aendern ---------- */
  // jobs: [{ t, plan, values, action }]. Nach jeder Aenderung wird nachgelesen. Hat Windows
  // etwas nicht uebernommen, kommt der Stand von vorher zurueck.
  async function changeAll(jobs) {
    const failed = []; let declined = false;
    const begin = async j => {
      j.before = await current(j.t, j.plan); j.key = keyOf(j.t, j.plan);
      j.fresh = !(j.key in backup);
      if (j.fresh) backup[j.key] = j.before;
    };
    const done = async j => {
      if (same(backup[j.key], j.values)) delete backup[j.key];
      save(); log({ id: j.t.id, name: j.t.name, action: j.action });
      await after(j.t.after);
    };
    const fail = (j, error) => { if (j.fresh) { delete backup[j.key]; save(); } failed.push({ id: j.t.id, error: error?.message || '' }); };

    for (const j of jobs.filter(x => !x.t.admin)) {
      try {
        await begin(j); save();
        await writeAll(j.t, j.values, j.plan);
        if (!same(await current(j.t, j.plan), j.values)) throw new Error('Windows hat die Änderung nicht übernommen');
      } catch (e) {
        if (j.before !== undefined) await writeAll(j.t, j.before, j.plan).catch(() => {});
        fail(j, e); continue;
      }
      await done(j);
    }

    const admin = jobs.filter(x => x.t.admin);
    if (admin.length) {
      for (const j of admin) await begin(j);
      save();
      const user = await sid();
      try { await elevate(regText(admin, user)); } catch (e) { declined = e.code === 'DECLINED'; }
      const repair = [];
      for (const j of admin) {
        const now = await current(j.t, j.plan);
        if (same(now, j.values)) { await done(j); continue; }
        if (!same(now, j.before)) repair.push({ t: j.t, values: j.before });
        fail(j);
      }
      if (repair.length) await elevate(regText(repair, user)).catch(() => {});
    }
    return { failed: failed.map(f => f.id), declined };
  }

  async function plan(id, on) {
    const t = find(id), p = await planOf(t), now = await current(t, p);
    if (missing(t, now)) throw new Error('Nicht verfügbar');
    if (matches(t, now) === on) return null;
    const old = backup[keyOf(t, p)];
    const there = (r, i) => !(r.must && now[i] === null);
    const values = on ? t.power || t.reg.map((r, i) => there(r, i) ? r.on : null)
      : old !== undefined && !matches(t, old) ? old : t.power ? BALANCED : t.reg.map((r, i) => there(r, i) ? r.off : null);
    return { t, plan: p, values, action: on ? 'on' : 'off' };
  }
  // Mehrere auf einmal, damit Windows nur einmal fragt. Der Energieplan kommt zuerst,
  // weil die anderen Energie-Werte in den aktiven Plan gehoeren.
  async function set(ids, on) {
    ids = [ids].flat();
    const first = ids.filter(id => find(id).power), rest = ids.filter(id => !find(id).power), out = { failed: [], declined: false };
    for (const group of [first, rest]) {
      const jobs = [];
      for (const id of group) try { const j = await plan(id, on); if (j) jobs.push(j); } catch { out.failed.push(id); }
      if (!jobs.length) continue;
      const r = await changeAll(jobs);
      out.failed.push(...r.failed); out.declined ||= r.declined;
    }
    return { ...out, tweaks: await state(inPlanNow(ids)) };
  }
  // Wechselt der Energieplan, aendern sich auch alle Werte, die in ihm liegen
  const inPlanNow = ids => ids.some(id => find(id).power) ? [...ids, ...tweaks.filter(inPlan).map(t => t.id)] : ids;

  // Ohne ids: alles, was dieses Programm je geaendert hat
  async function undo(ids) {
    const jobs = [], lost = [];
    for (const key of Object.keys(backup)) {
      const m = key.match(/^(\w+)@([0-9a-f-]{36})$/), id = m ? m[1] : key;
      if (ids && !ids.includes(id)) continue;
      try { jobs.push({ t: find(id), plan: m ? m[2] : null, values: backup[key], action: 'undo' }); } catch { lost.push(id); }
    }
    jobs.sort((a, b) => !!a.t.power - !!b.t.power);   // Plan zuletzt zurueckstellen
    const r = await changeAll(jobs);
    return { failed: [...lost, ...r.failed], declined: r.declined, tweaks: await state(ids && inPlanNow(ids)) };
  }
  return { state, set, undo };
};
Object.assign(module.exports, { getOption, setOption, regText, parsePower });
