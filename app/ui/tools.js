'use strict';
// Werkzeuge: Laeuft gerade, Verlauf, Teilen, Autostart, Aufraeumen

/* ---------- Live-Kurven ---------- */
const POINTS = 60, series = { cpu: [], ram: [] };
let liveBox = null;
function livePanel() {
  if (liveBox) return liveBox;
  const one = key => { const svg = svgEl(null, 'svg', { viewBox: `0 0 ${POINTS - 1} 40`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    svgEl(svg, 'path', { class: 'fill' }); svgEl(svg, 'path', { class: 'line' });
    return el('div', { className: 'live', 'data-live': key }, el('p', {}, el('span'), el('b')), svg); };
  return liveBox = el('section', { className: 'lives' }, one('cpu'), one('ram'));
}
async function liveTick() {
  if (page !== 'apps' || appsTab !== 'running' || query || document.hidden) return;
  const v = await api.live().catch(() => null);
  if (!v || !liveBox) return;
  if (v.cpu !== null) series.cpu.push(v.cpu);
  series.ram.push(100 * v.used / v.total);
  for (const key of ['cpu', 'ram']) {
    const d = series[key]; if (d.length > POINTS) d.shift();
    if (!d.length) continue;
    const box = liveBox.querySelector(`[data-live=${key}]`), x0 = POINTS - d.length;
    const line = d.map((y, i) => `${i ? 'L' : 'M'}${x0 + i} ${(39 - y * 0.38).toFixed(2)}`).join('');
    box.querySelector('.line').setAttribute('d', line); box.querySelector('.fill').setAttribute('d', `${line}L${POINTS - 1} 40L${x0} 40Z`);
    box.querySelector('span').textContent = key === 'cpu' ? L('Prozessor', 'Processor') : L(`RAM, ${size(v.used)} von ${size(v.total)}`, `RAM, ${size(v.used)} of ${size(v.total)}`);
    box.querySelector('b').textContent = Math.round(d[d.length - 1]) + ' %';
  }
}
setInterval(liveTick, 1000);

/* ---------- Verlauf ---------- */
function historyPage() {
  if (!history) api.history().then(h => { history = h; }, () => { history = []; }).then(() => page === 'history' && !query && render(true));
  const lead = head(T(NAMES.history), L('Alles, was dieses Programm geändert hat. Das Neueste steht oben.', 'Everything this app has changed, newest first.'));
  if (!history) return lead;
  if (!history.length) return [...lead, el('p', { className: 'lead' }, L('Noch nichts geändert.', 'Nothing changed yet.'))];
  const WORD = { on: L('Eingeschaltet', 'Turned on'), off: L('Ausgeschaltet', 'Turned off'), undo: L('Zurückgesetzt', 'Undone') };
  const day = t => new Date(t).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }), time = t => new Date(t).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  const seen = new Set(), days = new Map();
  for (const h of history) {
    const t = tweaks.find(x => x.id === h.id), newest = !seen.has(h.id); seen.add(h.id);
    const name = h.id.startsWith('game:') && /javaw\.exe$/i.test(h.id) ? 'Minecraft Java' : T(h.name);
    const e = item(name, `${WORD[h.action] || ''}, ${time(h.time)}`, newest && t?.changed ? el('button', { className: 'ghost', 'aria-label': `${name}: ${L('rückgängig machen', 'undo')}`, onclick: () => work(async () => {
      const u = await api.undo(h.id); u.tweaks.forEach(put); history = null; if (!u.failed.length) needs(t); report(u, 1, L(`„${name}“ hat wieder den alten Wert.`, `“${name}” is back to its old value.`));
    }) }, L('Rückgängig', 'Undo')) : null);
    const d = day(h.time); if (!days.has(d)) days.set(d, []); days.get(d).push(e);
  }
  return [...lead, ...[...days].flatMap(([d, rows]) => [el('h2', { className: 'day' }, d), list(...rows)])];
}

