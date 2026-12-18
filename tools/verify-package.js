// Prüft die fertig gepackte Windows-App: fehlen Dateien, die zur Laufzeit gebraucht werden?
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'dist', 'win-unpacked');
const app = path.join(root, 'resources', 'app');
const fails = [];
const need = (p, what) => { if (!fs.existsSync(p)) fails.push('fehlt: ' + (what || path.relative(root, p))); };
need(path.join(root, 'Desktop-Katze.exe'));
need(path.join(root, 'resources', 'koffi', 'win32_x64', 'koffi.node'), 'koffi.node (Fenster-Erkennung)');
need(path.join(app, 'node_modules', 'uiohook-napi', 'prebuilds', 'win32-x64'), 'uiohook Windows-Binary (Tastatur/Maus)');
for (const f of ['main.js', 'preload.js', 'build/icon.png', 'build/tray.png', 'assets/cats/manifest.js', 'assets/cats/anchors.js', 'assets/tessdata/eng.traineddata', 'assets/tessdata/deu.traineddata', 'assets/fonts/pixelify.woff2',
  'node_modules/tesseract.js/dist/worker.min.js', 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js']) need(path.join(app, f));
// alle Skripte/Schriften, die die HTML-Seiten laden
for (const page of ['src/overlay.html', 'src/settings.html']) {
  const html = fs.readFileSync(path.join(app, page), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) need(path.join(app, path.dirname(page), m[1]), page + ' -> ' + m[1]);
  for (const m of html.matchAll(/url\(([^)]+)\)/g)) need(path.join(app, path.dirname(page), m[1].replace(/['"]/g, '')), page + ' -> ' + m[1]);
}
// Module, die main.js lädt: JS-Teil muss vollständig sein (nur die native Datei darf unter Linux fehlen)
for (const mod of ['koffi', 'uiohook-napi']) {
  try { require(path.join(app, 'node_modules', mod)); }
  catch (e) {
    const missingJs = /Cannot find module '\.\.?\//.test(e.message) || /Cannot find module '[^']*\.c?js'/.test(e.message);
    if (missingJs) fails.push(`${mod}: JS-Datei fehlt im Paket -> ${e.message.split('\n')[0]}`);
  }
}
try { require(path.join(app, 'node_modules', 'tesseract.js')); } catch (e) { fails.push('tesseract.js lädt nicht: ' + e.message.split('\n')[0]); }
console.log(fails.length ? 'PAKET-FEHLER:\n  ' + fails.join('\n  ') : 'Paket vollständig: alle benötigten Dateien und Module vorhanden.');
process.exit(fails.length ? 1 : 0);
