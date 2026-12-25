// Reads what the person wrote in the spell's text (in the sheet) and works out the automation:
// the casting time, range and duration (from the sheet's own line «1 action · 30 feet · V, S · Instantaneous»),
// the shape and size of the area, the saving throw, half damage, damage, healing, the conditions it imposes.
// Italian and English. Only the text that is already in the sheet; nothing from any rulebook is known here.
import { CONDITIONS } from './conds.js';

// ---------- small tools ----------
const ABIL_FULL = {
  str: /forza|strength/i, dex: /destrezza|dexterity/i, con: /costituzione|constitution/i,
  int: /intelligenza|intelligence/i, wis: /saggezza|wisdom/i, cha: /carisma|charisma/i
};
const ABIL_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
/** The first ability named in the text, by its full name (never by an abbreviation: «for», «con», «int» are words). */
function firstAbility(x) {
  let best = null;
  for (const k of ABIL_KEYS) { const m = ABIL_FULL[k].exec(x); if (m && (!best || m.index < best.i)) best = { k, i: m.index }; }
  return best ? best.k : '';
}
const flat = text => String(text || '').replace(/\[\[\s*([^\]|]+?)\s*(?:\|[^\]]*)?\]\]/g, '$1').replace(/\s+/g, ' ').trim();
const toFeet = (n, unit) => /^(m|metri|metro|meters?|metres?)$/i.test(unit) ? Math.round(n / 1.5 * 5)
  : /^(km|chilometr\w*|kilomet\w*)$/i.test(unit) ? Math.round(n * 1000 / 1.5 * 5)
  : /^(mile|miles|miglia|miglio)$/i.test(unit) ? Math.round(n * 5280) : n;
const NUM = s => +String(s).replace(',', '.');
const WORDS = { a: 1, an: 1, one: 1, un: 1, uno: 1, una: 1, two: 2, due: 2, three: 3, tre: 3, four: 4, quattro: 4, five: 5, cinque: 5, six: 6, sei: 6, seven: 7, sette: 7, eight: 8, otto: 8, nine: 9, nove: 9, ten: 10, dieci: 10 };
const wordNum = w => /^\d+$/.test(w) ? +w : WORDS[String(w).toLowerCase()] || 0;

// ---------- the sheet's own line: casting time · range · components · duration ----------
const RE_TIME = /^\s*(?:\d+\s*(?:action|bonus action|reaction|minute|minutes|hour|hours|round|azione|azioni|azione bonus|azione aggiuntiva|reazione|minut[oi]|or[ae]|round)|(?:action|bonus action|reaction|azione|reazione)\b)/i;
const RE_RANGE_F = /^\s*(?:self|se stess[oi]|touch|tocco|sight|vista|special|speciale|unlimited|illimitat\w*|\d+(?:[.,]\d+)?\s*(?:feet|foot|ft|piedi|piede|metri|metro|meters?|metres?|m|km|miles?|miglia|miglio)\b)/i;
/** { time, range, duration } as written (strings, may be empty) from «1 action · 150 feet · V, S, M (…) · Instantaneous»
 *  or from labelled lines «Casting time: …», «Range: …», «Duration: …» (also «Tempo di lancio», «Gittata», «Durata»). */
