<!-- Use this form with:  ?template=plugin.md  at the end of the pull request address. -->
## Plugin

- Name and id:
- What it does (2 lines):
- Access: [ ] sandbox   [ ] full access (say why the sandbox is not enough)
- Permissions it needs:
- Recommended age (`eta`: 3 / 7 / 12 / 16, with `etaMotivi` from 7 up; criteria in `docs/plugin-contributing-template.md`) and why:
- Beta? [ ] yes (add `"beta": true` to `plugin.json`)   [ ] no

## Before you send it

- [ ] My pull request only changes `catalogo-plugins/plugins/<my-id>/` and `catalogo-plugins/indice.json` (I ran `node sviluppo/strumenti/catalogo/catalogo.js indice`)
- [ ] `node sviluppo/strumenti/catalogo/catalogo.js check` says 0 problems
- [ ] `author` in `plugin.json` is **my GitHub username and nothing else**: I am the one who answers for this plugin
- [ ] Every commit is signed with my GitHub username (`git config user.name <username>`, then `git commit -s`): I accept the [Developer Certificate of Origin](https://developercertificate.org)
- [ ] I wrote the code (or I have the right to publish it) and its licence is free software compatible with the AGPL-3.0
- [ ] No text from official copyrighted rulebooks, no copied images or sounds I have no right to
- [ ] The folder has a `CONTRIBUTING.md` (template: `docs/plugin-contributing-template.md`): how to report bugs and contribute
- [ ] I understand that the review is a quick, best-effort look, with no guarantee, and that I stay responsible for my plugin
- [ ] I can be reached through the repository if a problem is found
