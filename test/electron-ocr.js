const { app, BrowserWindow } = require('electron');
app.whenReady().then(() => {
  const w = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true } });
  w.webContents.on('console-message', (e, level, msg) => { const m = typeof msg === 'string' ? msg : (e.message || ''); if (m.startsWith('RESULT')) { console.log(m); app.quit(); } });
  w.webContents.on('console-message', (e) => { if (e && e.message && e.message.startsWith('RESULT')) { console.log(e.message); app.quit(); } });
  w.loadFile(require('path').join(__dirname, 'ocr-page.html'));
  setTimeout(() => { console.log('TIMEOUT'); app.quit(); }, 90000);
});