export function statLine(text) {
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 8);
  const out = { time: '', range: '', duration: '' };
  for (const l of lines) {
    const f = l.split(/\s*[·•|]\s*/);
    if (f.length >= 3 && RE_TIME.test(f[0]) && RE_RANGE_F.test(f[1] || '')) {
      out.time = f[0]; out.range = f[1];
      // the duration is the last field (the components, with their brackets, are in between)
      out.duration = f.slice(f.length >= 4 ? 3 : 2).join(' · ');
      return out;
    }
  }
  for (const l of lines) {
    let m;
    if (!out.time && (m = /^(?:tempo di lancio|casting time)\s*:?\s*(.+)$/i.exec(l))) out.time = m[1];
    else if (!out.range && (m = /^(?:gittata|range)\s*:?\s*(.+)$/i.exec(l))) out.range = m[1];
    else if (!out.duration && (m = /^(?:durata|duration)\s*:?\s*(.+)$/i.exec(l))) out.duration = m[1];
  }
  return out;
}
/** 'a' action, 'b' bonus action, 'r' reaction (from the casting-time field only: the description often names other actions). */
export function castTime(text) {
  const f = statLine(text).time;
  if (!f) return 'a';
  return /reaction|reazione/i.test(f) ? 'r' : /bonus|aggiuntiv/i.test(f) ? 'b' : 'a';
}
/** Range in feet: 0 = the caster, 5 = touch, a number, or null (not said, sight, unlimited…). */
export function range(text) {
  const f = statLine(text).range;
  const x = f || String(text || '').split('\n').slice(0, 5).join('\n');
  if (/^\s*(?:self|se stess[oi])\b/i.test(f) || (!f && /(?:gittata|range)\s*:?\s*(?:se stess[oi]|self)\b/i.test(x))) return 0;
  if (/^\s*(?:touch|tocco)\b/i.test(f)) return 5;
  const m = /(\d+(?:[.,]\d+)?)\s*(feet|foot|ft|piedi|piede|metri|metro|meters?|metres?|m|km|miles?|miglia|miglio)\b/i.exec(f ? f : (/(?:gittata|range)\s*:?\s*[^\n]*/i.exec(x) || [''])[0]);
  if (m) return toFeet(NUM(m[1]), m[2]);
  if (!f && /\b(?:tocco|touch)\b/i.test(x)) return 5;
  return null;
}
/** Concentration: from the duration field («Concentration, up to 1 minute»); if the sheet has no such line, from the words «requires concentration». */
export function concentration(text) {
  const st = statLine(text);
  const head = String(text || '').split('\n').slice(0, 4).join('\n');
  if (st.duration) return /concentrazione|concentration/i.test(st.duration) || /(?:^|·|,)\s*(?:concentrazione|concentration)\s*(?:,|·|\n|$)/i.test(head);
  return /(?:richiede|requires?)[^.\n]{0,20}(?:concentrazione|concentration)|\bconcentrazione\b[^\n]{0,12}\b(?:fino a|\d)|\bconcentration\b[^\n]{0,12}\b(?:up to|\d)/i.test(String(text || ''));
}
const UNIT_ROUNDS = (n, u) => /^(round|rounds|turn|turns|turn[oi])$/i.test(u) ? n : /^(minute|minutes|minut[oi])$/i.test(u) ? n * 10 : /^(hour|hours|or[ae])$/i.test(u) ? n * 600 : /^(day|days|giorn[oi])$/i.test(u) ? n * 14400 : n;
/** Duration in rounds (1 minute = 10), 0 = instantaneous or until dispelled, null if the sheet says nothing usable. */
export function durationRounds(text) {
  const st = statLine(text), f = st.duration;
  const x = f || String(text || '');
  if (f && /istantane|instantaneous|until dispelled|fino a (?:dissolvimento|che non)|permanent|special|speciale/i.test(f)) return 0;
  if (/until the start of your next turn|fino all'inizio del tuo prossimo turno|until the end of your next turn|per un round|for 1 round|\b1 round\b/i.test(x)) return 1;
  const m = /(\d+)\s*(round|rounds|turn|turns|turn[oi]|minutes?|minut[oi]|hours?|or[ae]|days?|giorn[oi])\b/i.exec(x);
  return m ? UNIT_ROUNDS(+m[1], m[2]) : (f ? 0 : rounds(x));
}
/** Duration in rounds from free text «1 minuto», «10 rounds», «per 3 turni»; null if it says nothing usable. */
export function rounds(text) {
  const m = /(\d+)\s*(minut[oi]|minutes?|rounds?|turn[oi]|turns?)\b/i.exec(String(text || ''));
  if (!m) return null;
  return UNIT_ROUNDS(+m[1], m[2]);
}

// ---------- the area ----------
const SHAPES = [[/radius|raggio|sphere|sfera|cerchio|circle|cylinder|cilindro/i, 'circle'], [/cone|cono/i, 'cone'], [/line|linea/i, 'line'], [/cube|cubo|square|quadrato/i, 'square']];
const shapeOf = w => { for (const [re, k] of SHAPES) if (re.test(w)) return k; return null; };
const UNIT = '(feet|foot|ft|piedi|piede|metri|metro|meters?|metres?|m)\\b';
const SHAPE_W = 'radius|raggio|sphere|sfera|cone|cono|line|linea|cube|cubo|square|quadrato|cerchio|circle|cylinder|cilindro';
/** { shape, size (feet) } or null. «20-foot radius», «raggio di 6 metri», «cono di 15 piedi», «a 30-foot cone», «a line 60 feet long». */
export function area(text) {
  const x = flat(text);
  let m = new RegExp('(\\d+(?:[.,]\\d+)?)[- ]?' + UNIT + '(?:\\s*\\([^)]*\\))?\\s*(?:di |of |-)?\\s*(' + SHAPE_W + ')', 'i').exec(x);
  if (m) return { shape: shapeOf(m[3]), size: toFeet(NUM(m[1]), m[2]) };
  m = new RegExp('(' + SHAPE_W + ')(?:\\s+(?:di|of))?\\s*(\\d+(?:[.,]\\d+)?)[- ]?' + UNIT, 'i').exec(x);
  if (m) return { shape: shapeOf(m[1]), size: toFeet(NUM(m[2]), m[3]) };
  m = new RegExp('\\b(line|linea)\\b[^.;]{0,30}?(\\d+(?:[.,]\\d+)?)[- ]?' + UNIT + '\\s*(?:long|lunga|di lunghezza)', 'i').exec(x);
  if (m) return { shape: 'line', size: toFeet(NUM(m[2]), m[3]) };
  return null;
}

// ---------- the saving throw ----------
const SAVE_WORDS = '(?:saving throws?|tiri? salvezza|\\bsaves?\\b|\\bTS\\b)';
/** The ability of the saving throw: «a Dexterity saving throw», «tiro salvezza su Destrezza», «TS Saggezza». '' if none. */
export function saveAbility(text) {
  const x = flat(text);
  let best = null;
  const add = (k, i) => { if (k && (!best || i < best.i)) best = { k, i }; };
  const ab = '(forza|strength|destrezza|dexterity|costituzione|constitution|intelligenza|intelligence|saggezza|wisdom|carisma|charisma)';
  let re = new RegExp(ab + '(?:\\s*(?:,|or|o|e|and)\\s*' + ab + ')?\\s+' + SAVE_WORDS, 'ig'), m;
  while ((m = re.exec(x))) add(firstAbility(m[1]), m.index);
  re = new RegExp(SAVE_WORDS + '\\s*(?:di|su|sulla|sul|della|del|with|using|on|of|\\()?\\s*(?:la |il |una |a |an |your |tua |tuo )?' + ab, 'ig');
  while ((m = re.exec(x))) add(firstAbility(m[1]), m.index);
  return best ? best.k : '';
}
const NOT_A_SAVE = /\b(?:advantage|disadvantage|bonus|proficienc\w*|penalty|add|adds|resistance|against|immun\w*|retain\w*|death saving|vantaggio|svantaggio|competenza|penalità|resistenza|contro)\b/i;
const DOES_SAVE = /\b(?:must|makes?|can make|first make|succeeds? on|fails? (?:a|the|its|on)|deve|devono|effettua\w*|supera|fallisce|tira)\b|\b(?:CD|DC)\s*\d+/i;
const MODAL = /\b(?:must|succeed|first make|deve|devono|effettua\w*)\b/i;
/** { at, ability } of the first sentence that makes someone roll a saving throw (not «advantage on saving throws», «+1 to saves»); null if none. */
export function imposedSave(text) {
  const x = String(text || '').replace(/\[\[[^\]]*\]\]/g, ' ');
  let pos = 0;
  for (const sent of x.split(/(?<=[.;:!?])\s+|\n+/)) {
    const at = x.indexOf(sent, pos); pos = at < 0 ? pos : at + sent.length;
    if (!new RegExp(SAVE_WORDS + '|\\b(?:CD|DC)\\s*\\d+', 'i').test(sent)) continue;
    if (!DOES_SAVE.test(sent)) continue;
    if (NOT_A_SAVE.test(sent) && !MODAL.test(sent) && !/\b(?:CD|DC)\s*\d+/i.test(sent)) continue;
    return { at: Math.max(0, at), ability: saveAbility(sent) };
  }
  return null;
}
export const hasSave = text => !!imposedSave(text);
/** «half as much damage on a successful save», «metà dei danni se supera il tiro salvezza». */
export const halfOnSave = text => /half as much|half (?:of )?the damage|half damage|half that damage|takes? half|metà (?:dei |del |dei suoi )?dann|dimezz|la metà/i.test(String(text || ''));

