# Template: `CONTRIBUTING.md` for a plugin

Every plugin in the catalogue carries its own `CONTRIBUTING.md` (inside `catalogo-plugins/plugins/<id>/`), and the
same text is the first message of the plugin's post in the Discord forum. Copy the block below, replace what is in
`<angle brackets>` and keep it short. The platform-wide rules (code of conduct, licence, review) are linked from it,
so they are written once.

---

````markdown
# Contributing to <plugin name>

Thanks for helping! <plugin name> is maintained by @<github-username>. This file says how to help.

## Report a bug or give feedback
- Easiest: write in the plugin's post in the Discord forum: <discord forum post link>.
- Or open an issue at <source repository address>/issues.
- Always say: the plugin version (<current version>), the LIBRE VTT version, the system (computer, browser, phone),
  what you did, what you expected, what happened. A screenshot or the red lines of the console help a lot.

## Propose a change
1. Say in the forum post (or in an issue) what you want to change, before the work: it saves time.
2. Fork the repository, make a branch with a descriptive name, change only this plugin's folder.
3. Raise `version` in `plugin.json` (the catalogue pins every version by its fingerprint) and update the README.
4. Sign every commit with `git commit -s` and your GitHub username (Developer Certificate of Origin).
5. Open a pull request. The maintainer decides; the catalogue admin reviews every update before it goes online.

## Rules
- Your contribution is published under the plugin's licence (<SPDX licence>).
- No text, images or sounds from copyrighted rulebooks or that you have no right to use.
- No code that downloads or runs other code; no collecting of players' data.
- Be kind: discussions follow the Discord server rules and the project's code of conduct.

## Translations
Texts live in `locales/<language>.json`. To add a language copy `en.json`, translate the values and send the pull request.

## Beta
<Delete this section if the plugin is not in beta.> This plugin is in beta: it can have bugs and change without
notice. Your feedback in the forum is the most useful contribution.
````
