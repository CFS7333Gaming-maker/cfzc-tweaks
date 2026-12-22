'use strict';
/* ---------- Willkommen ---------- */
function welcome(step = 0) {
  const w = $('welcome'); w.hidden = false;
  const done = () => { w.hidden = true; store.set('seen', '1'); render(); };
  const swatch = (k, n) => el('button', { 'data-look': k, 'aria-pressed': String(document.documentElement.dataset.look === k), onclick: () => { look(k); welcome(0); } }, el('i'), n);
  const say = (k, n) => el('button', { 'aria-pressed': String(lang === k), onclick: () => { lang = k; store.set('lang', k); nav(); welcome(0); } }, n);
  const pages = [
    () => [el('h1', {}, L('Willkommen bei CFZC Tweaks', 'Welcome to CFZC Tweaks')), el('p', { className: 'lead' }, L('Drei kurze Schritte, dann geht es los.', 'Three quick steps and you are ready.')),
      el('div', { className: 'pick' }, say('de', 'Deutsch'), say('en', 'English')), el('div', { className: 'pick looks3' }, swatch('gold', 'Gold'), swatch('platin', L('Platin', 'Platinum')), swatch('smaragd', L('Smaragd', 'Emerald'))),
      el('div', { className: 'row' }, el('button', { className: 'main', onclick: () => welcome(1) }, L('Weiter', 'Next')))],
    () => [el('h1', {}, L('Erst absichern', 'Safety first')), el('p', { className: 'lead' }, L('CFZC Tweaks merkt sich jeden alten Wert und stellt ihn mit einem Klick wieder her. Ein Wiederherstellungspunkt von Windows schützt dich zusätzlich: Fenster öffnen, auf „Erstellen“ klicken, Namen eingeben.', 'CFZC Tweaks remembers every old value and restores it with one click. A Windows restore point protects you even more: open the window, click “Create” and give it a name.')),
      el('div', { className: 'row' }, el('button', { className: 'main', onclick: () => api.openSettings('restore') }, L('Windows-Fenster öffnen', 'Open the Windows dialog')), el('button', { className: 'ghost', onclick: () => welcome(2) }, L('Weiter', 'Next')))],
    () => [el('h1', {}, L('Womit fängst du an?', 'Where do you want to start?')), el('p', { className: 'lead' }, L('Du siehst jede Änderung, bevor sie passiert.', 'You see every change before it happens.')),
      presetCards(p => { done(); usePreset(p, p.ids.map(id => tweaks.find(t => t.id === id)).filter(t => t && !t.on && !t.unavailable)); }),
      el('div', { className: 'row' }, el('button', { className: 'ghost', onclick: done }, L('Ohne Profil starten', 'Start without a profile')))],
  ];
  w.replaceChildren(el('div', { className: 'in' }, el('div', { className: 'dots', 'aria-hidden': 'true' }, ...pages.map((_, i) => el('i', { className: i <= step ? 'on' : '' }))), ...pages[step]()));
  w.firstChild.tabIndex = -1; w.firstChild.focus({ preventScroll: true });
}