/* ---------- Setup teilen ---------- */
// Der Code ist lesbar: CFZC:mouse.sticky.dark
const readCode = text => { const m = text.trim().match(/^CFZC:([a-z.]{1,2000})$/i); return m ? [...new Set(m[1].toLowerCase().split('.').filter(Boolean))] : null; };
function sharePage() {
  const on = own().filter(t => t.on), code = 'CFZC:' + on.map(t => t.id).join('.');
  const ids = readCode(shared), known = ids?.map(id => own().find(t => t.id === id)).filter(Boolean) || [], off = known.filter(t => !t.on && !t.unavailable);
  const box = el('textarea', { id: 'code', rows: 3, spellcheck: false, value: shared, placeholder: 'CFZC:…', 'aria-label': L('Code von einem Freund', 'Code from a friend'), oninput: e => { shared = e.target.value; const p = e.target.selectionStart; render(true); $('code').focus(); $('code').setSelectionRange(p, p); } });
  const unknown = ids ? ids.length - known.length : 0;
  return [...head(T(NAMES.share), L('Schick dein Setup an Freunde oder übernimm eins. Im Code stehen nur die Namen der Optionen, nichts über dich oder deinen PC.', 'Send your setup to friends or use theirs. The code only holds the names of the options, nothing about you or your PC.')),
    el('section', { className: 'plate' }, el('h2', {}, L(`Dein Setup: ${on.length} Optionen`, `Your setup: ${on.length} options`)), el('code', {}, on.length ? code : '–'),
      on.length ? el('button', { className: 'main', onclick: () => api.copy(code).then(() => toast(L('Code kopiert.', 'Code copied.'))) }, L('Code kopieren', 'Copy code')) : null),
    el('section', { className: 'plate' }, el('h2', {}, L('Setup übernehmen', 'Use a setup')), box,
      el('p', {}, !shared.trim() ? L('Füg hier einen Code ein. Du siehst erst, was sich ändert.', 'Paste a code here. You will see what changes first.')
        : !ids ? L('Das ist kein gültiger Code. Er beginnt mit CFZC: und besteht nur aus Buchstaben und Punkten.', 'That is not a valid code. It starts with CFZC: and only has letters and dots.')
        : L(`${known.length} Optionen erkannt, ${off.length} davon sind bei dir noch aus.`, `${known.length} options recognised, ${off.length} of them are still off for you.`) + (unknown ? L(` ${unknown} kennt diese Version nicht.`, ` ${unknown} are unknown to this version.`) : '')),
      off.length ? el('button', { className: 'main', onclick: () => usePreset({ name: ['Setup vom Code', 'Setup from code'] }, off) }, L('Änderungen ansehen', 'Review changes')) : null)];
}

/* ---------- Programme ---------- */
const appsHead = lead => [el('div', { className: 'top' }, el('div', {}, ...head(T(NAMES.apps), lead)),
  el('div', { className: 'seg', role: 'group', 'aria-label': T(NAMES.apps) }, ...[['running', L('Läuft gerade', 'Running now')], ['autostart', L('Autostart', 'Startup')]].map(([k, n]) =>
    el('button', { 'aria-pressed': String(appsTab === k), onclick: () => { appsTab = k; running = autostart = null; render(); liveTick(); } }, n))))];
