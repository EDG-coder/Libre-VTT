## What's new in 26.12.4

Versions are now named after the date (year.month.day): this one is 26.12.4, after 3.12.1.

**New**
- **Documents:** a new tab with a text editor (headings, bold, italic, fonts, lists, collapsible sections). Documents can be private (this device only) or shared in the game: whoever creates one chooses who can see and who can edit, and everyone can write together in real time with coloured cursors. The master sees and edits everything.
- **Run the game from the website:** the master can open `/gioca/?master` and run a game with nothing installed, keeping the campaign in a folder on their computer (Chrome and Edge write to it live; other browsers use a .zip). Players join as usual.
- **Controller (beta):** play with a gamepad: cursor mode, a key bar for Xbox and PlayStation, the **A** button opens the token menu, drop-down lists, vibration, and an on-screen keyboard (in its own settings section). The pointer is always visible on consoles.
- **New icons:** the program's emoji are replaced by line icons that look the same everywhere. What players write (chat, notes, names, documents) is untouched.
- **Automatic updates:** ⚙ › Updates: Never, Ask or Always (desktop), with how often to check and "Update tonight". Silent installs need a valid signature; the previous version is kept and restored if the install fails.
- **Concentration** box next to Reaction on the Standard and Open sheets: it ticks itself when you cast a concentration spell and clears at 0 HP.
- **Huge maps:** with background resolution on "Original", maps over 8192 px are saved as a preview plus 2048 px tiles at full resolution.
- **Guided tutorial** covers the new things: controller (beta), on-screen keyboard, Documents, updates, tiled maps, Concentration.

**At the table**
- **Settings in 4 groups** (Game, Just for you, Campaign, Scene), a gear on tool windows that opens the right section, and search by keyword.
- **Tool bar** on the left stays in one column with smaller keys on low windows; choose the key size in Settings › Look; dragging a button no longer breaks an open window.
- **Tokens:** snapping keeps the position inside the cell, plus "Center in the cell".
- **Windows:** the ✕ always closes them (turn order as a player included); the scene border keeps a constant thickness while you pan.
- **Faster pan and zoom:** tools are no longer recalculated at every movement.

**Sheets and look**
- PDF sheet: name in the ribbon, equipment and features in the right place, first feature in the racial traits.
- Phones and tablets: fixes to turns, handles, zoom, music and the dice window.
- Tabs with line icons, purple buttons, campaign actions in a grid.

**Fixes and server**
- Safari without WebP: images fall back to PNG instead of failing.
- The launcher writes its log in the terminal and can open the game in a normal browser tab (`LIBRE_FINESTRA=browser`).
- The installer is cleaned up after an update, and fewer files in each release.
- Saving default settings no longer fails with a 409 error; the game server serves deposit images from the right path; fixes for CodeQL alerts.
- The 600 MB build folder is no longer tracked in git.

**For plugin authors:** plugins that ask for `"libreVtt": "^3.8"` will no longer load, because the major number is now 26. Use `">=3.8"`.

## Novità della 26.12.4

Le versioni ora si chiamano come la data (anno.mese.giorno): questa è la 26.12.4, dopo la 3.12.1.

**Nuovo**
- **Documenti:** una nuova linguetta con un editor di testo (titoli, grassetto, corsivo, font, elenchi, sezioni ripiegabili). I documenti possono essere privati (solo su questo dispositivo) o condivisi nella partita: chi li crea sceglie chi vede e chi modifica, e si scrive insieme in tempo reale con i cursori colorati. Il master vede e modifica tutto.
- **Condurre la partita dal sito:** il master può aprire `/gioca/?master` e condurre una partita senza installare niente, con la campagna in una cartella del suo computer (Chrome e Edge ci scrivono in diretta; gli altri browser usano un .zip). I giocatori entrano come sempre.
- **Controller (beta):** si gioca col joypad: modalità cursore, barra dei tasti per Xbox e PlayStation, il tasto **A** apre il menu del segnalino, liste a tendina, vibrazione e tastiera sullo schermo (in una sezione delle impostazioni tutta sua). Sulle console il puntatore si vede sempre.
- **Icone nuove:** le emoji del programma sono sostituite da icone a linea che si vedono uguali dappertutto. Quello che scrivono i giocatori (chat, note, nomi, documenti) non cambia.
- **Aggiornamenti automatici:** ⚙ › Aggiornamenti: Mai, Chiedi o Sempre (computer), con ogni quanto controllare e «Aggiorna stanotte». L'installazione silenziosa richiede una firma valida; la versione precedente resta da parte e torna se l'installazione fallisce.
- Casella **Concentrazione** accanto a Reazione nelle schede Standard e Open: si spunta da sola quando usi un incantesimo a concentrazione e si toglie a 0 PF.
- **Mappe enormi:** con la risoluzione degli sfondi su «Originale», le mappe oltre 8192 px si salvano come anteprima più pezzi da 2048 px a piena risoluzione.
- Il **tutorial guidato** spiega le novità: controller (beta), tastiera sullo schermo, Documenti, aggiornamenti, mappe a pezzi, Concentrazione.

**Al tavolo**
- **Impostazioni in 4 gruppi** (Partita, Solo per te, Campagna, Scena), una rotellina nelle finestre degli strumenti che apre la sezione giusta, e ricerca per parole chiave.
- **Barra degli strumenti** a sinistra in una sola colonna con tasti più piccoli nelle finestre basse; la dimensione dei tasti si sceglie in Impostazioni › Aspetto; trascinare un pulsante non rompe più una finestra aperta.
- **Segnalini:** l'aggancio mantiene la posizione nella casella, più «Centra nella casella».
- **Finestre:** la ✕ le chiude sempre (anche l'ordine dei turni da giocatore); il bordo della scena resta dello stesso spessore mentre sposti la vista.
- **Pan e zoom più leggeri:** gli strumenti non si ricalcolano a ogni movimento.

**Schede e aspetto**
- Scheda PDF: nome nel nastro, equipaggiamento e privilegi al posto giusto, primo privilegio nei tratti razziali.
- Telefoni e tablet: correzioni a turni, maniglie, zoom, musica e finestra dei dadi.
- Linguette con icone a linea, pulsanti viola, azioni delle campagne in griglia.

**Correzioni e server**
- Safari senza WebP: le immagini passano in PNG invece di dare errore.
- Il lanciatore scrive il registro nel terminale e può aprire il gioco in una scheda del browser normale (`LIBRE_FINESTRA=browser`).
- L'installatore viene ripulito dopo un aggiornamento, e ci sono meno file in ogni release.
- «Salva» delle impostazioni predefinite non dà più l'errore 409; il server di gioco serve le immagini del deposito dal percorso giusto; chiusi gli avvisi di CodeQL.
- La cartella di compilazione da 600 MB non è più tracciata in git.

**Per chi scrive plugin:** i plugin che chiedono `"libreVtt": "^3.8"` non si caricano più, perché il primo numero ora è 26. Usare `">=3.8"`.
