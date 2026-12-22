'use strict';
// Uebersicht, Tweak-Seiten, Suche und Spiele

/* ---------- Seiten ---------- */
function startPage() {
  const s = system?.screens?.length ? system.screens.reduce((a, b) => b.maxHz > a.maxHz ? b : a) : null;
  const slow = s && s.maxHz > s.hz + 1, ms = hz => num(1000 / hz, 1);
  const hero = el('section', { className: 'hero' }, dial(s?.hz || 0, s?.maxHz || 0, s && 'Hz', s && L(`von ${s.maxHz}`, `of ${s.maxHz}`)),
    !system ? el('p', {}, L('Dein PC wird geprüft …', 'Checking your PC …')) : el('div', {},
      el('h2', {}, !s ? L('Monitor nicht erkannt', 'Monitor not detected') : slow ? L(`Dein Monitor kann ${s.maxHz} Hz`, `Your monitor can do ${s.maxHz} Hz`) : L('Dein Monitor läuft voll aus', 'Your monitor runs at full speed')),
      el('p', {}, !s ? L('Schau selbst nach, ob die höchste Hz-Zahl eingestellt ist.', 'Check for yourself that the highest Hz is selected.')
        : slow ? L(`Gerade kommt alle ${ms(s.hz)} ms ein neues Bild. Möglich sind ${ms(s.maxHz)} ms. So viel Delay spart dir kein anderer Tweak.`, `You get a new frame every ${ms(s.hz)} ms. It could be ${ms(s.maxHz)} ms. No other tweak saves that much delay.`)
        : L(`Alle ${ms(s.hz)} ms kommt ein neues Bild. Mehr geht bei deiner Auflösung nicht.`, `You get a new frame every ${ms(s.hz)} ms. That is the limit at your resolution.`)),
      !s || slow ? el('button', { className: 'main', onclick: () => api.openSettings('display') }, s ? L(`Auf ${s.maxHz} Hz umstellen`, `Switch to ${s.maxHz} Hz`) : L('Anzeige-Einstellungen öffnen', 'Open display settings')) : null));

  const cards = presetCards(usePreset);

  const ACT = { games: L('Spiele ansehen', 'View games'), clean: L('Aufräumen', 'Clean up'), running: L('Programme ansehen', 'View programs'), graphics: L('Einstellung öffnen', 'Open setting') };
  const check = system ? el('section', { className: 'check' }, el('h2', { className: 'gap' }, L('PC-Check', 'PC check')),
    !system.complete ? el('p', { className: 'lead' }, L('Windows hat nicht alle Daten verraten. Einige Prüfungen fehlen deshalb.', 'Windows did not share all data, so some checks are missing.')) : !system.checks.length ? el('p', { className: 'lead' }, L('Nichts Auffälliges gefunden.', 'Nothing unusual found.')) : null,
    system.checks.length ? list(...system.checks.map(c => { const e = item(T(c.title), T(c.text), c.action ? el('button', { className: 'ghost', onclick: () => c.action === 'graphics' ? api.openSettings('graphics') : go(c.action === 'running' ? 'apps' : c.action === 'clean' ? 'care' : c.action) }, ACT[c.action]) : null); e.classList.add(c.level); return e; })) : null) : null;
  const unknown = L('unbekannt', 'unknown');
  const info = system ? el('dl', {}, ...[[L('Prozessor', 'Processor'), system.cpu || unknown], [L('Grafikkarte', 'Graphics card'), system.gpu.map(g => g.name).join(', ') || unknown], ['RAM', system.ram + ' GB']].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])) : null;
  return [...head(T(NAMES.start), L(`${own().filter(t => t.on).length} von ${own().length} Optionen sind an. Jede lässt sich zurücknehmen.`, `${own().filter(t => t.on).length} of ${own().length} options are on. Every one can be undone.`)), hero, cards, check, info];
}
function presetCards(pick) {
  return el('section', { className: 'cards', 'aria-label': L('Profile', 'Profiles') }, ...presets.map(p => {
    const mine = p.ids.map(id => tweaks.find(t => t.id === id)).filter(t => t && !t.unavailable), off = mine.filter(t => !t.on);
    return el('button', { className: 'card', onclick: () => pick(p, off) }, dial(mine.length - off.length, mine.length, null, L(`von ${mine.length}`, `of ${mine.length}`), true),
      el('span', {}, el('b', {}, T(p.name)), el('small', {}, T(p.text))));
  }));
}
async function usePreset(p, off, title = L(`Profil „${T(p.name)}“ einschalten?`, `Turn on “${T(p.name)}”?`)) {
  if (!off.length) return toast(L(`${T(p.name)} ist schon komplett an.`, `${T(p.name)} is already fully on.`));
  const admin = off.some(t => t.admin);
  const text = (off.length === 1 ? L('Das wird geändert:', 'This will change:') : L(`Diese ${off.length} Optionen werden geändert:`, `These ${off.length} options will change:`));
  if (await ask(title, (admin ? L('Windows fragt dabei einmal um Erlaubnis. ', 'Windows will ask for permission once. ') : '') + text, L('Einschalten', 'Turn on'), off.map(t => T(t.name))) !== 'yes') return;
  if (admin && !await adminGate()) return;
  change(off.map(t => t.id), true, p.done || L(`${T(p.name)} ist an.`, `${T(p.name)} is on.`));
}

