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

## Age rating
Recommended age: **PEGI <3|7|12|16|18>** (set by the author in `plugin.json`, criteria in the catalogue guide). If you
think it is wrong, say so in the forum post.

## Beta
<Delete this section if the plugin is not in beta.> This plugin is in beta: it can have bugs and change without
notice. Your feedback in the forum is the most useful contribution.

## Archived
<Delete this section if the plugin is maintained.> An archived plugin is no longer maintained: it cannot be
installed from the site any more. If you want to take it over, open a forum post or an issue.
````

## Choosing the PEGI age (criteria for plugin authors)

Every plugin declares `"pegi": 3 | 7 | 12 | 16 | 18` in `plugin.json`, shown on its card in the catalogue. It is the
author's **own declaration, not an official PEGI rating**, and the admin can change it at review. Rate **what the plugin
itself contains or produces** (texts, images, sounds, tables, effects, example content), not what players might write
or upload. Take the **highest** age whose description fits anything in the plugin; when in doubt, choose the higher one.

| PEGI | Choose it when the plugin… |
| --- | --- |
| **3** | Is a tool or theme with no story content (timers, dice, layouts), or only cartoon-like content that is not scary. No bad language, no violence, no sex, drugs, gambling or discrimination. |
| **7** | Has mild cartoon or fantasy violence (no blood, no realistic harm) or mildly scary elements (spooky monsters, jump scares in a cartoon style). |
| **12** | Has violence against fantasy characters that looks more realistic, scary scenes, mild bad language, mild suggestive themes, or simulated gambling without real money. |
| **16** | Has realistic or bloody violence, strong bad language, drug or tobacco use, nudity or sexual references that are not explicit, or crude humour about serious subjects. |
| **18** | Has graphic violence or gore, explicit sexual content, extreme or discriminatory content, or anything meant only for adults. |

Anything illegal, hateful or sexual involving minors is never accepted, whatever the age. The in-app **content
filter and child mode** are separate: they filter text and images received in the game, and do not read this value yet.

## Archived plugins

A plugin that is abandoned, or broken for a long time without an answer in its forum post, is set to `"archived": true`
by the admin: it stays visible (hidden by default, with a checkbox to show it), marked *Archived*, and can no longer be
installed or applied. The forum post gets the *Archived* tag. A maintainer can ask to bring it back with a new version.
