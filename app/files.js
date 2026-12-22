'use strict';
// Kleine JSON-Dateien im Benutzerordner (Verlauf, Spiele, Fenstergroesse)
const fs = require('fs');
const path = require('path');
module.exports = function jsonFile(file, fallback) {
  return {
    read() { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } },
    write(data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 1)); },
  };
};
