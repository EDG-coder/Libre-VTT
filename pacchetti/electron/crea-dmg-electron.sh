#!/bin/bash
# Prototipo: crea «LIBRE VTT Prototipo.app» e il .dmg (Apple Silicon) partendo da un Electron.app già scaricato.
#   bash pacchetti/electron/crea-dmg-electron.sh <Electron.app> <cartella-di-uscita>
set -euo pipefail
R="$(cd "$(dirname "$0")/../.." && pwd)"; E="$1"; U="$2"
NOME="LIBRE VTT Prototipo"; APP="$U/$NOME.app"; C="$APP/Contents"
rm -rf "$APP"; mkdir -p "$U"; ditto "$E" "$APP"
rm -f "$C/Resources/default_app.asar"
mkdir -p "$C/Resources/app" "$C/Resources/vtt"
cp "$R"/pacchetti/electron/{package.json,main.js,preload.js,preload-domanda.js,domanda.html} "$C/Resources/app/"
# gli stessi file dell'app di oggi (elenco di crea-installer.py), senza le cartelle di compilazione
python3 - "$R" "$C/Resources/vtt" <<'PY'
import importlib.util, os, shutil, sys
s = importlib.util.spec_from_file_location('c', sys.argv[1] + '/pacchetti/installer/crea-installer.py'); c = importlib.util.module_from_spec(s); s.loader.exec_module(c)
for disco, rel in c.file_programma():
    if '/target/' in rel: continue
    os.makedirs(os.path.dirname(os.path.join(sys.argv[2], rel)), exist_ok=True)
    shutil.copyfile(disco, os.path.join(sys.argv[2], rel))
PY
printf '{\n  "repo": "EDG-coder/Libre-VTT"\n}\n' > "$C/Resources/vtt/rilascio.json"
cp "$R/pacchetti/mac/AppIcon.icns" "$C/Resources/AppIcon.icns"
P="$C/Info.plist"
plutil -replace CFBundleName -string "$NOME" "$P"
plutil -replace CFBundleDisplayName -string "$NOME" "$P"
plutil -replace CFBundleIdentifier -string app.librevtt.prototipo "$P"
plutil -replace CFBundleIconFile -string AppIcon.icns "$P"
codesign --force --deep --sign - "$APP"
S="$U/dmg"; rm -rf "$S"; mkdir "$S"; ditto "$APP" "$S/$NOME.app"; ln -s /Applications "$S/Applications"
rm -f "$U/LIBRE-VTT-Prototipo-arm64.dmg"
hdiutil create -quiet -volname "$NOME" -srcfolder "$S" -ov -format ULMO "$U/LIBRE-VTT-Prototipo-arm64.dmg"
rm -rf "$S"
du -sh "$APP" "$U/LIBRE-VTT-Prototipo-arm64.dmg"
