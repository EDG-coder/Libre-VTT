# LIBRE VTT plugins

A plugin adds or changes something on the table: colours, compendium packs, chat commands, buttons, rules. They
are managed from the ⚙ gear on the home screen: *Settings › Plugin › 🧩 Manage plugins*.

## Your first plugin in 2 minutes

1. Home › ⚙ › *Manage plugins* › pick the `empty-plugin` template › **＋ Create**. The new folder opens.
2. Tick the plugin in the list. Open the table and type `/hello` in chat.
3. Change `client.js` or `locales/en.json`, then untick and tick it again: the table takes the new version.

## The folder

A plugin is a folder inside *Documents › LIBRE VTT › Plugins* (on phones, inside the app). Everything is optional
except `plugin.json`:

```
my-plugin/
  plugin.json          required
  style.css            a theme
  client.js            the code (sandbox or full access)
  locales/it.json      the texts players see, one language per file
  locales/en.json
  data/compendium/<pack>/pacchetto.json   compendium packs, in the same format as the campaigns' ones
  images/              images used by the theme
  README.md
```

It is shared as a folder or as a `.zip` (*Install from .zip…*: if there is already a plugin with the same `id`,
the old one goes into `Plugins/.cestino`, the bin).

To take a plugin off the list, press 🗑 on its row and confirm: its folder is moved to the system Trash
(the Recycle Bin on Windows; nothing is erased, you can put it back in the plugins folder) and LIBRE VTT forgets it was applied and any consent given to it.
Templates are not touched: you can always create a new plugin from them. In the phone and tablet apps the
plugins included in the app cannot be deleted, only switched off.

## plugin.json

Code, field names and function names are in English; the texts players see can have one version per language.

```json
{
  "id": "travel-weather",
  "name": { "it": "Meteo di viaggio", "en": "Travel weather" },
  "description": { "it": "Il tempo che fa, tirato a ogni giornata di viaggio.", "en": "The weather, rolled for each day of travel." },
  "version": "1.0.0",
  "author": "Mario",
  "license": "MIT",
  "libreVtt": ">=3.8",
  "access": "sandbox",
  "permissions": ["chat.write", "chat.commands", "ui.buttons"]
}
```

| Field | What it is |
| --- | --- |
| `id` | Lowercase, no spaces: `a-z`, `0-9`, `.`, `_`, `-` |
| `name`, `description` | A text, or one text per language |
| `version` | `1.0.0` |
| `libreVtt` | The LIBRE VTT versions it works with: `>=3.8`, `>=3.8 <4`, `^3.8` |
| `eta`, `etaMotivi` | Recommended age (`3`, `7`, `12`, `16`) and why, in `it` and `en`; used by child mode (criteria in [plugin-contributing-template.md](plugin-contributing-template.md)) |
| `filtro` | 16+ only: `{ "salta": true, "motivo": {…} }` asks the player not to filter the texts the plugin writes |
| `api` | The plugin API version (today `1`) |
| `access` | `sandbox` (normal) or `full` (full access, with the two warnings) |
| `permissions` | Only for `sandbox`: `chat.read`, `chat.write`, `chat.commands`, `ui.buttons`, `ui.notify`, `game.read`, `game.write`, `plugin.net` |
| `requires` | Other plugins needed: `{ "calendar": ">=1.2" }` |
| `after` | Plugins to apply before this one: `["parchment-theme"]` |
| `conflicts` | Plugins that cannot be applied together with this one |
| `style`, `client` | If the files are not called `style.css` and `client.js` |
| `scope` | `client` (normal) or `network` if the plugin changes what or how the table communicates |

If something is wrong (a missing file, a dependency, the consent), the manager writes it under the plugin.

## A theme (style.css)

The stable way to change the look is the table's variables:

