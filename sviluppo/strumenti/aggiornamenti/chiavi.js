#!/usr/bin/env node
'use strict';
// La firma degli aggiornamenti: serve all'app per installare da sola («Sempre») senza fidarsi solo di GitHub.
//
//   node sviluppo/strumenti/aggiornamenti/chiavi.js crea
//       fa una coppia di chiavi: la pubblica va in server/chiave-aggiornamenti.pub (si pubblica con il codice),
//       la privata la scrive in «chiave-privata-aggiornamenti.pem» nella cartella da cui lanci il comando:
//       NON va nel repository. Il suo testo va nel segreto «AGGIORNAMENTI_CHIAVE» di GitHub
//       (Settings › Secrets and variables › Actions); poi cancella il file.
//   AGGIORNAMENTI_CHIAVE="$(cat chiave-privata-aggiornamenti.pem)" node sviluppo/strumenti/aggiornamenti/chiavi.js firma <file>
//       scrive su stdout la firma (base64) del file: lo fa il workflow «Rilascio» per SHA256SUMS.txt.
//
// Senza il segreto la release esce lo stesso, ma senza firma: l'app non installa da sola e chiede.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const [cmd, file] = process.argv.slice(2);
if (cmd === 'crea') {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pub = path.join(__dirname, '..', '..', '..', 'server', 'chiave-aggiornamenti.pub');
  fs.writeFileSync(pub, publicKey.export({ type: 'spki', format: 'pem' }));
  fs.writeFileSync('chiave-privata-aggiornamenti.pem', privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  console.log('Chiave pubblica: ' + pub + '\nChiave privata:  ' + path.resolve('chiave-privata-aggiornamenti.pem') + '\nOra: mettila nel segreto AGGIORNAMENTI_CHIAVE di GitHub e poi cancella il file.');
} else if (cmd === 'firma' && file) {
  const pem = process.env.AGGIORNAMENTI_CHIAVE;
  if (!pem) { console.error('Manca AGGIORNAMENTI_CHIAVE.'); process.exit(1); }
  process.stdout.write(crypto.sign(null, fs.readFileSync(file), crypto.createPrivateKey(pem)).toString('base64') + '\n');
} else { console.error('Uso: chiavi.js crea | chiavi.js firma <file>'); process.exit(1); }
