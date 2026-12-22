'use strict';
// Macht aus den gelesenen Werten Hinweise. Aendert nichts. Texte: [Deutsch, English]
//   todo = lohnt sich, info = gut zu wissen
const DAY = 864e5;
module.exports = function checks(s, now = Date.now()) {
  const out = [];
  const add = (level, title, text, action) => out.push({ level, title, text, action });
  const sticks = [].concat(s.sticks || []).filter(Boolean), gpu = [].concat(s.gpu || []).filter(Boolean);

  if (s.onBattery) add('todo', ['Dein Laptop läuft auf Akku', 'Your laptop is on battery'],
    ['Viele Laptops bremsen dann. Steck zum Spielen das Netzteil an.', 'Many laptops slow down then. Plug it in to play.']);
  const slow = sticks.find(r => r.now > 0 && r.rated > 0 && r.now < r.rated * 0.95);
  if (slow) add('todo', [`Dein RAM läuft mit ${slow.now} statt ${slow.rated} MT/s`, `Your RAM runs at ${slow.now} instead of ${slow.rated} MT/s`],
    s.laptop ? ['Bei Laptops lässt sich das oft nicht ändern.', 'On laptops this often cannot be changed.']
      : ['Der Schalter im BIOS heißt XMP oder EXPO. Das bringt oft mehr als alle Windows-Tweaks zusammen. Hol dir Hilfe, wenn du noch nie im BIOS warst.', 'The BIOS switch is called XMP or EXPO. It often helps more than all Windows tweaks combined. Get help if you have never used the BIOS.']);
  if (sticks.length === 1 && !s.laptop) add('todo', ['Nur ein RAM-Riegel eingebaut', 'Only one RAM stick installed'],
    ['Mit zwei gleichen Riegeln laufen manche Spiele flüssiger. Lohnt sich nur, wenn du sowieso aufrüsten willst.', 'Some games run smoother with two matching sticks. Only worth it if you plan to upgrade anyway.']);
  for (const g of gpu) {
    const months = g.driver ? Math.round((now - Date.parse(g.driver)) / DAY / 30) : 0;
    if (months > 6) add('todo', [`Alter Treiber: ${g.name}`, `Old driver: ${g.name}`],
      [`Er ist etwa ${months} Monate alt. Hol den neuen nur direkt von NVIDIA, AMD, Intel oder deinem PC-Hersteller.`, `It is about ${months} months old. Only get the new one from NVIDIA, AMD, Intel or your PC maker.`]);
  }
  if (gpu.length > 1) add('info', ['Dein PC hat zwei Grafikkarten', 'Your PC has two graphics cards'], ['Prüfe, ob deine Spiele die schnelle benutzen.', 'Check that your games use the fast one.'], 'games');
  if (s.media === 'HDD') add('todo', ['Windows liegt auf einer Festplatte (HDD)', 'Windows is on a hard drive (HDD)'], ['Eine SSD lädt viel schneller. Dagegen hilft kein Tweak.', 'An SSD loads much faster. No tweak can make up for that.']);
  if (s.disk?.size && s.disk.free < Math.max(s.disk.size * 0.1, 15e9)) {
    const gb = Math.round(s.disk.free / 1e9);
    add('todo', [`Nur noch ${gb} GB frei`, `Only ${gb} GB free`], ['Windows und Spiele brauchen Platz zum Arbeiten.', 'Windows and games need room to work.'], 'clean');
  }
  if (s.ram && s.ram < 8) add('todo', [`Nur ${s.ram} GB RAM`, `Only ${s.ram} GB of RAM`], ['Schließ beim Spielen den Browser und andere große Programme.', 'Close your browser and other big programs while playing.'], 'running');
  if (s.uptimeDays >= 7) {
    const d = Math.floor(s.uptimeDays);
    add('todo', [`Seit ${d} Tagen nicht neu gestartet`, `Not restarted for ${d} days`], ['Klick auf „Neu starten“. „Herunterfahren“ reicht oft nicht, weil Windows sich dabei vieles merkt.', 'Choose “Restart”. “Shut down” is often not enough because Windows keeps a lot in memory.']);
  }
  if (s.hags === 1) add('info', ['GPU-Planung ist aus', 'GPU scheduling is off'], ['Bei manchen PCs bringt sie ein paar FPS, bei anderen nichts. Schalte sie um, starte neu und vergleiche selbst.', 'It gives some PCs a few extra FPS, others nothing. Switch it, restart and compare.'], 'graphics');
  return out;
};
