# The plugin catalogue

The `catalogo-plugins/` folder is the list of plugins accepted by the project. Anybody can propose one with a
pull request; the admin reviews it and, if it is accepted, merges it. (The website section that shows the
catalogue, with «Download» and «Apply», comes later: for now this is the folder, the rules and the checks.)

```
catalogo-plugins/
  plugins/<id>/        one folder per plugin, exactly as described in docs/plugins.md
  indice.json          the fingerprint (SHA-256) of every accepted plugin: the «pin»
  lista-nera.json      the blocklist: plugins that must stop working everywhere
```

## Send a plugin (developers)

1. **Fork** the repository and create `catalogo-plugins/plugins/<your-id>/` (start from `examples/plugins/`, see
   [docs/plugins.md](plugins.md)). The folder name is the plugin's `id`.
2. In `plugin.json`, besides the usual fields, the catalogue **requires**:
   - `author`: **your GitHub username, and nothing else** (no real name, no email, no team name). It is the person who answers for the plugin, and it must be the same user who sends the pull request; `source` (the `https://` address of your repository),
     `license` (an SPDX name, see below), `libreVtt` (the versions it works with, e.g. `">=3.8"`),
     `description` with an English text;
   - for `"access": "full"`, also `fullAccessReason`: a sentence on why the sandbox is not enough.
3. Put a `README.md`, a `CONTRIBUTING.md` (how to report bugs and contribute: copy [plugin-contributing-template.md](plugin-contributing-template.md)) and the text of the licence in a `LICENSE` file inside the folder.
   Required: `"eta": 3`, `7`, `12` or `16` (age 3+, 7+, 12+, 16+; 18+ is not accepted) and, from 7+ up, `"etaMotivi"` (why, in `it` and `en`); criteria for content and for interaction in [plugin-contributing-template.md](plugin-contributing-template.md). It is your own declaration, not an official rating, and it is shown on the plugin's card.
   Optional: `"archived": true` (set by the admin for abandoned plugins: they are no longer offered for install) and `"beta": true` while the plugin is still being tested (the site shows a *Beta* label and an extra warning, with the advice on how to report bugs, before the download or apply), and `"forum"`: the address of the plugin's post in the Discord forum of the plugins channel (updates and feedback; recommended for every plugin and expected for beta ones: the admin creates the post and adds the address before merging; the same `CONTRIBUTING.md` is the first message of that post).
4. Run the checks on your computer (Node.js 22, no `npm install`):

       node sviluppo/strumenti/catalogo/catalogo.js indice     # writes the fingerprint in indice.json
       node sviluppo/strumenti/catalogo/catalogo.js check      # the same checks as the pull request

5. Sign every commit **with your GitHub username**: `git config user.name "<your-github-username>"`, then `git commit -s` (the `Signed-off-by: <your-github-username> <email>` line). The checks refuse any other name. Then open the pull request with the
   form `?template=plugin.md`. Change only your plugin's folder and `indice.json`: one plugin per pull request.
6. To update an accepted plugin, send a new pull request with a higher `version`. Any change to the files
   needs a new review: the fingerprint in `indice.json` is what the site and the apps will trust.

### What the automatic checks verify

