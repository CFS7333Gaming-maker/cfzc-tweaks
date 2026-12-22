'use strict';
// Sprache, Zustand und Bausteine, die alle Seiten benutzen
const api = window.cfzc, $ = id => document.getElementById(id), main = $('main');
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* gilt dann bis zum Schliessen */ } } };

/* ---------- Sprache: L('Deutsch', 'English') ---------- */
let lang = store.get('lang') || (navigator.language.startsWith('de') ? 'de' : 'en');
const L = (de, en) => lang === 'de' ? de : en;
const T = pair => pair[lang === 'de' ? 0 : 1];
const num = (n, d = 0) => n.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });

const ICONS = {
  start: 'M4 17a8 8 0 1 1 16 0M12 17l4-5', apps: 'M3 12h4l3-7 4 14 3-7h4', perf: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1',
  net: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', services: 'M4 5h16v5H4zM4 14h16v5H4zM8 7.5h.01M8 16.5h.01',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  games: 'M8 8h8a5 5 0 0 1 5 5v1.5a2.5 2.5 0 0 1-4.6 1.4l-.9-1.4h-7l-.9 1.4A2.5 2.5 0 0 1 3 14.5V13a5 5 0 0 1 5-5zM8 10v3M6.5 11.5h3M16 11.5h.01',
  input: 'M12 3a5 5 0 0 1 5 5v8a5 5 0 0 1-10 0V8a5 5 0 0 1 5-5zM12 7v3', gaming: 'M13 3 5 14h6l-1 7 8-11h-6z',
  desktop: 'M3 5h18v11H3zM8 20h8M12 16v4', files: 'M3 6h6l2 2h10v11H3z', privacy: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4',
  care: 'M14 6a4 4 0 0 1 5-3l-2.5 2.5 2 2L21 5a4 4 0 0 1-5 5l-8 8a2 2 0 0 1-3-3l8-8z',
  history: 'M12 8v4l3 2M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4', test: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 13V9M9.5 2.5h5M18.5 6.5l1.5-1.5', share: 'M4 12v7h16v-7M12 15V4M8 8l4-4 4 4',
  find: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
};
const NAMES = {
  start: ['Übersicht', 'Overview'], gaming: ['Gaming', 'Gaming'], input: ['Maus & Tastatur', 'Mouse & keyboard'], desktop: ['Desktop', 'Desktop'],
  files: ['Explorer & Start', 'Explorer & startup'], privacy: ['Privat & werbefrei', 'Private & ad-free'],
  games: ['Spiele', 'Games'], perf: ['Leistung', 'Performance'], net: ['Web & Updates', 'Web & updates'], services: ['Dienste', 'Services'],
  apps: ['Programme', 'Programs'], care: ['Pflege', 'Care'], history: ['Verlauf', 'History'], share: ['Setup teilen', 'Share setup'], test: ['Testen', 'Test'],
};
const LEADS = {
  perf: ['Energie, Hintergrund und Tempo. Energie-Werte gelten für deinen aktuellen Energieplan, wenn der PC am Strom hängt.', 'Power, background and speed. Power values apply to your current power plan while plugged in.'],
  net: ['Ruhigere Leitung, Updates und Browser. Chrome und Edge zeigen danach „Von deiner Organisation verwaltet“. Das bist nur du.', 'A calmer connection, calmer updates and browsers. Chrome and Edge will then say “Managed by your organisation”. That is just you.'],
  services: ['Programme, die Windows im Hintergrund laufen lässt. Die meisten kosten wenig. Schalte nur aus, was du nicht brauchst.', 'Programs Windows keeps running in the background. Most cost very little. Only turn off what you do not need.'],
  gaming: ['Was beim Spielen Leistung frisst oder das Bild verzögert.', 'What eats performance or delays your picture.'],
  input: ['Damit Bewegungen und Tasten genau das machen, was du willst.', 'So your hands do exactly what you want.'],
  desktop: ['Mach Windows zu deinem.', 'Make Windows yours.'],
  files: ['Dateien schneller finden und sauber starten.', 'Find files faster and start clean.'],
  privacy: ['Weniger Werbung, weniger Daten an Microsoft.', 'Fewer ads, less data sent to Microsoft.'],
};
const GAIN = { load: ['Weniger Last', 'Less load'], ping: ['Ruhiger Ping', 'Steadier ping'], fix: ['Behebt Fehler', 'Fixes problems'], space: ['Mehr Platz', 'Frees space'], aim: ['Zielen', 'Aim'], calm: ['Mehr Ruhe', 'Fewer interruptions'], comfort: ['Komfort', 'Comfort'], fps: ['FPS', 'FPS'], fpsSmall: ['Wenig FPS', 'Small FPS gain'], delay: ['Delay', 'Delay'], smooth: ['Flüssiger', 'Smoother'], look: ['Aussehen', 'Looks'], start: ['Schneller Start', 'Faster start'], safe: ['Sicherheit', 'Safety'], private: ['Privatsphäre', 'Privacy'] };
let page = 'start', tweaks = [], presets = [], recommended = [], version = '', system = null, busy = false, query = '', autostart = null, temp = null, shader = null, running = null, history = null, appsTab = 'running', filter = 'all', shared = '';
const opened = new Set();
const pending = { explorer: false, relog: false, restart: false };

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'role') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(k => k != null));
  return e;
}
const SVG = 'http://www.w3.org/2000/svg';
function svgEl(parent, tag, attrs, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  parent?.append(e); return e;
}
function icon(name) { const s = svgEl(null, 'svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }); svgEl(s, 'path', { d: ICONS[name] }); return s; }

let toastTimer;
function toast(text, ms = 5000) {
  $('toast').textContent = text; $('toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}
// Antwort: 'yes', 'no' oder 'alt' (mittlerer Knopf)
function ask(title, text, yes, items = [], alt = '') {
  const d = $('ask'), [no, mid, ok] = d.querySelectorAll('button');
  d.querySelector('h2').textContent = title; d.querySelector('p').textContent = text;
  d.querySelector('ul').replaceChildren(...items.map(i => el('li', {}, i)));
  no.textContent = L('Abbrechen', 'Cancel'); ok.textContent = yes; mid.textContent = alt; mid.hidden = !alt;
  d.returnValue = 'no'; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue), { once: true }));
}
$('ask').querySelectorAll('button').forEach(b => b.addEventListener('click', () => $('ask').close(b.value)));

const size = b => b >= 1e9 ? num(b / 1e9, 1) + ' GB' : Math.round(b / 1e6) + ' MB';
const head = (title, lead) => [el('h1', {}, title), el('p', { className: 'lead' }, lead)];
const list = (...rows) => el('div', { className: 'list' }, ...rows);
const shield = () => el('span', { className: 'shield', title: L('Braucht Admin-Rechte. Windows fragt vorher.', 'Needs admin rights. Windows asks first.') }, icon('shield'), 'Admin');
const item = (title, text, side, tag, note) => el('div', { className: 'item' },
  el('div', {}, el('h2', {}, title, tag ? el('span', {}, tag) : null), text ? el('p', {}, text) : null, note ? el('p', { className: 'note' }, note) : null), side);
const toggle = (label, on, click, disabled) =>
  el('button', { className: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': label, onclick: click, disabled: !!disabled });

async function refresh() { tweaks = await api.state(); }
const put = t => { const i = tweaks.findIndex(x => x.id === t.id); if (i < 0) tweaks.push(t); else tweaks[i] = t; };
const own = () => tweaks.filter(t => t.cat !== 'games');
async function work(fn) {
  if (busy) return;
  busy = true; main.setAttribute('aria-busy', 'true');
  try { await fn(); } catch { await refresh().catch(() => {}); toast(L('Das hat nicht geklappt. Es wurde nichts verändert.', 'That did not work. Nothing was changed.')); }
  busy = false; main.removeAttribute('aria-busy');
  render(true);
}
const needs = t => { for (const k in pending) if (t[k]) pending[k] = true; };

/* ---------- Aendern ---------- */
// Vor der ersten Admin-Aenderung einmal einen Wiederherstellungspunkt anbieten
async function adminGate() {
  if (store.get('rp')) return true;
  const a = await ask(L('Erst ein Wiederherstellungspunkt?', 'Create a restore point first?'),
    L('Diese Option ändert Windows selbst. CFZC Tweaks merkt sich den alten Wert, ein Wiederherstellungspunkt schützt dich zusätzlich. Das dauert etwa eine Minute. Windows fragt danach um Erlaubnis.', 'This option changes Windows itself. CFZC Tweaks remembers the old value, and a restore point protects you even more. It takes about a minute. Windows will then ask for permission.'),
    L('Erstellen und weiter', 'Create and continue'), [], L('Ohne weiter', 'Continue without'));
  if (a === 'no') return false;
  if (a === 'yes' && !await makeRestorePoint()) return false;
  store.set('rp', '1'); return true;
}
async function makeRestorePoint() {
  if (busy) return false;
  busy = true; main.setAttribute('aria-busy', 'true');
  toast(L('Wiederherstellungspunkt wird erstellt. Das dauert etwa eine Minute …', 'Creating a restore point. This takes about a minute …'), 120000);
  const r = await api.restorePoint().catch(() => 'error');
  busy = false; main.removeAttribute('aria-busy');
  toast(r === 'ok' ? L('Wiederherstellungspunkt „CFZC Tweaks“ ist fertig.', 'Restore point “CFZC Tweaks” is ready.') : r === 'declined' ? L('Du hast die Windows-Abfrage abgelehnt.', 'You declined the Windows prompt.')
    : L('Das hat nicht geklappt. Du findest es im Startmenü unter „Wiederherstellungspunkt“.', 'That did not work. You find it in Start under “restore point”.'));
  return r === 'ok';
}
// Schaltet Optionen um und erklaert das Ergebnis. ids: eine oder mehrere
async function change(ids, on, text) {
  const list = [ids].flat().map(id => tweaks.find(t => t.id === id)).filter(Boolean);
  await work(async () => {
    const r = await api.set(list.map(t => t.id), on); r.tweaks.forEach(put);
    list.filter(t => !r.failed.includes(t.id)).forEach(needs); report(r, list.length, text);
  });
}
function report(r, total, text) {
  const n = r.failed.length;
  if (!n) toast(text);
  else if (r.declined) toast(n === total ? L('Du hast die Windows-Abfrage abgelehnt. Es wurde nichts verändert.', 'You declined the Windows prompt. Nothing was changed.') : L(`${total - n} von ${total} geändert. Für den Rest hast du die Windows-Abfrage abgelehnt.`, `${total - n} of ${total} changed. You declined the Windows prompt for the rest.`));
  else toast(total === 1 ? L('Windows hat das nicht zugelassen. Es wurde nichts verändert.', 'Windows did not allow that. Nothing was changed.') : L(`${total - n} von ${total} geändert. Den Rest hat Windows nicht zugelassen.`, `${total - n} of ${total} changed. Windows did not allow the rest.`));
}

function pendingBar() {
  const p = $('pending'); p.hidden = !Object.values(pending).some(Boolean);
  if (p.hidden) return;
  p.replaceChildren(...[el('p', {}, pending.explorer ? L('Einige Änderungen siehst du erst, wenn die Taskleiste neu startet.', 'Some changes show once the taskbar restarts.')
    : pending.restart ? L('Einige Änderungen gelten, sobald du den PC neu startest.', 'Some changes apply once you restart your PC.')
    : L('Einige Änderungen gelten ab der nächsten Anmeldung bei Windows.', 'Some changes apply the next time you sign in to Windows.')),
  pending.explorer ? el('button', { className: 'main', onclick: () => work(async () => { await api.restartExplorer(); pending.explorer = false; toast(L('Taskleiste neu gestartet.', 'Taskbar restarted.')); }) }, L('Taskleiste neu starten', 'Restart taskbar')) : null,
  el('button', { className: 'ghost', onclick: () => { for (const k in pending) pending[k] = false; pendingBar(); } }, L('Später', 'Later'))].filter(Boolean));
}

/* ---------- Tacho ---------- */
// Der ganze Bogen ist das Maximum, hell ist das, was du gerade nutzt
function dial(value, max, unit, cap, small) {
  const W = small ? 92 : 270, H = small ? 92 : 238, c = W / 2, R = small ? 40 : 124, N = small ? 31 : 61;
  const svg = svgEl(null, 'svg', { viewBox: `0 0 ${W} ${H}`, class: small ? 'dial mini' : 'dial', 'aria-hidden': 'true' });
  const lit = max ? Math.round(value / max * N) : 0, cy = small ? 48 : 135;
  for (let i = 0; i < N; i++) {
    const a = (-135 + i / (N - 1) * 270) * Math.PI / 180, r1 = small ? 31 : i % 10 ? 106 : 98;
    const t = svgEl(svg, 'line', { x1: c + Math.sin(a) * r1, y1: cy - Math.cos(a) * r1, x2: c + Math.sin(a) * R, y2: cy - Math.cos(a) * R, 'stroke-width': small ? 2.2 : 3.4, 'stroke-linecap': 'round',
      class: 't' + (i < lit ? ' lit' : '') + (i === lit - 1 ? ' end' : '') });
    if (i < lit) t.style.animationDelay = i * (small ? 18 : 14) + 'ms';
  }
  svgEl(svg, 'text', { x: c, y: small ? 55 : 150, 'text-anchor': 'middle', class: 'num' }, max ? String(value) : '…');
  if (unit) svgEl(svg, 'text', { x: c, y: 178, 'text-anchor': 'middle', class: 'unit' }, unit);
  if (cap) svgEl(svg, 'text', { x: c, y: small ? 86 : 224, 'text-anchor': 'middle', class: 'cap' }, cap);
  return svg;
}
