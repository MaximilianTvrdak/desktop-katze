// Prüft die Texterkennung im echten Overlay-Fenster (inkl. Content-Security-Policy).
const { app, BrowserWindow } = require('electron');
const path = require('path');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 1200, height: 700, webPreferences: { contextIsolation: true } });
  const errs = [];
  w.webContents.on('console-message', (e) => { const m = e.message || ''; if (/Content Security Policy|Refused|Failed|Error/i.test(m)) errs.push(m.slice(0, 200)); });
  await w.loadFile(path.join(__dirname, '..', 'src', 'overlay.html'));
  const res = await w.webContents.executeJavaScript(`(async () => {
    const v = new Vision({ onEvent: () => {} });
    const wk = await v.ensureWorker();
    if (!wk) return 'KEIN WORKER';
    const c = document.createElement('canvas'); c.width = 700; c.height = 160;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 700, 160);
    x.font = 'bold 70px sans-serif'; x.fillStyle = '#000'; x.fillText('ELIMINATED', 40, 110);
    const r = await wk.recognize(c);
    return 'TEXT: ' + r.data.text.trim();
  })()`).catch(e => 'FEHLER ' + e.message);
  console.log('ERGEBNIS', res);
  console.log('CSP/LADEFEHLER', errs.length, errs.slice(0, 5).join(' | '));
  app.quit();
});
