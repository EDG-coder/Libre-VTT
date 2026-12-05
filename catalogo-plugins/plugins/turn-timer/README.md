# Timer del turno / Turn timer

Plugin per LIBRE VTT (accesso completo: app desktop). Mostra un timer sotto la barra dei turni e sotto i pulsanti
dei plugin; si sposta in basso da solo quando l'elenco dei turni si apre, quindi non li copre mai.

- Play/pausa avviano e fermano · il tasto con le frecce riparte dal tempo impostato · la clessidra imposta il tempo · la campanella accende o spegne il suono a fine tempo
- Tempo: `90` (secondi), `1:30`, `2m`, `1m30`, `45s`. Il tempo scelto resta salvato su questo computer.
- Chat: `/timer` mostra o nasconde il riquadro · `/timer 1:30` imposta quel tempo e lo avvia.
- Di base il timer è locale: ogni giocatore che lo attiva ha il proprio.
- Sincronizzazione (solo in una partita in rete, solo il master): il tasto con la catena fa seguire il tuo timer a tutti i giocatori che hanno il plugin. Finché è attiva solo il master lo comanda; spenta, ognuno torna al suo. I messaggi viaggiano come righe di chat invisibili che il plugin nasconde (chi non ha il plugin vede una riga vuota); ognuno cancella da solo le proprie righe pochi secondi dopo (il master tiene solo l'ultima finché la sincronizzazione è accesa), e mai quelle degli altri.
- Accesso completo: serve per disegnare il riquadro, per l'audio e, nella sincronizzazione, per agganciare le funzioni della chat (`addChat`, `msgEl`, `netHandle`) con cui nasconde le righe invisibili. Se il tavolo non le ha, il timer resta locale.

Installazione: ⚙ › Plugin › Gestisci plugin › Installa da .zip…, poi spunta il plugin (due avvisi, scrivi il nome).
