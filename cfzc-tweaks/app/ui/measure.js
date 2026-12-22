'use strict';
// Testen: Bildrate, Maus und Reaktion wirklich messen

const best = JSON.parse(store.get('best') || '{}');
const saveBest = (k, v, better) => { const isNew = best[k] == null || better(v, best[k]); if (isNew) { best[k] = v; store.set('best', JSON.stringify(best)); } return isNew; };
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const result = { frames: null, mouse: null, react: null };
let testStop = null;
function stopTest() { testStop?.(); testStop = null; }

/* Bildrate: drei Sekunden lang den Abstand zwischen den Bildern messen */
function measureFrames() {
  stopTest(); result.frames = { busy: true }; render(true);
  const times = []; let last = 0, raf = 0, t0 = 0;
  const tick = t => {
    if (!t0) t0 = t; else if (t - t0 > 300) times.push(t - last);   // die ersten Bilder zaehlen nicht
    last = t;
    if (t - t0 < 3300) raf = requestAnimationFrame(tick); else finish();
  };
  const finish = () => {
    testStop = null;
    const mid = median(times), late = times.filter(x => x > mid * 1.5).length;
    result.frames = { hz: Math.round(1000 / mid), late, worst: Math.max(...times), times: times.slice(-180) };
    render(true);
  };
  testStop = () => { cancelAnimationFrame(raf); result.frames = null; };
  raf = requestAnimationFrame(tick);
}
function frameBars({ times, hz }) {
  const svg = svgEl(null, 'svg', { viewBox: `0 0 ${times.length} 40`, preserveAspectRatio: 'none', class: 'bars', 'aria-hidden': 'true' }), top = 3000 / hz;
  times.forEach((t, i) => { const h = Math.max(1, Math.min(40, t / top * 40)); svgEl(svg, 'rect', { x: i + 0.15, y: 40 - h, width: 0.7, height: h, class: t > 1500 / hz ? 'late' : '' }); });
  return svg;
}

/* Maus: Zeitabstand zwischen den Meldungen der Maus */
const RATES = [125, 250, 500, 1000, 2000, 4000, 8000];
function mousePad() {
  const text = el('b', {}, L('Beweg die Maus hier schnell im Kreis', 'Move your mouse in fast circles here')), pad = el('div', { className: 'pad' }, text);
  let gaps = [], last = 0, done = false;
  const onMove = e => {
    if (done) return;
    for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const d = x.timeStamp - last; last = x.timeStamp;
      if (d > 0 && d < 20) gaps.push(d);
    }
    text.textContent = L(`Weiter so … ${Math.min(99, Math.round(gaps.length / 4))} %`, `Keep going … ${Math.min(99, Math.round(gaps.length / 4))}%`);
    if (gaps.length >= 400) {
      done = true;
      // Mittelwert der mittleren Haelfte: Pausen und Ausreisser fallen raus
      const s = [...gaps].sort((a, b) => a - b).slice(100, 300), hz = 1000 / (s.reduce((a, b) => a + b) / s.length);
      result.mouse = { hz: Math.round(hz), rate: hz < 100 ? Math.round(hz) : RATES.reduce((a, b) => Math.abs(Math.log(b / hz)) < Math.abs(Math.log(a / hz)) ? b : a) };
      saveBest('mouse', result.mouse.rate, (a, b) => a > b); render(true);
    }
  };
  pad.addEventListener('onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove', onMove);
  pad.addEventListener('pointerleave', () => { last = 0; });
  return pad;
}

/* Reaktion: fuenf Versuche, zu frueh zaehlt nicht */
function reactPad() {
  const text = el('b', {}, L('Klick zum Starten', 'Click to start')), pad = el('button', { className: 'pad' }, text), times = [];
  let mode = 'idle', timer = 0, shown = 0;
  const set = (m, t) => { mode = m; pad.dataset.mode = m; text.textContent = t; };
  const arm = () => { set('wait', L('Warte auf die Farbe …', 'Wait for the colour …')); timer = setTimeout(() => { set('go', L('Jetzt!', 'Now!')); requestAnimationFrame(() => { shown = performance.now(); }); }, 900 + Math.random() * 2200); };
  testStop = () => clearTimeout(timer);
  pad.addEventListener('pointerdown', () => {
    if (mode === 'wait') { clearTimeout(timer); set('idle', L('Zu früh! Klick und versuch es nochmal.', 'Too early! Click to try again.')); return; }
    if (mode !== 'go') { arm(); return; }
    const ms = Math.max(1, Math.round(performance.now() - shown)); times.push(ms);
    if (times.length < 5) { set('idle', L(`${ms} ms. Noch ${5 - times.length}, klick weiter.`, `${ms} ms. ${5 - times.length} to go, click again.`)); return; }
    const avg = Math.round(times.reduce((a, b) => a + b) / 5);
    result.react = { avg, min: Math.min(...times), record: saveBest('react', avg, (a, b) => a < b) }; render(true);
  });
  pad.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); pad.dispatchEvent(new PointerEvent('pointerdown')); } });
  return pad;
}

