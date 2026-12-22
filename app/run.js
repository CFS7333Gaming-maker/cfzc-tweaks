'use strict';
// Startet Windows-Programme direkt aus System32, ohne Shell und ohne Fenster.
const { execFile } = require('child_process');
const path = require('path');
const SYS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
function run(file, args, env, timeout = 30000) {
  return new Promise((resolve, reject) => {
    execFile(path.join(SYS, file), args, { windowsHide: true, timeout, env: { ...process.env, ...env } },
      (err, stdout) => err ? reject(err) : resolve(stdout));
  });
}
const ps = (script, env, timeout) => run(path.join('WindowsPowerShell', 'v1.0', 'powershell.exe'),
  ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'ps', script)], env, timeout);
module.exports = { run, ps, SYS };
