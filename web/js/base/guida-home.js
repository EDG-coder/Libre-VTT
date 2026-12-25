// Su iPhone il browser non concede lo schermo intero: l'unico modo è aggiungere il tavolo alla schermata Home
// e aprirlo da lì. Lo si spiega a chi gioca, una volta sola; si può continuare anche senza.
(() => {
  'use strict';
  const CHIUSA = 'libre-guida-home';
  const el = document.documentElement;
  const serve = () => /iPhone|iPod/.test(navigator.userAgent)
    && !el.requestFullscreen && !el.webkitRequestFullscreen
    && navigator.standalone !== true && !matchMedia('(display-mode: standalone)').matches
    && !(window.LIBRE_NATIVO && window.LIBRE_NATIVO.disponibile)
    // chi conduce dal sito no: l'app sulla Home ha una memoria sua e non troverebbe la campagna salvata nel browser
    && !/[?&]master\b/.test(location.search) && !el.classList.contains('vista-giocatore');
  try { if (localStorage.getItem(CHIUSA) || !serve()) return; } catch { return; }

  const CONDIVIDI = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M8 11H6v10h12V11h-2"/></svg>';
  const d = document.createElement('dialog');
  d.id = 'guidaHome';
  d.dataset.noi18n = '';
  d.tabIndex = -1;
  d.setAttribute('aria-labelledby', 'guidaHomeTitolo');
  // Non tutti i browser per iPhone sanno mettere un sito sulla Home: chi non è tra quelli che lo sanno fare
  // (e i browser dentro le app) viene mandato a Safari. Brave ha lo user agent di un altro: si riconosce a parte
  const ua = navigator.userAgent;
  const sa = !navigator.brave && (/(CriOS|EdgiOS|FxiOS)\//.test(ua)
    || (/Version\/[\d.]+.*Safari\//.test(ua) && !/(Ddg|OPT|GSA)\//.test(ua)));
  const scrivi = () => {
    d.innerHTML = '<button type="button" class="ghX">✕</button><img src="favicon.svg" alt="" width="96" height="96">'
      + '<h2 id="guidaHomeTitolo"></h2><p class="ghSotto"></p><p class="ghTocca"><span></span>' + CONDIVIDI + '<span></span></p>'
      + '<p class="ghDove"></p><button type="button" class="ghAvanti"></button>';
    const [prima, dopo] = d.querySelectorAll('.ghTocca span');
    d.querySelector('h2').textContent = tr(sa ? 'Aggiungi alla schermata Home' : 'Apri il link in Safari');
    d.querySelector('.ghSotto').textContent = tr(sa
      ? 'Aperto da lì, il tavolo occupa tutto lo schermo.'
      : 'Questo browser non può mettere il tavolo sulla schermata Home. Safari sì, e da lì occupa tutto lo schermo.');
    prima.textContent = tr(sa ? 'Tocca Condividi' : 'In Safari tocca Condividi');
    dopo.textContent = tr('poi «Aggiungi alla schermata Home»');
    d.querySelector('.ghDove').textContent = tr(sa
      ? 'Non vedi Condividi? Cercalo nel menu del browser. Se la voce non c\'è, apri il link in Safari.'
      : 'Condividi è dentro il menu ⋯ di Safari.');
    d.querySelector('.ghAvanti').textContent = tr(sa ? 'Continua nel browser' : 'Continua con questo browser');
    d.querySelector('.ghX').setAttribute('aria-label', tr('Chiudi'));
    for (const b of d.querySelectorAll('button')) b.addEventListener('click', () => d.close());
  };
  d.addEventListener('close', () => { try { localStorage.setItem(CHIUSA, '1'); } catch {} d.remove(); });
  addEventListener('lingua', () => { if (d.isConnected) scrivi(); });
  // dopo le altre finestre (il benvenuto con la lingua), per non coprirle
  const prova = () => {
    if (document.querySelector('dialog[open]')) return setTimeout(prova, 600);
    scrivi(); document.body.append(d); d.showModal(); d.focus();   // il riquadro di selezione non parte sulla X
  };
  addEventListener('load', () => setTimeout(prova, 800));
})();
