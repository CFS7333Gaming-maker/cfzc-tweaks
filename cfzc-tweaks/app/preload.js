'use strict';
// Nur diese Funktionen kann die Oberflaeche aufrufen, sonst nichts.
const { contextBridge, ipcRenderer } = require('electron');
const names = ['info', 'state', 'set', 'undo', 'history', 'system', 'live', 'running', 'closeProgram', 'restartExplorer',
  'autostart', 'setAutostart', 'scanTemp', 'cleanTemp', 'scanShaders', 'cleanShaders', 'restorePoint', 'care',
  'copy', 'openSettings', 'addGame'];
contextBridge.exposeInMainWorld('cfzc', Object.fromEntries(names.map(n => [n, (...args) => ipcRenderer.invoke(n, ...args)])));
