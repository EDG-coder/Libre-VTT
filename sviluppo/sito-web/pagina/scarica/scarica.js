// La pagina «Scarica»: riconosce sistema e processore dal browser (userAgentData, se c'è, altrimenti lo user agent),
// consiglia il file giusto e sotto lascia tutte le versioni. Tutto resta nel browser: non si manda niente a nessuno.
(function () {
  const $ = id => document.getElementById(id);
  const t = (s, v) => window.PLG.t(s, v);
  const R = 'https://github.com/EDG-coder/Libre-VTT/releases/latest/download/';
  // ogni sistema: titolo, requisiti, file principale (testo, nome file) e gli altri
  const SO = {
    windows: { nome: 'Windows', req: 'Windows 10 e 11, 64 bit (Intel, AMD e ARM)', main: ['Scarica l\'installatore (.exe)', 'LIBRE-VTT-Setup.exe'], altri: [['In alternativa: Installa-LIBRE-VTT-Windows.cmd', 'Installa-LIBRE-VTT-Windows.cmd']] },
    mac: { nome: 'macOS', req: 'macOS 11 o più recente, Apple Silicon e Intel', main: ['Scarica LIBRE-VTT.dmg', 'LIBRE-VTT.dmg'], nota: 'La prima volta: Impostazioni di Sistema › Privacy e sicurezza › Apri comunque.' },
    linux: { nome: 'Linux', req: '64 bit: Intel, AMD, ARM e RISC-V', main: ['Scarica l\'installatore (.sh)', 'Installa-LIBRE-VTT-Linux.sh'], nota: 'Poi: bash Installa-LIBRE-VTT-Linux.sh' },
    android: { nome: 'Android', req: 'Android 7 o più recente, telefoni e tablet', main: ['Scarica l\'APK (quasi tutti i telefoni)', 'LIBRE-VTT-Android-arm64.apk'], altri: [['Telefoni più vecchi: APK universale', 'LIBRE-VTT-Android.apk']] },
    ios: { nome: 'iPhone e iPad', req: 'Per giocare basta il browser: «Gioca ora» qui sopra.', main: ['App (.ipa, con Sideloadly o AltStore)', 'LIBRE-VTT-iOS.ipa'], altri: [['Progetto Xcode (.zip)', 'LIBRE-VTT-Xcode.zip']] }
  };
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function scheda(k, grande) {
    const s = SO[k], a = el('article', grande ? 'grande' : '');
    a.append(el('h3', '', s.nome), el('p', 'req', t(s.req)));
    const b = el('a', 'btn ' + (k === 'ios' ? '' : 'primo'), t(s.main[0])); b.href = R + s.main[1]; a.append(b);
    for (const [x, f] of s.altri || []) { const l = el('a', 'altro', t(x)); l.href = R + f; a.append(l); }
    if (s.nota) a.append(el('span', 'altro', t(s.nota)));
    return a;
  }

  // ---------- riconoscere il sistema ----------
  const ua = navigator.userAgent || '';
  const info = { so: '', arch: '', bit: '', versione: '', browser: '' };
  function base() {
    const piatt = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/android/i.test(ua)) info.so = 'android';
    else if (/iPhone|iPad|iPod/.test(ua) || (/Mac/.test(piatt) && navigator.maxTouchPoints > 1)) info.so = 'ios';
    else if (/Win/i.test(piatt) || /Windows/.test(ua)) info.so = 'windows';
    else if (/Mac/i.test(piatt) || /Macintosh/.test(ua)) info.so = 'mac';
    else if (/Linux|X11|CrOS/i.test(piatt + ua)) info.so = 'linux';
    if (/aarch64|arm64|armv8/i.test(ua)) info.arch = 'arm';
    else if (/x86_64|x64|Win64|WOW64|amd64/i.test(ua)) info.arch = 'x86';
    else if (/riscv/i.test(ua)) info.arch = 'riscv';
    info.browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? (navigator.brave ? 'Brave' : 'Chrome') : /Safari\//.test(ua) ? 'Safari' : '';
    if (/Windows NT 10/.test(ua)) info.versione = '10/11';
  }
  async function dettagli() {
    const d = navigator.userAgentData;
    if (!d || !d.getHighEntropyValues) return;
    try {
      const h = await d.getHighEntropyValues(['architecture', 'bitness', 'platformVersion']);
      if (h.architecture === 'arm') info.arch = 'arm'; else if (h.architecture === 'x86') info.arch = 'x86';
      if (h.bitness) info.bit = h.bitness;
      if (info.so === 'windows' && h.platformVersion) info.versione = parseInt(h.platformVersion, 10) >= 13 ? '11' : '10';
      if (info.so === 'mac' && h.platformVersion) info.versione = h.platformVersion.split('.')[0];
    } catch {}
  }
  const ARCH = { arm: 'ARM', x86: 'Intel / AMD', riscv: 'RISC-V' };

  function disegna() {
    const box = $('consiglio'); box.textContent = '';
    const k = info.so;
    if (!k) {
      box.append(el('p', 'rileva', t('Non riesco a riconoscere il tuo sistema: scegli qui sotto.')));
    } else {
      const s = SO[k], dove = [s.nome + (info.versione && (k === 'windows') ? ' ' + info.versione : ''), info.arch ? t(ARCH[info.arch]) : '', info.bit ? info.bit + ' ' + t('bit') : '', info.browser].filter(Boolean).join(' · ');
      box.append(el('p', 'rileva', t('Il tuo sistema:') + ' ' + dove), el('h2', '', t('La versione giusta per te')));
      const c = scheda(k, true), w = el('div', 'consigliata'); w.append(c); box.append(w);
      const consigli = el('ul', 'consigli');
      if (k === 'ios') consigli.append(el('li', '', t('Su iPhone e iPad la via più semplice è giocare dal browser, senza installare niente.')));
      if (k === 'mac') consigli.append(el('li', '', t('Il .dmg funziona sia sui Mac con chip Apple sia sui Mac Intel: non devi scegliere.')));
      if (k === 'windows') consigli.append(el('li', '', t('L\'installatore funziona su Windows 10 e 11, sia Intel/AMD sia ARM.')));
      if (k === 'linux') consigli.append(el('li', '', t('Il programma di installazione sceglie da solo la versione per il tuo processore.')));
      if (k === 'android') consigli.append(el('li', '', t('Se il telefono ha più di qualche anno e l\'app non parte, prova l\'APK universale.')));
      if (k === 'ios' || k === 'android') { const g = el('li'); const a = el('a', '', t('Gioca ora dal browser')); a.href = '../gioca-ora/'; g.append(a); consigli.append(g); }
      if (consigli.children.length) box.append(consigli);
      box.append(el('p', 'nota', t('Non è il tuo sistema? Le altre versioni sono qui sotto.')));
    }
    const tutte = $('tutte'); tutte.textContent = '';
    for (const x of Object.keys(SO)) tutte.append(scheda(x));
  }
  base(); disegna();
  dettagli().then(disegna);
  window.PLG.su(disegna);
})();
