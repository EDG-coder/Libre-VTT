# Accessibility

LIBRE VTT wants to be usable by as many players and masters as possible. This page says honestly what works
today, what does not, and how to report it.

## Where it works

- Apps for Windows 10/11, macOS (Apple Silicon and Intel), Linux (x64, ARM64, RISC-V), Android 7+ and iPhone; or
  in a modern browser at the local address; players can also join from the website.
- Interface in Italian and English.

## What is already there

- Everything below is gathered in Settings › For me › **Accessibility**.
- Dark, light or system theme. In the light theme the toolbars and tool windows are light too.
- **High contrast**: follows the device’s «Increase contrast» until you change it by hand.
- **Reduce motion**: follows the device until you change it by hand.
- **Signals that do not rely on colour** (off by default): notches and a word on the hit point bar, a dashed circle
  on whoever has the turn.
- **Spoken map**: Alt+Shift+M says who is around, at what distance and in which direction; Alt+Shift+N goes
  through the tokens one at a time; Alt+Shift+T says whose turn it is; `/mappa` in chat. It only reads what you can
  see: fog, darkness and the hidden layer stay secret.
- Many commands have keyboard shortcuts: arrows to move tokens, Delete, Ctrl/Cmd+C and V, Ctrl/Cmd+Z; dice can
  also be rolled by typing in chat (`/r 1d20+5`).
- The main buttons and panels have a label readable by screen readers.
- **Built-in voice** (no service, it uses the device's own speech synthesis): the first time you open the app it
  asks whether to keep the **screen reader** (it reads what you move to with Tab, tap or rest the mouse on, the
  windows that open, notices and new chat messages) or only a **chat reader** that reads new messages aloud and
  can be switched off with the 🔊 button next to «Send». You can change it from the ⚙ gear in the home and in the
  table's Settings › «Voice and screen reader» (voice, speed, pitch, volume). Shortcuts: Alt+Shift+L reads the
  screen, Alt+Shift+S the selected text, Alt+Shift+P pauses, Esc stops; in chat `/leggi` and `/silenzio`.
  If you already use VoiceOver, TalkBack or NVDA, choose «No voice»: the chat is also marked as a live log, so
  system screen readers announce new messages on their own.
- Map and text zoom with the browser or system controls.

## Known limits

- **The map is graphical**: the spoken map reads tokens, not walls, doors, drawings or the picture itself.
- Some actions need dragging with the mouse or a finger (moving windows, drawing fog, resizing).
- Some states still use colour only unless you turn on the signals that do not rely on colour.
- The parchment-style sheets have small text on a light background; high contrast does not restyle the sheets, and
  does not apply to the home screen yet.

## Reporting a barrier

Open an [issue](https://github.com/EDG-coder/Libre-VTT/issues/new/choose) with the «Problem» form and write
«Accessibility» in the title. Tell us what you wanted to do, with which aid (screen reader, keyboard,
magnification…) and on which system. Barriers come before new features.
