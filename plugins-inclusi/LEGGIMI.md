# Plugins built into the phone and tablet apps

The Android, iPhone and iPad apps do not import plugins: the stores do not accept code downloaded or added after
review. They only use the plugins placed in this folder, which go inside the app at every build. Each one stays
off until the person using the app turns it on from ⚙ › Plugin.

The build fills this folder by itself with the plugins of the catalogue (`catalogo-plugins/`) that pass the
checks: `node sviluppo/strumenti/catalogo/catalogo.js includi` (see `docs/plugin-catalog.md`). Do not put plugins
here by hand: the next build replaces the folders. A plugin on the project's blocklist is disabled by the app
even if it is in here.

On the computer this folder is not used: there plugins are imported from ⚙ › Plugin.
