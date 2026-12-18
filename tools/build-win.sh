#!/bin/bash
# Baut die Windows-Version: portable ZIP (electron-builder) + Installer (NSIS)
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
rm -rf dist
npx electron-builder --win --x64 --config.win.target=zip
node tools/verify-package.js
SIZEKB=$(du -sk dist/win-unpacked | cut -f1)
makensis -V2 -DROOT="$PWD" -DSRC="$PWD/dist/win-unpacked" -DOUTFILE="$PWD/dist/Desktop-Katze-Setup-$VERSION.exe" -DVERSION="$VERSION" -DSIZEKB="$SIZEKB" tools/installer.nsi
ls -la dist/*.exe dist/*.zip
# Update-Infos für die automatische Aktualisierung
node -e "
const fs=require('fs'),c=require('crypto');const f='dist/Desktop-Katze-Setup-$VERSION.exe';const b=fs.readFileSync(f);
fs.writeFileSync('dist/version.json',JSON.stringify({version:'$VERSION',file:'Desktop-Katze-Setup.exe',size:b.length,sha256:c.createHash('sha256').update(b).digest('hex')},null,2));
console.log('version.json geschrieben');"
