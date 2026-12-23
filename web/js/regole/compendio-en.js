// Le parole fisse delle voci del compendio (taglie, tipi, abilità, danni, sensi…) in inglese. Stanno qui e non
// in lingua-en.js perché sono parole brevi, che altrove possono essere nomi scritti da chi gioca («Drago», «Veleno»).
// parola('nuotare 40 ft.') → «swim 40 ft.»; ciò che non si conosce resta com'è.
(function () {
  const EN = {
    // taglie
    'Minuscola': 'Tiny', 'Piccola': 'Small', 'Media': 'Medium', 'Grande': 'Large', 'Enorme': 'Huge', 'Mastodontica': 'Gargantuan',
    // tipi di creatura
    'Aberrazione': 'Aberration', 'Bestia': 'Beast', 'Celestiale': 'Celestial', 'Costrutto': 'Construct', 'Drago': 'Dragon', 'Elementale': 'Elemental', 'Folletto': 'Fey', 'Gigante': 'Giant',
    'Immondo': 'Fiend', 'Melma': 'Ooze', 'Mostruosità': 'Monstrosity', 'Non morto': 'Undead', 'Sciame': 'Swarm', 'Umanoide': 'Humanoid', 'Vegetale': 'Plant',
    // velocità, sensi, note
    'volare': 'fly', 'nuotare': 'swim', 'scalare': 'climb', 'scavare': 'burrow', 'fluttuare': 'hover', 'armatura naturale': 'natural armor',
    'Percezione passiva': 'passive Perception', 'Scurovisione': 'Darkvision', 'Vista cieca': 'Blindsight', 'Vista pura': 'Truesight', 'Percezione tellurica': 'Tremorsense',
    // abilità
    'Acrobazia': 'Acrobatics', 'Addestrare animali': 'Animal Handling', 'Arcano': 'Arcana', 'Atletica': 'Athletics', 'Furtività': 'Stealth', 'Indagare': 'Investigation', 'Inganno': 'Deception',
    'Intimidire': 'Intimidation', 'Intrattenere': 'Performance', 'Intuizione': 'Insight', 'Medicina': 'Medicine', 'Natura': 'Nature', 'Percezione': 'Perception', 'Persuasione': 'Persuasion',
    'Rapidità di mano': 'Sleight of Hand', 'Religione': 'Religion', 'Sopravvivenza': 'Survival', 'Storia': 'History',
    // danni
    'Acido': 'Acid', 'Contundente': 'Bludgeoning', 'Forza': 'Force', 'Freddo': 'Cold', 'Fulmine': 'Lightning', 'Fuoco': 'Fire', 'Necrotico': 'Necrotic', 'Perforante': 'Piercing', 'Psichico': 'Psychic',
    'Radioso': 'Radiant', 'Tagliente': 'Slashing', 'Tuono': 'Thunder', 'Veleno': 'Poison',
    // condizioni
    'Accecato': 'Blinded', 'Affascinato': 'Charmed', 'Afferrato': 'Grappled', 'Assordato': 'Deafened', 'Avvelenato': 'Poisoned', 'Incapacitato': 'Incapacitated', 'Indebolimento': 'Exhaustion',
    'Paralizzato': 'Paralyzed', 'Pietrificato': 'Petrified', 'Privo di sensi': 'Unconscious', 'Prono': 'Prone', 'Spaventato': 'Frightened', 'Stordito': 'Stunned', 'Trattenuto': 'Restrained',
    // classi e sottoclassi
    'Barbaro': 'Barbarian', 'Bardo': 'Bard', 'Chierico': 'Cleric', 'Druido': 'Druid', 'Guerriero': 'Fighter', 'Ladro': 'Rogue', 'Mago': 'Wizard', 'Monaco': 'Monk', 'Paladino': 'Paladin', 'Stregone': 'Sorcerer',
    'Archetipo del ladro': 'Roguish Archetype', 'Archetipo del ranger': 'Ranger Archetype', 'Archetipo marziale': 'Martial Archetype', 'Cammino primordiale': 'Primal Path', 'Circolo druidico': 'Druid Circle',
    'Collegio bardico': 'Bard College', 'Dominio divino': 'Divine Domain', 'Giuramento sacro': 'Sacred Oath', 'Origine stregonesca': 'Sorcerous Origin', 'Patrono ultraterreno': 'Otherworldly Patron',
    'Tradizione arcana': 'Arcane Tradition', 'Tradizione monastica': 'Monastic Tradition',
    // talenti
    'Dono epico': 'Epic Boon', 'Generale': 'General', 'Origine': 'Origin', 'Stile di combattimento': 'Fighting Style',
    // scuole di magia
    'Abiurazione': 'Abjuration', 'Ammaliamento': 'Enchantment', 'Divinazione': 'Divination', 'Evocazione': 'Conjuration', 'Illusione': 'Illusion', 'Invocazione': 'Evocation', 'Necromanzia': 'Necromancy',
    'Trasmutazione': 'Transmutation',
    // rarità
    'Comune': 'Common', 'Non comune': 'Uncommon', 'Raro': 'Rare', 'Molto raro': 'Very Rare', 'Leggendario': 'Legendary', 'Artefatto': 'Artifact', 'Varia': 'Varies',
    // oggetti
    'Altri strumenti': 'Other Tools', 'Anelli': 'Rings', 'Anello': 'Ring', 'Arma': 'Weapon', 'Armatura': 'Armor', 'Armature leggere': 'Light Armor', 'Armature medie': 'Medium Armor',
    'Armature pesanti': 'Heavy Armor', 'Armi': 'Weapons', 'Armi a distanza': 'Ranged Weapons', 'Armi a distanza da guerra': 'Martial Ranged Weapons', 'Armi da guerra': 'Martial Weapons',
    'Armi da mischia': 'Melee Weapons', 'Armi da mischia da guerra': 'Martial Melee Weapons', 'Bacchetta': 'Wand', 'Bacchette': 'Wands', 'Bastone': 'Staff', 'Bastoni': 'Staves',
    'Cavalcature e veicoli': 'Mounts and Vehicles', 'Da guerra, a distanza': 'Martial, ranged', 'Da guerra, mischia': 'Martial, melee', 'Dotazioni': 'Equipment Packs',
    'Equipaggiamento da avventura': 'Adventuring Gear', 'Equipaggiamento standard': 'Standard Gear', 'Focus arcani': 'Arcane Focuses', 'Focus druidici': 'Druidic Focuses', 'Giochi': 'Gaming Sets',
    'Kit': 'Kits', 'Munizioni': 'Ammunition', 'Oggetti meravigliosi': 'Wondrous Items', 'Pergamena': 'Scroll', 'Pozione': 'Potion', 'Pozioni': 'Potions', 'Semplice, a distanza': 'Simple, ranged',
    'Semplice, mischia': 'Simple, melee', 'Simboli sacri': 'Holy Symbols', 'Strumenti': 'Tools', 'Strumenti da artigiano': "Artisan's Tools", 'Strumenti musicali': 'Musical Instruments', 'Verga': 'Rod',
    // proprietà e maestrie delle armi
    'A due mani': 'Two-Handed', 'Accurata': 'Finesse', 'Da lancio': 'Thrown', 'Leggera': 'Light', 'Pesante': 'Heavy', 'Portata': 'Reach', 'Ricarica': 'Loading', 'Speciale': 'Special', 'Versatile': 'Versatile',
    'Fendere': 'Cleave', 'Fiaccare': 'Sap', 'Intaccare': 'Nick', 'Rallentare': 'Slow', 'Rovesciare': 'Topple', 'Sfiorare': 'Graze', 'Spingere': 'Push', 'Tormentare': 'Vex'
  };
  const ha = k => Object.prototype.hasOwnProperty.call(EN, k);
  const pezzo = p => {
    if (ha(p)) return EN[p];
    const m = /^(\D+?)( [\d–-].*)$/.exec(p);                    // «volare 80 ft.»
    if (m && m[1] !== 'Ricarica' && ha(m[1])) return EN[m[1]] + m[2];
    return p.replace(/^Ricarica (?=\d)/, 'Recharge ').replace(/^(\d+)\/giorno$/, '$1/day').replace(/^([\d.,]+) (mo|ma|mr|me|mp)$/, (_, n, c) => n + ' ' + { mo: 'gp', ma: 'sp', mr: 'cp', me: 'ep', mp: 'pp' }[c]);
  };
  window.parolaCompendio = s => {
    if (typeof s !== 'string' || !s || !window.LIBRE_I18N || window.LIBRE_I18N.lingua !== 'en') return s;
    return ha(s) ? EN[s] : s.split(/(, | \(|\)|; )/).map(pezzo).join('');
  };
})();
