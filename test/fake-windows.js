'use strict';
// Nachgebautes Windows fuer Tests: Registry, Energieplaene und Admin-Abfrage
const BAL = '381b4222-f694-41f0-9685-ff5bb260df2e', HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', SID = 'S-1-5-21-1-2-3-1001';
module.exports = function fakeWindows(tweaks, start = {}, opts = {}) {
  const reg = new Map(Object.entries(start)); let active = BAL, writes = 0, asks = 0;
  // Dienste gibt es schon, alles andere fehlt am Anfang
  for (const t of tweaks) for (const r of t.reg || []) if (r.must && !opts.noServices) reg.set(r.key + '|' + r.name, ['REG_DWORD', String(r.off)]);
  const plans = {}; for (const p of [BAL, HIGH]) { plans[p] = new Map(); for (const t of tweaks) for (const r of t.reg || []) if (r.pcfg && !(opts.noPower || []).includes(t.id)) plans[p].set(r.id, { sub: r.sub, v: p === HIGH ? r.on : r.off }); }
  const show = ([t, d]) => t === 'REG_DWORD' ? '0x' + (+d).toString(16) : d;
  const run = async (exe, a) => {
    if (exe === 'powercfg.exe') {
      if (a[0] === '/getactivescheme') return `GUID des Energieschemas: ${active}  (Ausbalanciert)\r\n`;
      if (a[0] === '/setactive') { if (!opts.stuck) active = a[1]; return ''; }
      if (a[0] === '/setacvalueindex') { plans[a[1]].get(a[3]).v = +a[4]; return ''; }
      let out = `GUID des Energieschemas: ${a[1]}  (Ausbalanciert)\r\n`;
      for (const [id, { sub, v }] of plans[a[1]]) if (!a[2] || a[2] === sub) out += `  GUID der Untergruppe: ${sub}  (X)\r\n    GUID der Energieeinstellung: ${id}  (Y)\r\n      Minimal moegliche Einstellung: 0x00000000\r\n      Maximal moegliche Einstellung: 0x00000064\r\n      Einheiten: %\r\n    Aktueller Index der Wechselstromeinstellung: 0x${v.toString(16).padStart(8, '0')}\r\n    Aktueller Index der Gleichstromeinstellung: 0x00000063\r\n\r\n`;
      return out;
    }
    if (!a.includes('/v')) {
      const mine = [...reg.keys()].filter(k => k === a[1] || k.startsWith(a[1] + '|') || k.startsWith(a[1] + '\\'));
      if (a[0] === 'query') {
        if (!mine.length) throw Object.assign(new Error(), { code: 1 });
        return `\r\n${a[1]}\r\n` + mine.filter(k => k.startsWith(a[1] + '|')).map(k => `    ${k.split('|')[1]}    ${reg.get(k)[0]}    ${show(reg.get(k))}\r\n`).join('') + `\r\n${a[1]}\\Unterordner\r\n`;
      }
      if (a[0] === 'add') reg.set(a[1], ['REG_SZ', a[4]]); else mine.forEach(k => reg.delete(k));
      return '';
    }
    const id = a[1] + '|' + a[3];
    if (a[0] === 'query') { if (!reg.has(id)) throw Object.assign(new Error(), { code: 1 }); return `\r\n${a[1]}\r\n    ${a[3]}    ${reg.get(id)[0]}    ${show(reg.get(id))}\r\n\r\n`; }
    if (/^HKLM|\\Policies\\/.test(a[1])) throw Object.assign(new Error('Zugriff verweigert'), { code: 1 });
    if (++writes === opts.failAt) throw new Error('kaputt');
    if (a[0] === 'add') reg.set(id, [a[5], a[7]]); else reg.delete(id);
    return '';
  };
  const elevate = async text => {
    asks++;
    if (opts.decline) throw Object.assign(new Error('nein'), { code: 'DECLINED' });
    let key = null; const lines = text.split('\r\n');
    if (lines[0] !== 'Windows Registry Editor Version 5.00') throw new Error('Kopfzeile fehlt');
    for (const line of lines.slice(1)) {
      const k = line.match(/^\[(.+)\]$/), v = line.match(/^"((?:[^"\\]|\\.)*)"=(.+)$/);
      if (k) key = k[1].replace('HKEY_LOCAL_MACHINE', 'HKLM').replace('HKEY_USERS\\' + SID, 'HKCU');
      else if (v) {
        const id = key + '|' + v[1].replace(/\\(.)/g, '$1');
        if ((opts.blocked || []).includes(id)) continue;
        if (v[2] === '-') reg.delete(id);
        else if (v[2].startsWith('hex:')) reg.set(id, ['REG_BINARY', v[2].slice(4).replace(/,/g, '').toUpperCase()]);
        else if (v[2].startsWith('dword:')) reg.set(id, ['REG_DWORD', String(parseInt(v[2].slice(6), 16))]);
        else reg.set(id, ['REG_SZ', v[2].slice(1, -1).replace(/\\(.)/g, '$1')]);
      } else if (line) throw new Error('Unlesbare Zeile: ' + line);
    }
  };
  const snap = () => JSON.stringify([[...reg].sort(), active, Object.values(plans).map(p => [...p].map(([k, x]) => [k, x.v]))]);
  return { reg, run, elevate, sid: async () => SID, snap, asks: () => asks, setPlan: p => { active = p; }, BAL, HIGH };
};