| Check | Rule |
| --- | --- |
| Manifest | Read with the same code the app uses; the folder name equals the `id`; required fields present |
| Licence | Free software compatible with the AGPL-3.0: `AGPL-3.0-only/or-later`, `GPL-3.0-*`, `LGPL-3.0-*`, `Apache-2.0`, `MIT`, `ISC`, `BSD-2/3-Clause`, `0BSD`, `MPL-2.0`, `Unlicense`, `CC0-1.0`, `CC-BY-4.0`; and a `LICENSE` file |
| Size and files | At most 2 MB per plugin, 1 MB per file, 60 files; only `json js css md txt png webp jpg svg woff2 mp3 ogg`; no hidden files, no links, no programs or archives, no scripts in SVG |
| Permissions | A sandbox plugin must declare every permission its code uses (`chat.read`, `chat.write`, `chat.commands`, `ui.buttons`, `ui.notify`) and has a single JavaScript file |
| Code that loads more code | `eval`, `new Function`, `importScripts`, remote or dynamic `import()`, `<script src>`: refused, because then the fingerprint would mean nothing |
| For the reviewer | Network calls, cookies, storage, web addresses, hidden text, new permissions, a change of access, an update of an accepted plugin: shown as notes, not errors |
| Pin | `indice.json` must match the files (hash), and changed files need a higher version |
| Blocklist | An id or a hash in `lista-nera.json` cannot be in the catalogue |
| Scope of the PR | Only `catalogo-plugins/plugins/<id>/` and `catalogo-plugins/indice.json`; one plugin |
| Author and DCO | `author` in `plugin.json` is the GitHub username of whoever sends the pull request, and every commit has `Signed-off-by: <that username> <email>` ([Developer Certificate of Origin](https://developercertificate.org)) |

The checks are made by `.github/workflows/catalogo-plugin.yml`. For pull requests from forks the workflow has no
secrets, and the checking program always comes from the **base** branch: the plugin's files are only read, never run.

## Publishing the catalogue online

The site is static, so the catalogue has to be published. Two ways, which can coexist:

- **Inside the site** (`/plugin/`): built by the «Sito web» workflow (`costruisci.mjs`). It is always there as a copy,
  but it is only updated when the whole site is redeployed.
- **In a Pages project of its own** (recommended): the «Plugin del sito» workflow (`.github/workflows/plugin-sito.yml`)
  runs by itself every time a plugin is merged into `main` (anything under `catalogo-plugins/` changes), runs the
  checks, and publishes only the catalogue (`sviluppo/sito-web/costruisci-plugin.mjs`) to `libre-vtt-plugin.pages.dev`,
  without redeploying the site or the relay. One-time setup, in the workflow's header: run it once by hand, then set
  the repository variable `SITO_PLUGIN_URL`; at the next site deploy the site writes `plugin-base.json` and the Plugin
  page, the table and the apps read the catalogue from there (and fall back to the copy inside the site if it is
  unreachable).


The checks do the boring part. The admin still reads the code, above all of **full-access** plugins (they have the
same powers as LIBRE VTT itself), and looks at the notes the check prints (`FULL ACCESS`, `NEW PERMISSIONS`,
`ACCESS CHANGED`, `UPDATE of an accepted plugin`). Recommended: protect `main` so that changes to
`catalogo-plugins/` need the admin's review (`.github/CODEOWNERS` already names them).

## Rights, responsibility, no guarantees

- The author **keeps the rights** on the code, publishes it under a free licence compatible with the AGPL-3.0 and
  **keeps the responsibility** for it. The `Signed-off-by` line says the author has the right to publish it.
- The admin's review is a quick, best-effort look, **with no guarantee** that a plugin is safe or correct.
- **This is not legal advice.** The wording for the website (terms, the co-responsibility form for authors) should be
  written by someone qualified before the catalogue is opened to the public.

## The blocklist

`lista-nera.json` lists plugins to switch off: `{ "id": "…", "hash": "optional", "reason": "…", "date": "…" }`
(without `hash` it blocks every version). Removing a folder from `plugins/` stops it being offered; the blocklist
also stops the copies that were already downloaded or shipped inside an app:

- **Website**: the page and the table read it every time (never cached); a blocked plugin disappears and stops running.
- **App** (computer, phone, tablet): reads `/plugin/lista-nera.json` from the website at start and every few
  hours, and keeps a copy for when it is offline. A blocked plugin shows «disattivato dal progetto» and does not run.
  It is only data, never code, so the stores accept it.

## Phone and tablet apps

The stores do not accept code downloaded after review, so nothing is downloaded there. At build time (the «App»
workflow) `node sviluppo/strumenti/catalogo/catalogo.js includi` copies every plugin of the catalogue that passes
the checks into `plugins-inclusi/`; they ship inside the app, off by default, and the person switches each one on
in ⚙ › Plugin like a setting. Adding or updating one therefore needs a new version of the app: it is better to
group them.
