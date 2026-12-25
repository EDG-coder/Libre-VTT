// Automations for LIBRE VTT (in the spirit of Foundry's Midi-QOL): attacks against the AC, damage in one click,
// saving throws of spells, recharges, conditions, effects with a duration, areas.
// Full access: it hooks the table's own functions. Runs on the GM's table; nothing leaves this computer.
import { ctx, init, t, isGM, every } from './lib/core.js';
import { onMessage, beforeRoll, unpaintTargets, handleCast, hideRequests, handleReq } from './lib/combat.js';
import { paintLinks, resetLinks } from './lib/links.js';
import { startBoxes } from './lib/boxes.js';
import { startDeath } from './lib/death.js';
import { closePicker, syncSheets } from './lib/actions.js';
import { fx } from './lib/fx.js';
import { mountMenu, closeMenu, scanOpenSheets } from './lib/spellcfg.js';
import { closeAll } from './lib/combat.js';
import { startBadges, clearBadges } from './lib/conds.js';
import { startTurns } from './lib/turns.js';
import { cancelArea } from './lib/areas.js';
import { startAuras, clearAuras } from './lib/aura.js';
import * as panel from './lib/panel.js';

export function activate(vtt) {
  init(vtt);
  panel.build();
  vtt.ui.button({ label: '⚔', title: t('btn.tip'), onClick: () => panel.toggle() });
  vtt.commands.add('auto', () => panel.toggle(true));

  // every message that reaches this table (rolls included): attacks, damage, saves
  vtt.hook('addChat', { after: (r, args) => {
    const m = args[0]; if (!m) return;
    if (m.kind === 'roll' && m.sides === 20 && Array.isArray(m.rolls)) panel.setLastRoll(m);
    // later, not inside this call: while the table handles a message from the server, what it writes stays local
    setTimeout(() => { try { onMessage(m); } catch (e) { console.error('[automazioni]', e); } }, 0);
  } });
  // conditions give advantage / disadvantage before the d20 is rolled
  vtt.hook('rollExpr', { before: (expr, label) => { try { return beforeRoll(expr, label); } catch (e) { console.error('[automazioni]', e); } } });
  // the token's right-click menu
  vtt.hook('turniVoceMenu', { after: (res, [group]) => {
    if (!isGM()) return;
    const els = (group || []).filter(e => !e._shape); if (!els.length) return;
    const extra = [
      { label: t('menu.cond'), fn: () => panel.conditionDialog(els.map(e => e.dataset.sheet && sheets.find(s => s.id === e.dataset.sheet)).filter(Boolean)) },
      { label: t('menu.aura'), fn: () => panel.auraDialog(els.map(e => e.dataset.sheet && sheets.find(s => s.id === e.dataset.sheet)).filter(Boolean)) },
      { label: t('menu.fx'), fn: () => panel.effectDialog(els.map(e => e.dataset.sheet && sheets.find(s => s.id === e.dataset.sheet)).filter(Boolean)) }
    ];
    return [...(res || []), ...extra];
  } });

  // every cast, from the list of actions or from the sheet: slot, action, targets
  vtt.hook('stdFire', { replace: (orig, s, k) => handleCast(orig, s, k) });
  vtt.hook('stdSend', { replace: (orig, s, k) => handleCast(orig, s, k) });
  // the automation menu inside the spell window of the sheet
  vtt.hook('stdOpenSpell', { after: (r, [s, k]) => { try { mountMenu(s, k); } catch (e) { console.error('[automazioni]', e); } } });

  startBadges();
  startTurns();
  startAuras();
  if (isGM()) { ctx.cleanups.push(hideRequests()); if (vtt.net) vtt.net.on('req', q => { try { handleReq(q); } catch (e) { console.error('[automazioni]', e); } }); }
  startBoxes();
  startDeath();
  every(500, paintLinks);
  every(700, panel.follow);
  every(600, syncSheets);
  every(800, scanOpenSheets);                 // the menu on the Open sheet
  vtt.ui.notify(t('hello'));
}

export function deactivate() {
  for (const id of ctx.timers) clearInterval(id);
  ctx.timers = [];
  for (const f of ctx.cleanups) { try { f(); } catch {} }
  ctx.cleanups = [];
  cancelArea(); closePicker(); closeAll(); closeMenu(); fx.clear(); document.querySelectorAll('details.vauto-menu').forEach(x => x.remove()); resetLinks(); clearAuras(); unpaintTargets(); clearBadges(); panel.destroy();
  ctx.targets.clear(); ctx.cards = []; ctx.subs.clear();
}
