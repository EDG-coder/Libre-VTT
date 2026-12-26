# Prototipo Electron (Mac)

Ramo di prova del 20 dicembre 2026. Non è unito a `main` e non è una release.

## Cosa c'è
- Guscio e script in `pacchetti/electron/`: avvia `server/launcher.js` con il Node di Electron e apre la sua pagina in una finestra propria.
- Piccole modifiche a `server/launcher.js`, `server/aggiornatore.js` e `web/js/base/voce.js` (quest'ultima è già in `main`).
- Dati e campagne a parte, in «Application Support/LIBRE VTT Prototipo»; porta 4170.

## Versione
Electron **45.8.2**, solo Apple Silicon (arm64).

## Come si costruisce
Su un Mac con Apple Silicon e `python3`:

1. Scaricare `electron-v45.8.2-darwin-arm64.zip` e `SHASUMS256.txt` dalle release ufficiali di Electron e verificare l'impronta.
2. Estrarre lo zip con `ditto -x -k <zip> <cartella-motore>`.
3. Dalla radice del repository:

```bash
bash pacchetti/electron/crea-dmg-electron.sh <cartella-motore>/Electron.app <cartella-di-uscita>
```

Lo script firma l'app solo in locale (firma «ad hoc», senza notarizzazione).

## Cosa funziona (provato il 20 dicembre)
- Apertura di campagna e tavolo, chiusura.
- Richieste di testo, conferma e avviso, rifatte nello stile del tavolo (in Electron `prompt` non esiste).

## Cosa manca o non è provato
- Aggiornamento automatico del motore, con ritorno al precedente se qualcosa si rompe.
- Gli aggiornamenti dell'app sono spenti nel prototipo.
- Windows, e una scelta per Linux.
- Passaggio dall'app attuale senza perdere campagne e impostazioni.
- Gioco a distanza: non provato.
- Versione «legacy» con l'avvio di oggi, per i computer più vecchi.

## Misure (indicative)
| | App di oggi | Prototipo |
|---|---|---|
| Avvio a caldo | circa 0,65 s | circa 0,4–0,6 s |
| Primo avvio | 2,5 s | 3,4 s |
| Peso del `.dmg` | 44,6 MiB | circa 110 MiB |

Per «oggi» è stato avviato il server da una copia di prova, non l'app installata. Non misurati: avvio dopo il riavvio del Mac e rimbalzo dell'icona.
