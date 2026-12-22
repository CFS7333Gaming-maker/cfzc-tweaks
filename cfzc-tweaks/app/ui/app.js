'use strict';
// Seitenwechsel, Seitenleiste und Start. Wird als letzte Datei geladen.

const PAGES = { start: startPage, games: gamesPage, apps: appsPage, care: carePage, history: historyPage, share: sharePage, test: testPage };
function render(keep) {
  const label = keep && main.contains(document.activeElement) && document.activeElement.getAttribute('aria-label'), top = main.scrollTop;
  main.classList.toggle('still', !!keep);
  main.replaceChildren(...(query ? searchPage() : PAGES[page] ? PAGES[page]() : tweakPage(page)).filter(Boolean));
  main.scrollTop = keep ? top : 0;
  if (label) [...main.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === label)?.focus();
  document.querySelectorAll('[data-page]').forEach(b => {
    if (!query && b.dataset.page === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    const mine = tweaks.filter(t => t.cat === b.dataset.page), c = b.querySelector('i');
    if (c) c.textContent = mine.length ? `${mine.filter(t => t.on).length}/${mine.length}` : '';
  });
  $('restore').disabled = !tweaks.some(t => t.changed);
  pendingBar();
}
function go(to) { page = to; query = ''; $('find').value = ''; autostart = temp = shader = running = history = null; filter = 'all'; stopTest(); render(); if (to === 'apps') liveTick(); }

/* ---------- Seitenleiste ---------- */
function look(name) {
  document.documentElement.dataset.look = name; store.set('look', name);
  document.querySelectorAll('.looks button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === name)));
}
function nav() {
  document.documentElement.lang = lang;
  const link = (p, count) => el('button', { 'data-page': p, onclick: () => go(p) }, icon(p), el('span', {}, T(NAMES[p])), count ? el('i') : null);
  const find = el('input', { id: 'find', type: 'search', placeholder: L('Option suchen', 'Find an option'), 'aria-label': L('Option suchen', 'Find an option'), value: query, oninput: e => { query = e.target.value.trim(); render(); } });
  $('nav').replaceChildren(el('p', { className: 'brand' }, 'CFZC ', el('span', {}, 'Tweaks')), el('label', { className: 'find' }, icon('find'), find),
    link('start'), ...['gaming', 'perf', 'input', 'desktop', 'files', 'privacy', 'net', 'services'].map(p => link(p, true)), el('hr'), ...['test', 'games', 'apps', 'care', 'history', 'share'].map(p => link(p)),
    el('div', { className: 'foot' }, el('div', { className: 'looks', role: 'group', 'aria-label': L('Farbe', 'Colour') },
      ...[['gold', 'Gold'], ['platin', L('Platin', 'Platinum')], ['smaragd', L('Smaragd', 'Emerald')]].map(([k, n]) => el('button', { 'data-look': k, title: n, 'aria-label': n, onclick: () => look(k) })),
      el('button', { className: 'lang', title: L('Switch to English', 'Auf Deutsch umstellen'), onclick: () => { lang = lang === 'de' ? 'en' : 'de'; store.set('lang', lang); nav(); render(true); } }, lang === 'de' ? 'English' : 'Deutsch')),
    el('button', { id: 'restore', className: 'restore', disabled: !tweaks.some(t => t.changed), onclick: async () => {
      const list = tweaks.filter(t => t.changed), text = L('Diese Schalter bekommen wieder deine alten Werte. Autostart und gelöschte Dateien gehören nicht dazu.', 'These switches go back to your old values. Startup apps and deleted files are not included.');
      if (await ask(L('Alles zurücksetzen?', 'Undo everything?'), text + (list.some(t => t.admin) ? L(' Windows fragt dabei einmal um Erlaubnis.', ' Windows will ask for permission once.') : ''), L('Zurücksetzen', 'Undo'), list.map(t => T(t.name))) !== 'yes') return;
      work(async () => { const r = await api.undo(); r.tweaks.forEach(put); history = null; list.filter(t => !r.failed.includes(t.id)).forEach(needs); report(r, Math.max(list.length, r.failed.length), L('Deine alten Einstellungen sind wieder da.', 'Your old settings are back.')); });
    } }, L('Alles zurücksetzen', 'Undo everything')), version ? el('small', { className: 'ver' }, 'Version ' + version) : null));
  look(['gold', 'platin', 'smaragd'].includes(store.get('look')) ? store.get('look') : 'gold');
}
addEventListener('keydown', e => { if ((e.ctrlKey && e.key === 'f') || (e.key === '/' && e.target.tagName !== 'INPUT')) { e.preventDefault(); $('find').focus(); } });

nav();
Promise.all([refresh(), api.info().then(i => { presets = i.presets; recommended = i.recommended; version = i.version; })]).then(() => { nav(); render(); if (!store.get('seen')) welcome(); },
  () => main.replaceChildren(el('h1', {}, L('Windows antwortet nicht', 'Windows is not responding')), el('p', { className: 'lead' }, L('Die Einstellungen ließen sich nicht lesen. Starte das Programm neu.', 'The settings could not be read. Please restart the app.'))));
api.system().then(s => { system = s; if (page === 'start' && !query) render(true); });
