# Libre-VTT: guida rapida per Claude

Tavolo virtuale (VTT) in Node 22+, **zero dipendenze** (niente `npm install`, non aggiungerne), front-end in JS puro senza bundler. Lingua del codice e dell'interfaccia: italiano.

## Avvio e prove
- `npm start`: campagna nuova su http://localhost:3000. `npm run app`: home con campagne salvate. `npm run server`: server senza finestre.
- Non c'è una suite di test. Script in `sviluppo/prove/*.mjs` (partita-di-prova, documenti, ponte, relay). Per l'interfaccia usare Chromium/Playwright e provare il codice prima di dire che va.
- Sul Mac dell'utente provare solo in `~/libre-vtt-prova`, con Terminale visibile. Non toccare `Libre-VTT-mobile`. Evitare cartelle in iCloud (Desktop/Documenti).

## Mappa
- `web/`: front-end servito così com'è. `index.html` (tavolo; **l'ordine dei `<script>` conta**), `launcher.html`, `panel.html`.
  - `js/base/`: `script.js` (cuore: stato, scene, token), `net.js` (rete), `extras.js` (chat), `finestre.js`, `i18n.js` + `lingua-en.js`, `icone.js`, `controller.js`.
  - `js/mappa/` (nebbia, luce, movimento, griglia), `js/schede/` (schede personaggio), `js/regole/` (regole, compendio, import manuali), `js/plugins/`.
  - `js/strumenti/`: dadi3d, musica, turni, note, documenti, **`tutorial-passi.js` / `tutorial-en.js`**.
- `server/`: `server.js` (HTTP e API), `game-server.js` (stato di gioco), `launcher.js`, `relay-host.js`, `offline-ponte.js`, `aggiornatore.js`, `plugins.js`.
- `condiviso/`: codice usato da server e browser. `relay/`: Worker Cloudflare. `sistemi/`: regole (compendio = solo SRD 5.1).
- `sviluppo/sito-web/`: genera il sito (`costruisci.mjs`); una funzione nuova va controllata anche nella versione web. `sviluppo/strumenti/`: utilità.
- `pacchetti/`: installer, Mac, mobile, uffa-link (Rust). `plugins-inclusi/`, `examples/plugins/`, `docs/plugins.md`.
- `.github/`: `novita.md`, `workflows/` (rilascio, sito-web, app), `pull_request_template.md`.

## Regole fisse
- **Ogni nuova funzione aggiorna il tutorial guidato**: passi in `web/js/strumenti/tutorial-passi.js`, inglese in `tutorial-en.js`.
- Ogni testo dell'interfaccia passa da `tr('frase italiana')`; l'inglese va in `web/js/base/lingua-en.js` (chiave = frase italiana, `{nome}` come segnaposto).
- Icone: nel codice `⟦nome⟧`, da passare solo da `IC.rich/put/h/el/piano`. Mai in `textContent`, `alert` o `confirm`.
- Mai testo dei manuali ufficiali con copyright nel repo (solo SRD con attribuzione). Strumenti locali che leggono i PDF dell'utente vanno bene.
- **Nessuna release** se l'utente non la chiede esplicitamente, e non per una sola correzione. Versioni a data `YY.M.D` senza zeri (es. 26.12.4); `package.json` = numero del tag.
- `.github/novita.md`: novità in inglese, con sotto l'italiano.
- Il «cruscotto» Cloudflare non si tocca. Limite 50 MP delle immagini: non toccare.
- Modifiche grafiche al sito o all'interfaccia: foto di anteprima e attendere conferma.
- PR: seguire `.github/pull_request_template.md`; le PR le unisce l'utente. Il ramo `plugin-catalogo-sito` è fuori release: le PR di quel lavoro vanno verso quel ramo, non verso main.
- Risposte brevi, non prolisse.
- se hai dubbi non improvvisare, a meno che non ti è stato detto esplicitamente devi chiedere domande e conferme
- se hai un suggerimento di miglioria puoi dirlo ma l'ultima parola la deve avere sempre l'utente
