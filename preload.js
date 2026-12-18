'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const IN = ['cursor', 'idle', 'sys', 'clip', 'download', 'cpu', 'windows', 'input', 'layout', 'settings', 'command', 'taskbar'];
const OUT = ['interactive', 'menu', 'open-settings', 'show-item', 'quit', 'test-event', 'command'];
const INVOKE = ['settings-get', 'settings-set', 'displays', 'layout-get', 'app-version', 'check-update', 'taskbar-get'];

contextBridge.exposeInMainWorld('katze', {
  on(ch, cb) { if (IN.includes(ch)) ipcRenderer.on(ch, (_e, d) => cb(d)); },
  send(ch, d) { if (OUT.includes(ch)) ipcRenderer.send(ch, d); },
  invoke(ch, d) { return INVOKE.includes(ch) ? ipcRenderer.invoke(ch, d) : Promise.reject(new Error('blocked')); }
});
