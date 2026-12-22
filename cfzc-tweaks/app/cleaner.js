'use strict';
// Loescht in einem Ordner Dateien, die aelter als 24 Stunden sind (oder minAge). Verknuepfungen auf andere Ordner werden nie verfolgt.
const fs = require('fs/promises');
const path = require('path');
const DAY = 24 * 60 * 60 * 1000;

module.exports = async function clean(root, { remove, now = Date.now(), minAge = DAY }) {
  let bytes = 0, files = 0, skipped = 0;
  async function walk(dir) {
    let list;
    try { list = await fs.readdir(dir); } catch { skipped++; return; }
    for (const name of list) {
      const p = path.join(dir, name);
      try {
        const s = await fs.lstat(p);
        if (s.isSymbolicLink()) continue;
        if (s.isDirectory()) { await walk(p); continue; }
        if (!s.isFile() || now - Math.max(s.mtimeMs, s.ctimeMs) < minAge) continue;
        if (remove) await fs.unlink(p);
        bytes += s.size; files++;
      } catch { skipped++; }          // gerade benutzt: in Ruhe lassen
    }
  }
  await walk(root);
  return { bytes, files, skipped };
};
