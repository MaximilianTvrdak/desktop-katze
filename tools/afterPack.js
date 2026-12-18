// Setzt nach dem Packen Symbol und Versionsinfos der Windows-.exe (ohne Wine).
const fs = require('fs');
const path = require('path');
exports.default = async function (context) {
  if (context.electronPlatformName !== 'win32') return;
  // Nicht benötigte Grafik-Komponente (nur für WebGPU) entfernen -> kleinerer Installer
  for (const f of ['dxcompiler.dll', 'dxil.dll']) { try { fs.unlinkSync(path.join(context.appOutDir, f)); } catch (_) {} }
  const ResEdit = await import('resedit');
  const exe = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.exe');
  const exeObj = ResEdit.NtExecutable.from(fs.readFileSync(exe));
  const res = ResEdit.NtExecutableResource.from(exeObj);
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, lang, iconFile.icons.map(i => i.data));
  const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  const vi = vis.length ? vis[0] : ResEdit.Resource.VersionInfo.createEmpty();
  const v = context.packager.appInfo.version.split('.').map(Number);
  vi.setFileVersion(v[0], v[1], v[2], 0); vi.setProductVersion(v[0], v[1], v[2], 0);
  const langs = vi.getAllLanguagesForStringValues();
  const target = langs.length ? langs[0] : { lang: 1033, codepage: 1200 };
  vi.setStringValues(target, {
    ProductName: 'Desktop-Katze', FileDescription: 'Desktop-Katze', CompanyName: 'Desktop-Katze',
    OriginalFilename: 'Desktop-Katze.exe', InternalName: 'Desktop-Katze', LegalCopyright: '',
    FileVersion: context.packager.appInfo.version, ProductVersion: context.packager.appInfo.version
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exeObj);
  fs.writeFileSync(exe, Buffer.from(exeObj.generate()));
  console.log('  • Symbol & Versionsinfo gesetzt:', path.basename(exe));
};
