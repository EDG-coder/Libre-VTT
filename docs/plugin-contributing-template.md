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

## Age
Recommended age: **<3+|7+|12+|16+>** (declared by the author in `plugin.json`, with the reasons). If you think it is
wrong, say so in the forum post.

## Beta
<Delete this section if the plugin is not in beta.> This plugin is in beta: it can have bugs and change without
notice. Your feedback in the forum is the most useful contribution.

## Archived
<Delete this section if the plugin is maintained.> An archived plugin is no longer maintained: it cannot be
installed from the site any more. If you want to take it over, open a forum post or an issue.
````

## Choosing the age (criteria for plugin authors)

Every plugin declares `"eta": 3 | 7 | 12 | 16` in `plugin.json` (shown on the card as **3+, 7+, 12+, 16+**) and, from 7+
up, `"etaMotivi": {"it": "…", "en": "…"}`: a few words on **why** (e.g. `"mild fantasy violence, scary monsters"`).
The reasons are shown to the player and, in child mode, in the warning. It is the author's **own declaration, not an
official rating**; the admin can change it at review. **Content for adults (18+) is not accepted** in the catalogue.

Rate two things and take the **highest** result; when in doubt, choose the higher one.

**1. Content the plugin contains or produces** (texts, images, sounds, tables, effects, examples)

| Age | Choose it when the plugin… |
| --- | --- |
| **3+** | Is a tool or theme with no story content (timers, dice, layouts), or has only cartoon-like content that is not scary. No bad language, violence, sex, drugs, gambling or discrimination. |
| **7+** | Has mild cartoon or fantasy violence (no blood, no realistic harm) or mildly scary elements. |
| **12+** | Has fantasy violence that looks more realistic, scary scenes, mild bad language, mild suggestive themes, or simulated gambling without real money. |
| **16+** | Has realistic violence with blood, strong bad language, drug or tobacco use, or sexual references and nudity that are **not explicit** (suggested, never shown in detail). |

Never accepted, at any age: explicit sexual content, gore for its own sake, hate or discrimination, anything sexual
involving minors, real-money gambling, instructions for illegal or dangerous acts.

**2. How the plugin interacts** (these set a **minimum** age, whatever the content)

| If the plugin… | Minimum age |
| --- | --- |
| Works only on the table, offline, with no chat and no data from outside | 3+ |
| Writes in the chat or reads it, with fixed texts it ships (a command like `/pick`) | 7+ |
| Carries **text written by players** (its own chat, notes, names) that does **not** pass through the content filter | **16+** |
| Has a text field others read, but the text goes through the content filter | 12+ |
| Connects to a website or server (`fetch`, `WebSocket`… the check refuses an age below 12+ if it finds one) | 12+ |
| Shows images, sounds or pages loaded from outside, or lets players share files | 12+ |
| Has **full access** (the same powers as LIBRE VTT) | the age of its content, and the review looks at it twice |
| Runs code that comes from outside | refused at any age |

Say in `etaMotivi` which of these apply (e.g. `"connects to a dice site; players' chat text"`). A chat that goes
through LIBRE VTT's normal chat is filtered by the content filter; a chat the plugin draws by itself may not be: say it.
**Content filter on plugins:** everything that comes from a plugin (chat text, images) goes through the app's content
filter, and images are also checked with the same image model (NSFWJS) as the rest of the app. Only a **16+** plugin
can ask to skip that check (and child mode never skips it); a plugin below 16+ always goes through it.
The in-app **child mode** reads this age (see the guide): it asks the parent's code to add a plugin, and warns, with
your reasons, when the plugin is above the child's age.

## Archived plugins

A plugin that is abandoned, or broken for a long time without an answer in its forum post, is set to `"archived": true`
by the admin: it stays visible (hidden by default, with a checkbox to show it), marked *Archived*, and can no longer be
installed or applied. The forum post gets the *Archived* tag. A maintainer can ask to bring it back with a new version.
