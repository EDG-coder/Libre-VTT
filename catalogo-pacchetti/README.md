# Libreria dei pacchetti extra

Una cartella per pacchetto, con `pacchetto.json` e i suoi file. Il workflow «Sito web» li pubblica in
`/pacchetti/`; il programma li scarica da lì su richiesta e li tiene sul computer.

`pacchetto.json`: `id` (come la cartella), `tipo` (`stile`, `mappe`, `suoni`), `versione`, `nome` e `descrizione`
(`it`, `en`), `autore`, `licenza`, `anteprima` (immagine, facoltativa), `contenuto`:

| tipo | voci ammesse | file | campi in più |
|---|---|---|---|
| `stile` | `oggetto`, `terreno` | png, webp, jpg (max 2 MB) | `w` (caselle); `scala`, `base` (`base` o `carta`), `blocca` |
| `mappe` | `mappa` | `.libre-scena.zip`, `.dd2vtt` (max 25 MB) | `anteprima` |
| `suoni` | `effetto`, `musica` | mp3, ogg, wav, m4a (10 MB effetti, 25 MB musica) | |

Ogni voce ha `tipo`, `file` e `nome` (`it`, `en`). Solo dati: niente codice, pagine o SVG. Ogni pacchetto deve
avere una licenza che permetta di ridistribuirlo; niente materiale dei manuali ufficiali.
Per aggiornare un pacchetto si cambiano i file e si aumenta `versione`.

Le regole sono in `condiviso/pacchetti-regole.js`; la prova è `node sviluppo/prove/libreria-di-prova.mjs`.

Una voce può avere `autore` e `licenza` suoi (le mappe della comunità).

## Aggiungere una mappa ricevuta sul Discord

1. Chiedi all'autore il file della scena (nel tavolo: clic destro sulla scena, «Esporta scena») o il `.dd2vtt`, e la
   conferma che la mappa è sua (o può condividerla) e che accetta la licenza CC BY 4.0.
2. Lancia:

       node sviluppo/strumenti/pacchetti/aggiungi-mappa.mjs "La torre.libre-scena.zip" \
         --pacchetto mappe-della-comunita --nome "La torre" --nome-en "The tower" --autore "Nome dell'autore" --accetta

3. Apri la mappa nel VTT e guardala (niente materiale ufficiale o altrui, niente contenuti inadatti), poi PR e
   «Sito web».
