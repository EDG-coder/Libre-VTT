#!/usr/bin/env python3
"""Scrive «app-files.json»: per ogni file del programma l'impronta SHA-256, così l'app può aggiornare solo i file cambiati.

    python3 sviluppo/strumenti/aggiornamenti/crea-elenco.py <uscita.json> <versione>

Usa la stessa lista di file degli installatori (pacchetti/installer/crea-installer.py). Lo lancia il workflow «Rilascio»
prima di fare SHA256SUMS.txt (che viene firmato): l'app si fida dell'elenco solo se la firma è giusta.
Per obbligare tutti a passare dall'installatore intero (per esempio se cambia Node) metti «--minimo X.Y.Z»:
chi ha una versione più vecchia di quella scarica l'installatore."""
import hashlib, importlib.util, json, os, sys

QUI = os.path.dirname(os.path.abspath(__file__))
s = importlib.util.spec_from_file_location('c', os.path.join(QUI, '..', '..', '..', 'pacchetti', 'installer', 'crea-installer.py'))
c = importlib.util.module_from_spec(s); s.loader.exec_module(c)
args = [a for a in sys.argv[1:] if not a.startswith('--')]
minimo = sys.argv[sys.argv.index('--minimo') + 1] if '--minimo' in sys.argv else None
if minimo in args: args.remove(minimo)
if len(args) != 2:
    sys.exit(__doc__)
uscita, versione = args[0], args[1].lstrip('v')
files = {}
for disco, rel in c.file_programma():
    with open(disco, 'rb') as f:
        dati = f.read()
    voce = {'sha256': hashlib.sha256(dati).hexdigest(), 'byte': len(dati)}
    if os.access(disco, os.X_OK): voce['exe'] = True
    files[rel] = voce
elenco = {'versione': versione, 'files': dict(sorted(files.items()))}
if minimo: elenco['minimo'] = minimo
with open(uscita, 'w') as f:
    json.dump(elenco, f, indent=1)
print(f'{len(files)} file nell\'elenco ({sum(v["byte"] for v in files.values()) // 1024} KB)')
