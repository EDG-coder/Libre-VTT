# Contribuire a Automazioni di combattimento / Combat automations / Contributing

Grazie dell'aiuto! / Thanks for helping! Maintained by @EDG-coder.

## Segnalare un errore o dare un parere / Report a bug or give feedback
- Il modo più facile / Easiest: il post del plugin nel forum Discord (link in the plugin's page on https://libre-vtt.pages.dev/plugin/).
- Oppure / Or: https://github.com/EDG-coder/Libre-VTT/issues
- Scrivi sempre / Always say: versione del plugin (1.4.4) e di LIBRE VTT, dispositivo e browser, cosa hai fatto, cosa ti aspettavi, cosa è successo. Uno screenshot aiuta. / plugin and LIBRE VTT versions, device and browser, what you did, what you expected, what happened. A screenshot helps.

## Proporre una modifica / Propose a change
1. Prima di lavorare, scrivi nel forum o in una issue cosa vuoi cambiare. / Before working, say in the forum or an issue what you want to change.
2. Fork, ramo con nome descrittivo, cambia solo la cartella di questo plugin. / Fork, descriptive branch, change only this plugin's folder.
3. Alza `version` in `plugin.json` e aggiorna il README, poi `node sviluppo/strumenti/catalogo/catalogo.js indice` e `check`. / Raise `version`, update the README, run `indice` and `check`.
4. Firma ogni commit (`git commit -s`, nome utente GitHub). / Sign every commit.
5. Apri la pull request (modulo `?template=plugin.md`): l'amministratore del catalogo rivede ogni aggiornamento. / Open the pull request: the catalogue admin reviews every update.

## Regole / Rules
- Il contributo è pubblicato con la licenza del plugin (AGPL-3.0-or-later). / Your contribution is published under the plugin's licence.
- Niente testi, immagini o suoni dei manuali ufficiali con copyright o senza diritti. / No copyrighted rulebook text, nor images or sounds you have no right to.
- Niente codice che scarica o esegue altro codice, niente raccolta di dati dei giocatori. / No code that downloads or runs other code, no collecting of players' data.
- Gentilezza: valgono le regole del server Discord. / Be kind: the Discord server rules apply.