// ---------- damage and healing ----------
const DICE = '(\\d+d\\d+(?:\\s*[+-]\\s*\\d+)?)';
const DTYPE = '(acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder|bludgeoning|piercing|slashing|acido|freddo|fuoco|forza|fulmine|necrotico|veleno|psichico|radioso|tuono|contundente|perforante|tagliente)';
const HIGHER = /\n\s*(?:at higher levels|ai livelli superiori|cantrip upgrade|potenziamento)/i;
/** The damage the spell deals: «8d6 fire», «2d8 bludgeoning + 4d6 cold» (before «at higher levels»); '' if none. */
export function damage(text) {
  const base = flat(String(text || '').split(HIGHER)[0]);
  const found = [];
  const add = (dice, type) => { const d = dice.replace(/\s+/g, ''), k = d + ' ' + type; if (!found.some(f => f.k === k)) found.push({ k, d, type }); };
  let m, re = new RegExp(DICE + '\\s+' + DTYPE + '\\s+damage', 'ig');
  while ((m = re.exec(base))) add(m[1], m[2].toLowerCase());
  re = new RegExp(DICE + '\\s+(?:punti ferita\\s+)?danni?\\s+(?:da |di )?' + DTYPE, 'ig');
  while ((m = re.exec(base))) add(m[1], m[2].toLowerCase());
  if (!found.length) { re = new RegExp(DICE + '\\s+(?:[a-z]+\\s+){0,2}damage', 'ig'); while ((m = re.exec(base))) add(m[1], ''); }
  if (!found.length) { re = new RegExp('(?:takes?|suffers?|deals?|subisce|infligge)\\s+' + DICE + '\\b(?!\\s*(?:hit points|punti ferita))', 'ig'); while ((m = re.exec(base))) add(m[1], ''); }
  return found.map(f => (f.d + (f.type ? ' ' + f.type : ''))).join(' + ');
}
/** A dice expression of healing: «regains 2d8+3 hit points», «regains hit points equal to 1d8 + your spellcasting ability modifier» (→ «1d8+MOD»), «regain 70 hit points». */
export function heal(text) {
  const x = flat(String(text || '').split(HIGHER)[0]);
  for (const sent of x.split(/(?<=[.;])\s+/)) {
    if (!/\b(?:regains?|restores?|recupera\w*|guarisce|ripristina\w*|heals?|cura)\b/i.test(sent)) continue;
    if (/temporary hit points|punti ferita temporanei/i.test(sent)) continue;
    const mod = /spellcasting (?:ability )?modifier|modificatore (?:di |della |dell')?(?:caratteristica )?(?:da incantatore|di lancio|per incantesimi)/i.test(sent);
    const m = new RegExp('(?:regains?|restores?|recupera\\w*|guarisce|ripristina\\w*|heals?)[^.;]{0,90}?' + DICE, 'i').exec(sent) || new RegExp(DICE + '\\s*(?:\\+\\s*your spellcasting|\\+\\s*il tuo modificatore|hit points|punti ferita)', 'i').exec(sent);
    if (m) return m[1].replace(/\s+/g, '') + (mod && !/[+-]\s*\d+$/.test(m[1]) ? '+MOD' : '');
    const n = /(?:regains?|restores?|recupera\w*|guarisce|ripristina\w*)[^.;]{0,40}?\b(\d+)\s*(?:hit points|punti ferita|pf)/i.exec(sent);
    if (n) return n[1];
  }
  return '';
}
/** A flat bonus to the armor class: «+5 alla CA», «+5 bonus to AC». */
export function acBonus(text) {
  const x = String(text || '');
  let m = /([+-]\d+)\s*(?:bonus\s+)?(?:alla\s+|to\s+|a\s+)?(?:your\s+|tua\s+)?(?:CA\b|AC\b|armor class|classe armatura)/i.exec(x);
  if (!m) m = /bonus\s+(?:di\s+|of\s+)?([+-]?\d+)\s*(?:alla\s+|to\s+)?(?:CA\b|AC\b|armor class|classe armatura)/i.exec(x);
  return m ? (/^[+-]/.test(m[1]) ? m[1] : '+' + m[1]) : '';
}

// ---------- conditions ----------
const EN = { Accecato: /\bblinded\b/i, Affascinato: /\bcharmed\b/i, Afferrato: /\bgrappled\b/i, Assordato: /\bdeafened\b/i, Avvelenato: /\bpoisoned\b/i, Incapacitato: /\bincapacitated\b/i, Invisibile: /\binvisible\b/i, Paralizzato: /\bparaly[sz]ed\b/i, Pietrificato: /\bpetrified\b/i, Prono: /\bprone\b/i, Spaventato: /\bfrightened\b/i, Stordito: /\bstunned\b/i, Svenuto: /\bunconscious\b/i, Trattenuto: /\brestrained\b/i };
const IT = { Accecato: /\baccecat[oaie]\b/i, Affascinato: /\baffascinat[oaie]\b/i, Afferrato: /\bafferrat[oaie]\b/i, Assordato: /\bassordat[oaie]\b/i, Avvelenato: /\bavvelenat[oaie]\b/i, Incapacitato: /\bincapacitat[oaie]\b/i, Invisibile: /\binvisibil[ei]\b/i, Paralizzato: /\bparalizzat[oaie]\b/i, Pietrificato: /\bpietrificat[oaie]\b/i, Prono: /\bpron[oae]\b/i, Spaventato: /\bspaventat[oaie]\b/i, Stordito: /\bstordit[oaie]\b/i, Svenuto: /\bsvenut[oaie]\b/i, Trattenuto: /\btrattenut[oaie]\b/i };
// sentences that talk about a condition without imposing it («can't be charmed», «ends the frightened condition»)
const NOT_IMPOSED = /\b(?:immun\w*|can'?t be|cannot be|ends?|remov\w*|suppress\w*|no longer|dispel\w*|already|cur(?:e|es|ed)|against being|if (?:the |it |a |an )?(?:target |creature )?(?:is|are)|while (?:the |it |you )?(?:target |creature )?(?:is|are)|finisce|termina|rimuove|già)\b/i;
/** The conditions the text imposes (it or en). */
export function conditions(text) {
  const sentences = flat(text).split(/(?<=[.;:])\s+|\n+/).filter(s => !NOT_IMPOSED.test(s));
  const x = sentences.join('. ');
  return CONDITIONS.map(c => c[0]).filter(k => IT[k] && IT[k].test(x) || EN[k] && EN[k].test(x));
}

// ---------- who and how many ----------
export const targetsWho = text => /\b(?:willing|consenziente|alleat[oi]|ally|allies|amic[oi])\b/i.test(text) ? 'allies' : /\b(?:ostile|nemic[oi]|enem(?:y|ies)|hostile)\b/i.test(text) ? 'enemies' : 'any';
/** How many creatures at most («up to three creatures», «a creature», «un bersaglio»); 0 = not said or an area. */
export function maxTargets(text) {
  const x = flat(String(text || '').split(HIGHER)[0]);
  if (area(x)) return 0;
  let m = /\bup to (\w+) (?:other |willing |hostile |different )?(?:creatures|targets|humanoids|beasts|allies|enemies|persons|people)\b/i.exec(x)
    || /\bfino a (\w+) (?:creature|bersagli|alleati|nemici|umanoidi)\b/i.exec(x);
  if (m) return wordNum(m[1]);
  m = /\b(?:choose|target|touch|a|one|scegli|bersaglio:?)\s+(?:a |an |one |un |uno |una )?(?:willing |hostile |single |other )?(creature|humanoid|beast|target|creatura|umanoide|bestia|bersaglio)\b/i.exec(x);
  return m ? 1 : 0;
}
/** «three glowing darts», «two rays»: how many projectiles (1 if it says nothing). */
export function projectiles(text) {
  const m = /\b(\w+)\s+(?:glowing |magical |fiery |radiant )?(darts|missiles|rays|bolts|orbs|dardi|raggi|dardo)\b/i.exec(flat(text));
  const n = m ? wordNum(m[1]) : 0;
  return n > 1 ? n : 1;
}
/** The spell hits by itself: no roll to hit and no saving throw («each dart hits», «automatically»). */
export const autoHit = text => /\bautomatically\b|\bnever miss|\beach (?:dart|missile)\b|\b(?:dart|missile)s? (?:hits?|strikes?)|colpisce automaticamente|non (?:manca|sbaglia)|ogni dardo/i.test(String(text || ''));
/** The damage is an extra bonus for later («an extra 1d6», «whenever you hit»), not damage dealt now. */
export const isBuff = text => /\b(?:extra|additional|whenever you hit|each time you hit|when you hit|aggiuntiv\w*|ogni volta che colpisci)\b/i.test(String(text || ''));
/** «disadvantage on the next attack roll it makes» (Vicious Mockery): a one-shot effect on the creature that fails the save. */
export const disNext = text => /(?:disadvantage on|svantaggio (?:al|ai|sul|sulla|sui))[^.]{0,50}(?:next|prossim\w*)[^.]{0,30}(?:attack|attacc\w*)/i.test(String(text || ''));
/** The spell makes an attack roll. */
export const spellAttack = text => /spell attack|attacco (?:in mischia |a distanza )?con incantesimo/i.test(String(text || ''));

/** Everything in one go, for a spell's text. */
export function read(text) {
  const tx = String(text || '');
  return { area: area(tx), conds: conditions(tx), rounds: durationRounds(tx), concentration: concentration(tx), ability: saveAbility(tx), half: hasSave(tx) && halfOnSave(tx) };
}

/** «3d4+3 force» from «1d4+1 force» × 3 (the dice and the flat part are multiplied; the type stays). */
export const times = (expr, n) => n <= 1 ? expr : String(expr).replace(/^\s*(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?\s*(.*)$/, (_, c, d, sg, fl, rest) => `${c * n}d${d}${fl ? sg + fl * n : ''}${rest ? ' ' + rest : ''}`);