function testPage() {
  stopTest();
  const f = result.frames, m = result.mouse, r = result.react, again = (label, fn) => el('button', { className: 'ghost', onclick: fn }, label);
  const max = system?.screens?.length ? Math.max(...system.screens.map(s => s.maxHz)) : 0;
  const card = (title, text, big, unit, ...rest) => el('section', { className: 'plate test' }, el('div', {}, el('h2', {}, title), el('p', {}, text)), big != null ? el('div', { className: 'big' }, big, el('small', {}, unit)) : null, ...rest);
  const parts = [f?.hz && L(`${f.hz} Hz Bild`, `${f.hz} Hz display`), m && L(`${m.rate} Hz Maus`, `${m.rate} Hz mouse`), r && L(`${r.avg} ms Reaktion`, `${r.avg} ms reaction`)].filter(Boolean);
  const nodes = [...head(T(NAMES.test), L('Echte Messungen statt Versprechen. Teste vor und nach deinen Änderungen.', 'Real measurements, no promises. Test before and after your changes.')),
    card(L('Bildrate', 'Refresh rate'), !f?.hz ? L('Misst drei Sekunden lang, wie oft dein Monitor ein neues Bild zeigt und ob Bilder zu spät kommen.', 'Measures for three seconds how often your monitor shows a new frame and whether any come late.')
      : (f.late ? f.late === 1 ? L('1 Bild kam zu spät.', '1 frame came late.') : L(`${f.late} Bilder kamen zu spät.`, `${f.late} frames came late.`) : L('Kein Bild kam zu spät. Perfekt gleichmäßig.', 'No late frames. Perfectly even.')) + (max > f.hz * 1.1 ? L(` Dein Monitor kann ${max} Hz, das ist noch nicht eingestellt.`, ` Your monitor can do ${max} Hz, which is not selected yet.`) : ''),
    f?.hz ?? null, 'Hz', f?.times ? frameBars(f) : null, f?.busy ? el('p', {}, L('Messe … beweg kurz nichts.', 'Measuring … hold still for a moment.')) : again(f ? L('Nochmal messen', 'Measure again') : L('Messen', 'Measure'), measureFrames)),
    card(L('Maus', 'Mouse'), !m ? L('Zeigt, wie oft deine Maus sich pro Sekunde beim PC meldet. Mehr heißt weniger Delay.', 'Shows how often your mouse reports to the PC each second. More means less delay.')
      : m.rate >= 1000 ? L('Sehr gut. Mehr bringt kaum noch etwas.', 'Very good. More makes little difference.') : L('Schau in der Software deiner Maus nach „Abfragerate“ oder „Polling Rate“ und stell sie auf 1000 Hz.', 'Look for “polling rate” in your mouse software and set it to 1000 Hz.'),
    m?.rate ?? null, m ? L(`Hz, gemessen etwa ${num(m.hz)}`, `Hz, measured about ${num(m.hz)}`) : '', m ? again(L('Nochmal testen', 'Test again'), () => { result.mouse = null; render(true); }) : mousePad()),
    card(L('Reaktion', 'Reaction'), !r ? L('Klick, sobald das Feld die Farbe wechselt. Fünf Versuche, der Durchschnitt zählt.', 'Click as soon as the field changes colour. Five tries, the average counts.')
      : r.record ? L(`Neuer Rekord! Dein schnellster Klick: ${r.min} ms.`, `New record! Your fastest click: ${r.min} ms.`) : L(`Dein Rekord ist ${best.react} ms. Dein schnellster Klick eben: ${r.min} ms.`, `Your record is ${best.react} ms. Your fastest click just now: ${r.min} ms.`),
    r?.avg ?? null, 'ms', r ? again(L('Nochmal testen', 'Test again'), () => { result.react = null; render(true); }) : reactPad()),
    parts.length ? el('button', { className: 'main', onclick: () => api.copy(`CFZC Tweaks: ${parts.join(', ')}`).then(() => toast(L('Ergebnis kopiert.', 'Result copied.'))) }, L('Ergebnis kopieren', 'Copy result')) : null];
  return nodes;
}