const appsPage = () => appsTab === 'running' ? runningPage() : autostartPage();
function runningPage() {
  if (!running) api.running().then(r => { running = r; }, () => { running = 'x'; }).then(() => page === 'apps' && !query && render(true));
  const body = !running ? el('p', { className: 'lead' }, L('Messe zwei Sekunden lang …', 'Measuring for two seconds …')) : running === 'x' ? el('p', { className: 'lead' }, L('Das ließ sich nicht messen. Schau in den Task-Manager (Strg + Shift + Esc).', 'Could not measure. Try Task Manager (Ctrl + Shift + Esc).'))
    : list(...running.map(r => item(r.label, L(`${num(r.cpu, 1)} % Prozessor, ${size(r.ram)} RAM`, `${num(r.cpu, 1)}% processor, ${size(r.ram)} RAM`), r.canClose ? el('button', { className: 'ghost', 'aria-label': `${r.label}: ${L('schließen', 'close')}`, onclick: () => work(async () => {
      running = await api.closeProgram(r.name);
      toast(running.some(x => x.name === r.name) ? L(`${r.label} läuft noch. Vielleicht will es erst speichern.`, `${r.label} is still running. It may want to save first.`) : L(`${r.label} ist zu.`, `${r.label} is closed.`));
    }) }, L('Schließen', 'Close')) : null)));
  return [...appsHead(L('Diese Programme benutzen am meisten Leistung. Schließ vor dem Spielen, was du nicht brauchst.', 'These programs use the most power. Close what you do not need before you play.')), livePanel(), body,
    running ? el('button', { className: 'ghost add', onclick: () => { running = null; render(true); } }, L('Neu messen', 'Measure again')) : null];
}

function autostartPage() {
  if (!autostart) api.autostart().then(a => { autostart = a; }, () => { autostart = 'x'; }).then(() => page === 'apps' && !query && render(true));
  const say = t => el('p', { className: 'lead' }, t);
  const body = !autostart ? say(L('Lese Autostart …', 'Reading startup apps …')) : autostart === 'x' ? say(L('Der Autostart lässt sich nicht lesen. Du findest ihn auch im Task-Manager.', 'Could not read startup apps. You also find them in Task Manager.'))
    : !autostart.length ? say(L('Hier startet nichts automatisch mit. Alles gut.', 'Nothing starts by itself. All good.'))
    : list(...autostart.map(a => { const e = item(a.name, a.command, toggle(a.name, a.on, () => work(async () => { autostart = await api.setAutostart(a.name, !a.on); toast(a.on ? L(`${a.name} startet nicht mehr mit Windows.`, `${a.name} no longer starts with Windows.`) : L(`${a.name} startet wieder mit Windows.`, `${a.name} starts with Windows again.`)); }))); e.querySelector('p').className = 'path'; return e; }));
  return [...appsHead(L('Diese Programme starten mit Windows. Ausschalten löscht nichts, du kannst sie weiter normal öffnen.', 'These programs start with Windows. Turning one off deletes nothing, you can still open it.')), body];
}