function details(t) {
  const show = v => v === null ? L('fehlt', 'not set') : v === '' ? L('vorhanden', 'present') : v === 'da' ? L('vorhanden', 'present') : String(v);
  return el('details', { open: opened.has(t.id), ontoggle: e => { if (e.target.open) opened.add(t.id); else opened.delete(t.id); } },
    el('summary', {}, L('Was genau?', 'What exactly?')),
    el('table', {}, el('tr', {}, ...[L('Wert', 'Value'), L('Jetzt', 'Now'), L('Mit Tweak', 'With tweak')].map(h => el('th', {}, h))),
      ...t.details.map(d => el('tr', {}, el('td', {}, d.name || L('Schlüssel', 'Key'), el('small', {}, d.key)), el('td', {}, show(d.now)), el('td', {}, show(d.on))))));
}
function row(t, noTag) {
  const sw = toggle(T(t.name), t.on, async () => {
    if (busy || (t.admin && !await adminGate())) return;
    const was = t.on;
    sw.setAttribute('aria-checked', String(!was));   // sofort zeigen, Windows zieht nach
    change(t.id, !was, was ? L(`„${T(t.name)}“ ist nicht mehr aktiv.`, `“${T(t.name)}” is no longer active.`) : L(`„${T(t.name)}“ ist jetzt aktiv.`, `“${T(t.name)}” is now active.`));
  }, t.unavailable);
  const e = item(T(t.name), T(t.text), sw, noTag !== true && t.gain && T(GAIN[t.gain]), t.unavailable && noTag !== true ? L('Auf diesem PC nicht verfügbar.', 'Not available on this PC.') : t.note && T(t.note));
  if (t.admin) e.querySelector('h2').append(shield());
  if (t.unavailable) e.classList.add('gone'); else e.firstChild.append(details(t));
  return e;
}