```css
:root, :root[data-theme="dark"], :root[data-theme="light"] {
  --bg: #d9c7a1; --panel: #efe3c6; --panel-2: #e6d6b2; --panel-3: #dccaa2; --line: #b59d6e;
  --text: #2b1d0e; --text-soft: #4a3720; --muted: #6f5a3c;
  --msg: #e6d3ac; --roll-bg: #e9d9b5; --roll-text: #7a2e12;
  --hint-bg: rgba(239, 227, 198, .85); --hint-text: #4a3720;
  --accent: #8a3b12; --board-fill: #efe3c6;
}
```

You can also use the table's classes, but they can change from one version to the next. The CSS cannot load
anything from the internet: `@import` and `url(https://…)` are removed. Images go in the plugin folder
(`url("images/paper.webp")`). Plugin themes come after the table's styles, in the order of the list.

## The code (client.js)

`client.js` is a JavaScript module that exports `activate(vtt)` and, if needed, `deactivate(vtt)`.

```js
export function activate(vtt) {
  vtt.on('chat.message', msg => { /* every new message, rolls included */ });
  vtt.commands.add('coin', args => vtt.chat.write(vtt.t('coin', { side: 'heads' })));
  vtt.ui.button({ label: '🪙', title: vtt.t('coin.button'), onClick: () => vtt.chat.write('…') });
  vtt.ui.notify(vtt.t('hello'));
  vtt.storage.set('count', 1);           // plugin data, stays on this computer
}
export function deactivate(vtt) {}
```

| | Sandbox | Full access |
| --- | --- | --- |
| Where it runs | An invisible frame, with no origin and no internet | Inside the table page |
| What it can do | Only the API below, with the declared permissions | Everything: the API, `vtt.hook(...)` and anything in the page |
| Calls | Asynchronous (they return a Promise) | Synchronous |
| Before applying it | The permissions are shown | Two warnings, the plugin's name must be typed |
| Files | Just one (`client.js`, no `import`) | It can import other files from its folder |

### The API (`vtt`)