/* ---------- Pflege: aufraeumen und reparieren ---------- */
function carePage() {
  const later = () => page === 'care' && !query && render(true);
  if (!temp) { temp = {}; api.scanTemp().then(t => { temp = t; }, () => { temp = { error: true }; }).then(later); }
  if (!shader) { shader = {}; api.scanShaders().then(t => { shader = t; }, () => { shader = { error: true }; }).then(later); }
  const cleaner = (title, text, d, run, warn, reset) => {
    const known = d.files !== undefined, n = known ? num(d.files) : '';
    return el('section', { className: 'plate test' }, el('div', {}, el('h2', {}, title), el('p', {}, text)),
      el('div', { className: 'big' }, known ? size(d.bytes) : d.error ? '–' : '…', el('small', {}, known ? L(`in ${n} Dateien`, `in ${n} files`) : d.error ? L('nicht lesbar', 'not readable') : L('wird gezählt', 'counting'))),
      known && d.files ? el('button', { className: 'ghost', onclick: async () => {
        if (await ask(title, L(`${n} Dateien (${size(d.bytes)}) werden endgültig gelöscht. `, `${n} files (${size(d.bytes)}) will be deleted for good. `) + warn, L('Löschen', 'Delete')) !== 'yes') return;
        work(async () => { const r = await run(); reset(); toast(L(`${size(r.bytes)} frei gemacht.`, `Freed ${size(r.bytes)}.`) + (r.skipped ? L(` ${num(r.skipped)} benutzte Dateien blieben liegen.`, ` ${num(r.skipped)} files in use were kept.`) : '')); });
      } }, L('Löschen', 'Delete')) : null);
  };
  const go1 = (title, text, act, admin = true) => { const e = item(title, text, el('button', { className: 'ghost', 'aria-label': `${title}: ${L('starten', 'start')}`, onclick: act }, L('Starten', 'Start'))); if (admin) e.querySelector('h2').append(shield()); return e; };
  const task = (id, ok) => async () => {
    const r = await api.care(id).catch(() => 'error');
    toast(r === 'ok' ? ok : r === 'declined' ? L('Du hast die Windows-Abfrage abgelehnt.', 'You declined the Windows prompt.') : L('Das ließ sich nicht starten.', 'Could not start that.'));
  };
  const open = L('Läuft in einem eigenen Fenster. Lass es offen, bis es fertig ist.', 'Running in its own window. Keep it open until it is done.');
  return [...head(T(NAMES.care), L('Platz schaffen und Windows gesund halten.', 'Free up space and keep Windows healthy.')),
    cleaner(L('Temporäre Dateien', 'Temporary files'), L('Reste von Programmen, die älter als einen Tag sind. Macht Platz, gibt aber keine FPS.', 'Leftovers from programs, older than a day. Frees space but gains no FPS.'), temp, api.cleanTemp, '', () => { temp = null; }),
    cleaner(L('Shader-Cache', 'Shader cache'), L('Hilft bei Rucklern oder Grafikfehlern nach einem neuen Treiber.', 'Helps with stutter or graphics glitches after a new driver.'), shader, api.cleanShaders, L('Spiele bauen ihn neu auf. Beim ersten Start danach laden sie länger und ruckeln kurz.', 'Games rebuild it. The first start afterwards loads longer and stutters briefly.'), () => { shader = null; }),
    el('h2', { className: 'gap' }, L('Reparieren', 'Repair')),
    list(go1(L('Wiederherstellungspunkt', 'Restore point'), L('Speichert den Zustand von Windows. Damit kommst du zurück, falls mal etwas schiefgeht.', 'Saves the state of Windows, so you can go back if something goes wrong.'), async () => { if (await makeRestorePoint()) store.set('rp', '1'); }),
      go1(L('Windows reparieren', 'Repair Windows'), L('Sucht kaputte Systemdateien und ersetzt sie (DISM und SFC). Dauert 10 bis 30 Minuten.', 'Finds broken system files and replaces them (DISM and SFC). Takes 10 to 30 minutes.'), task('repair', open)),
      go1(L('Laufwerk optimieren', 'Optimise drive'), L('Windows wählt selbst das Richtige: TRIM für SSDs, Defragmentieren für Festplatten.', 'Windows picks the right method: TRIM for SSDs, defragmenting for hard drives.'), task('drive', open)),
      go1(L('Laufwerk prüfen', 'Check drive'), L('Sucht Fehler im Dateisystem, während Windows weiterläuft.', 'Looks for file system errors while Windows keeps running.'), task('check', open)),
      go1(L('Alte Update-Reste löschen', 'Remove old update files'), L('Macht oft mehrere GB frei. Danach kannst du installierte Updates nicht mehr entfernen.', 'Often frees several GB. You can no longer uninstall installed updates afterwards.'), async () => {
        if (await ask(L('Alte Update-Reste löschen?', 'Remove old update files?'), L('Danach lassen sich die jetzt installierten Windows-Updates nicht mehr entfernen.', 'You will not be able to uninstall the Windows updates installed now.'), L('Starten', 'Start')) === 'yes') task('cleanup', open)();
      }),
      go1(L('DNS-Cache leeren', 'Clear DNS cache'), L('Hilft, wenn eine Webseite oder ein Server plötzlich nicht mehr gefunden wird.', 'Helps when a website or server suddenly cannot be found.'), task('dns', L('DNS-Cache geleert.', 'DNS cache cleared.')), false))];
}