// Lange Listen bekommen Ueberschriften nach Nutzen
function grouped(rows) {
  if (rows.length < 10) return list(...rows.map(t => row(t)));
  const groups = new Map();
  for (const t of rows) { const k = t.unavailable ? 'gone' : t.gain; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  return el('div', {}, ...[...groups].flatMap(([k, g]) => [el('h2', { className: 'day' }, k === 'gone' ? L('Auf diesem PC nicht verfügbar', 'Not available on this PC') : T(GAIN[k])), list(...g.map(t => row(t, true)))]));
}

function tweakPage(cat) {
  const mine = tweaks.filter(t => t.cat === cat).sort((a, b) => a.unavailable - b.unavailable), on = mine.filter(t => t.on), off = mine.filter(t => !t.on && !t.unavailable);
  const shown = filter === 'on' ? on : filter === 'off' ? off : mine;
  const tabs = [['all', L('Alle', 'All'), mine], ['on', L('An', 'On'), on], ['off', L('Aus', 'Off'), off]];
  const good = off.filter(t => recommended.includes(t.id)), n = good.length;
  const quick = n ? el('button', { className: 'main', onclick: () => usePreset({ done: L('Alle Empfehlungen auf dieser Seite sind an.', 'All recommendations on this page are on.') }, good, L('Empfehlungen einschalten?', 'Turn on the recommendations?')) },
    n === 1 ? L('1 Empfehlung einschalten', 'Turn on 1 recommendation') : L(`${n} Empfehlungen einschalten`, `Turn on ${n} recommendations`)) : null;
  return [el('div', { className: 'top' }, el('div', {}, ...head(T(NAMES[cat]), T(LEADS[cat])), quick),
    el('div', { className: 'seg', role: 'group', 'aria-label': L('Anzeigen', 'Show') }, ...tabs.map(([k, n, l]) => el('button', { 'aria-pressed': String(filter === k), onclick: () => { filter = k; render(true); } }, n, el('i', {}, String(l.length)))))),
  shown.length ? grouped(shown) : el('p', { className: 'lead' }, filter === 'on' ? L('Hier ist noch nichts eingeschaltet.', 'Nothing is turned on here yet.') : L('Hier ist schon alles eingeschaltet.', 'Everything here is already on.'))];
}

function searchPage() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = tweaks.filter(t => t.cat !== 'games' && words.every(w => [...t.name, ...t.text].join(' ').toLowerCase().includes(w)));
  return [...head(L('Suche', 'Search'), hits.length === 1 ? L('1 Option gefunden', '1 option found') : L(`${hits.length} Optionen gefunden`, `${hits.length} options found`)),
    hits.length ? list(...hits.map(t => row(t))) : el('p', { className: 'lead' }, L('Probier ein anderes Wort, zum Beispiel „Taskleiste“ oder „Maus“.', 'Try another word, such as “taskbar” or “mouse”.'))];
}

function gamesPage() {
  const one = system?.complete && system.gpu.length === 1, games = tweaks.filter(t => t.cat === 'games');
  const fast = L('Benutzt jetzt die schnelle Grafikkarte.', 'Now uses the fast graphics card.');
  return [...head(T(NAMES.games), one ? L('Dein PC hat nur eine Grafikkarte. Die Schalter hier ändern bei dir also nichts, die Tipps unten schon.', 'Your PC has a single graphics card, so the switches here change nothing for you. The tips below do.')
    : L('Leg fest, welche Spiele immer die schnelle Grafikkarte benutzen. Gilt ab dem nächsten Start des Spiels.', 'Choose which games always use the fast graphics card. Applies the next time the game starts.')),
    games.length ? list(...games.map(t => { const e = item(/javaw\.exe$/i.test(t.name[0]) ? 'Minecraft Java' : t.name[0], t.text[0], toggle(t.text[0], t.on, () => change(t.id, !t.on, t.on ? L('Zurückgesetzt.', 'Reset.') : fast), t.unavailable)); e.querySelector('p').className = 'path'; return e; })) : null,
    el('button', { className: 'ghost add', onclick: () => work(async () => { const g = await api.addGame(); if (g) { g.tweaks.forEach(put); report(g, 1, `${g.tweaks[0].name[0]}: ${fast}`); } }) }, L('Spiel hinzufügen', 'Add a game')),
    el('h2', { className: 'gap' }, L('Einstellungen in Minecraft', 'Settings in Minecraft')),
    list(item(L('VSync aus', 'VSync off'), L('Senkt den Delay. Dafür kann das Bild manchmal kurz zerreißen.', 'Lowers delay. The picture may tear now and then.')),
      item(L('Echtes Vollbild (F11)', 'True fullscreen (F11)'), L('Windows zeichnet dann nichts mehr dazwischen.', 'Windows no longer draws anything in between.')),
      item(L('Sodium installieren', 'Install Sodium'), L('Der Mod bringt in Minecraft Java meist viel mehr FPS als jeder Windows-Tweak.', 'In Minecraft Java this mod usually gains far more FPS than any Windows tweak.')),
      item(L('Nicht zu viel RAM geben', 'Do not give it too much RAM'), L('4 GB reichen für die meisten Mods. Viel zu viel kann sogar Ruckler machen.', '4 GB is enough for most mods. Far too much can even cause stutter.')))];
}