| Function | Permission (sandbox) | What it does |
| --- | --- | --- |
| `vtt.id`, `vtt.lang` | — | The plugin's id, the table's language (`it`, `en`) |
| `vtt.t(key, {values})` | — | The text from `locales/<language>.json` (if missing: English, then the key itself). `{name}` becomes the value |
| `vtt.on('chat.message', fn)` | `chat.read` | Every new message: `{ kind, text, label, total, rolls, sides, mod, by, secret, provisional, id }` |
| `vtt.on('scene.changed', fn)` | — | The scene changed: `{ id }` |
| `vtt.chat.write(text)` | `chat.write` | Writes in chat on behalf of whoever uses the plugin |
| `vtt.commands.add(name, fn, info)` | `chat.commands` | `/name arguments` in chat calls `fn(arguments, text)` instead of sending the message. `info` (optional, a string or `{ description, usage }`) is shown in the chat suggestions menu and in `/help` |
| `vtt.ui.button({ label, title, onClick, haptic })` | `ui.buttons` | A button at the top centre of the table. `haptic` (optional) sets how it feels on phones, see [Haptic touch](#haptic-touch) |
| `vtt.ui.notify(text)` | `ui.notify` | A notice that disappears after 5 seconds |
| `vtt.storage.get(k)`, `vtt.storage.set(k, v)` | — | Plugin data on this computer |
| `vtt.haptics.set(selector, how)`, `vtt.haptics.tap(how)` | full access only | Haptic touch of any button of the table (see below) |
| `vtt.hook(name, { before, replace, after })` | full access only | Hooks into a table function (see below) |
| `vtt.registry.list()` | full access only | All the functions you can hook into |
| `vtt.onCleanup(fn)` | full access only | `fn` is called when the plugin is removed |

### Haptic touch

In the phone apps every button clicks under the finger, with a strength and sharpness computed from the button and the
touch. A plugin can say how its buttons feel. `how` is:

- `false`: silent;
- `'light'`, `'medium'` or `'heavy'`;
- `{ strength, sharpness }`, both from 0 to 1 (what you leave out stays computed).

```js
// both kinds: your own button
vtt.ui.button({ label: '💥', onClick: boom, haptic: 'heavy' });

// full access only: any button of the table, by CSS selector; the last rule wins
const off = vtt.haptics.set('#diceTypes button', { sharpness: 1 });
vtt.haptics.set('.myButton', (element, event) => ({ strength: event.width > 40 ? 0.9 : 0.4 }));   // decided on the spot
vtt.haptics.tap({ strength: 0.8, sharpness: 0.3 });                                              // a tap of your own
```

In your own HTML (full access) `data-aptico="off"` or `data-aptico="strength,sharpness"` does the same. Rules go away
with the plugin. The user's «Tocco aptico» switch always wins. `vtt.haptics` does not exist in older versions: check
it (`vtt.haptics && …`).

### Events with a fixed name

Prefer these to hooking internal functions: their names and data do not change within API 1. In a sandbox they need
`game.read` (`chat.message` needs `chat.read`, `net.message` needs `plugin.net`). `vtt.events` lists them.

| Event | Data |
| --- | --- |
| `spell.cast` | `{ sheet, name, level }` a spell line is rolled or sent to the chat |
| `attack.rolled` | `{ by, label, total, rolls, mod, crit }` |
| `damage.rolled` | `{ by, label, total, rolls, mod, types: [{ type, total }] }` |
| `sheet.changed` | `{ id, name, fields: [...] }` fields that changed (here or from the network) |
| `hp.changed` | `{ id, name, hp, hpMax, hpTemp, before }` |
| `slot.changed` | `{ id, name, level, used, total }` |
| `turn.changed` | `{ on, round, current: {id,name}, order: [...] }` |
| `token.moved` | `{ id, name, x, y, sheet }` when a token stops |

If an event stops working because the table changed inside, it is logged once in the console. `vtt.on('name', ...)`
with a name nobody knows shows a notice.

### Game data (`vtt.sheets`, `vtt.tokens`, `vtt.turns`)

Plain data, no internal field names. In a sandbox all calls return a Promise; reading needs `game.read`, writing `game.write`.
Writing only works on sheets the player owns (the GM: all).

| Call | |
| --- | --- |
| `vtt.sheets.list()` / `.get(id)` | `{ id, name, hp, hpMax, hpTemp, slots: { 1: { total, used } }, spells, fields }` |
| `vtt.sheets.spells(id)` | `[{ level, key, name, description, concentration }]` |
| `vtt.sheets.spendSlot(id, level)` / `.recoverSlot(id, level)` | `true` if it changed |
| `vtt.sheets.setHp(id, hp)` | |
| `vtt.sheets.data.get(id, key?)` / `.set(id, key, value)` | the plugin's own space in the sheet (20 KB), saved, exported and sent over the network with the sheet; no other plugin touches it |
| `vtt.tokens.list()` | `[{ id, name, x, y, sheet }]` |
| `vtt.turns.get()` | `{ on, round, current, order }` |

Not there yet: what a token sees, the walls of a scene, per-token plugin data (use the sheet's space).

### The channel between plugins (`vtt.net`)

For a plugin the GM shares (and has applied), in a game over the network. A player takes part when they accepted the
plugin. The server passes `{ topic, data }` (JSON, up to 8 KB, with a rate limit) without looking inside; nothing arrives
to someone who does not have the plugin, and a message does not come back to who sent it. Needs `plugin.net`.

```js
vtt.net.on('reaction', (data, by) => { /* by: { id, name, role } */ });
vtt.net.send('reaction', { spell: 'Shield' });                 // to everybody who has the plugin
vtt.net.send('reaction', { ok: true }, { to: 'master' });      // only the GM (or { to: <player id> })
vtt.net.active;                                                // full access: is the channel on here?
```

### For people who write plugins

- `docs/plugin-api.d.ts`: TypeScript types of `vtt` (JSDoc: `/** @param {import('./plugin-api').Vtt} vtt */`).
- `vtt.registry.describe(name)` and `vtt.registry.list().descriptions`: what each stable name does.
- `vtt.registry.log()`: the active hooks, with calls, total and maximum milliseconds and errors.
- `vtt.api` is the API version the table gives you (today `1`); a manifest with a higher `api` is not applied.
- A `vtt.hook(...)` on a function that is gone does not stop the plugin: a notice appears and the hook does nothing.

### Hooks (full access only)

Every table function declared with `function name()` (about 400) can be hooked:

```js
vtt.hook('dice.roll', {
  before: (sides) => { if (sides === 20) return [20]; },               // new arguments, or { cancel: true, value }
  replace: (original, sides) => original(sides),                       // instead of the function
  after: (result, args) => { console.log('rolled', args[0]); }          // another result, or nothing
});
```

The stable names, to prefer because they will not change: `chat.add`, `chat.send`, `chat.command`, `chat.render`,
`dice.roll`, `dice.rollExpression`, `net.send`, `net.receive`, `net.applyRole`, `scene.show`, `scene.switch`,
`scene.renderList`, `board.render`, `sheet.open`, `sheet.renderList`. Other functions are hooked by their internal
name (`vtt.registry.list().functions`), which can change from one version to the next.

### The map maker (full access)

Nothing in the map maker is closed to a full-access plugin:

- **Any function** can be hooked as `mapmaker.<name>`, generators as `mapmaker.gen.<name>`
  (`vtt.registry.list().functions` lists them): drawing, tools, mouse and keys, export, apply to scene, copies.
- **Any list or table** can be changed (`OGG` objects, `TERRENI`, `EDIF` buildings, `STRUMENTI` tools, `catalogo`…)
  and the state read or set (`mm.stato.P` is the project: cliffs in `P.scogliere`, a wall's material and thickness
  in `mat` and `sp`; `MATERIALI` and `TINTE_MURO` list the wall materials). `vtt.mapmaker.ready(mm => …)` gives them, for the map
  maker in the table and for the one in the separate window; `mm.ricostruisci()` redraws the panels.
- The page itself is `mm.documento` (add buttons, panels, styles).

Events, also for sandbox plugins with `game.read`: `mapmaker.opened`, `mapmaker.closed`, `mapmaker.changed`
(`{ project }`), `mapmaker.applied` (`{ scene }`). See `examples/plugins/map-maker-example`.
Function names inside the map maker can change from one version to the next.

When the plugin is removed, LIBRE VTT removes hooks, commands, buttons and listeners by itself. Whatever you changed
by hand in the page must be put back in `deactivate()` (or with `vtt.onCleanup`).

## Three states

*Downloaded* (the folder is there), *loaded* (the table has already read the files and keeps them in memory),
*applied*. Every 4 seconds the table checks what is ticked on the home screen: unticking brings the plugin back to
*loaded* and ticking it again re-applies it instantly. If you change the files, the plugin reloads by itself (the
files' fingerprint changed).

## Sharing a plugin with the players

When you host a game, you can send your plugins to the players. In *⚙ › Plugin*, under an applied plugin:

- **Share with the players**: whoever joins your game is offered it. Nothing is downloaded and nothing runs until
  they say yes; they can also play without it.
- **Needed to join** (only for a shared plugin): whoever joins sees the list of what you ask for and stays in front
  of the door until they accept. *Leave* is always there. In the session panel they show up as
  «🧩 looking at the plugins» and you cannot let them in by hand: they enter when they accept.

What the player sees before saying yes: the name, the version, the author, the size, whether it is a theme,
sandboxed code (with its permissions) or full access. A full-access plugin goes through the same two warnings as in
the home, with its name to type.

How it travels and where it stays:

- The files go in pieces through the game connection (direct link or the relay of the website). The player checks
  them against the fingerprint (SHA-256 of all the files) your app announced: the consent is tied to exactly those
  files. A plugin that changes (a new version, a single file) is asked again; a plugin you stop sharing is taken
  away from the players' tables at once.
- They are kept **only in memory**: on the player's computer nothing is written to the plugins folder. The yes (and
  the no to an optional one) is remembered for those files, so next time they are loaded without asking.
- Up to 8 MB per plugin. The compendium packs (`data/compendium`) are not sent: the players get your compendium as
  always, from the table.
- `/plugin master` in the chat shows the list again, to take a plugin or remove one.

What can run where:

| | Theme | Sandboxed code | Full access |
| --- | --- | --- | --- |
| Desktop app | ✓ | ✓ | ✓ (after the two warnings) |
| Website | ✓ | ✓ | — |
| Phone and tablet apps | ✓ | — | — |

If a plugin you made necessary cannot run where a player is (a full-access one, from the website), they are told
why and cannot join from there. Players with a LIBRE VTT from before this feature cannot receive plugins: if one is
necessary they are told to update. A dedicated server (`--server`) does not share plugins yet.

## 3D dice with your own model (.glb)

A plugin can replace the look of the 3D dice with a 3D model. No code: just a **.glb** file.

- **The quickest way**: ⚙ › Plugin › *Install from .zip, .glb, .obj or .dae…* (for .obj also pick the .mtl and images together) and pick the `.glb`. LIBRE VTT makes the plugin by itself
  (`dadi-<name>`). Or, in the dice tray at the table, tick *3D dice model* and press *Choose file…*: the file stays saved in that
  browser (it works on the website too, nothing is installed).
- **In a plugin folder**: put one or more `.glb` files in the folder or in `dadi/` (up to 3), or list them in `plugin.json`:
  `"dadi3d": ["dadi.glb"]`. The plugin is shared with the players like any other (optional or required to enter).
- **Other formats**: at the table (*Choose file…*) you can also pick an **.obj** (select it together with its **.mtl** and the texture images) or a **.dae**: LIBRE VTT converts it to a .glb and keeps that. An archive (.zip/.rar) must be unpacked first. .blend, .c4d, .max and .skp are closed formats: export them as .glb or .obj from their program.
- **Other formats**: at the table (*Choose file…*) you can also pick an **.obj** (select it together with its **.mtl** and the texture images) or a **.dae**: LIBRE VTT converts it to a .glb and keeps that. An archive (.zip/.rar) must be unpacked first. .blend, .c4d, .max and .skp are closed formats: export them as .glb or .obj from their program.
- **The file**: one model with the dice as separate objects named `d4`, `d6`, `d8`, `d10`, `d12`, `d20` (`d100` uses the `d10`), or just one
  die. An object without a recognisable name is identified by its shape (4, 6, 8, 10, 12 or 20 flat faces). A die that is not in
  the file keeps the normal look.
- **What LIBRE VTT does by itself**: finds the flat faces (also with rounded edges or engraved numbers), centres and scales the model,
  puts the numbers on the right faces (opposite faces add up like on a real die) and keeps the result already rolled. Above
  20,000 triangles the model is simplified, textures over 2048 px are shrunk, files over 24 MB are refused (a plugin shared
  with the players: 8 MB). Draco and meshopt compression are supported.
- **From Blender**: File › Export › glTF 2.0 (.glb), tick *Apply modifiers*, one object per die. Numbers drawn in the texture are
  covered by the ones LIBRE VTT adds; model the dice without numbers, or with numbers engraved in the mesh.
- **If the device can't cope** (no WebGL, or too slow) the normal dice come back and a notice appears in that player's chat only.

The engine (three.js, `web/lib/dadi-modelli/`) is loaded only when a model is in use.

## Security

- Sandboxed plugins cannot see the page or the data saved in the browser (where your game identity is), and cannot
  use the internet.
- Full-access plugins can do everything LIBRE VTT does. That is why consent is tied to the SHA-256 fingerprint of
  all the plugin's files: if even one changes, consent must be given again. While one is applied, there is a red
  dot a few pixels wide at the top left of the table (hovering it says which plugins they are). You hide it by
  typing `/plugin pallino` in chat and confirming with a click; the same command brings it back. Command and click
  must be real (keyboard and mouse): a plugin cannot hide it this way.
- In any case, in a network game the master's server decides: a plugin on a player's computer does not give them
  powers the master did not give them.
- If a plugin breaks the table, untick it on the home screen (*Remove all* removes them all).

## Licenses

Plugins belong to whoever makes them. Do not put in the plugins you publish texts from official books you do not
have the right to distribute.
