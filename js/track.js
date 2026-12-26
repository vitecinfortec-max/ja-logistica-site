/* Measurement: every click that can turn into a customer goes through jaTrack().
 *
 * WhatsApp messages already carry their origin (js/main.js adds "(Origem no site: ...)"), so the
 * sales team sees in each chat which block the customer came from, on any Vercel plan.
 * jaTrack() sends a Vercel Web Analytics custom event (Pro plan and up; on Hobby the
 * call is ignored) and, if Google Analytics is ever added, a gtag event. At most two
 * properties per event, the Vercel Pro limit.
 * Loaded on the home page before js/interactions.js, which tracks the quote form steps. */
(function () {
  'use strict';

  function jaTrack(name, data) {
    try { if (typeof window.va === 'function') window.va('event', { name: name, data: data || {} }); } catch (error) { /* never block the click */ }
    try { if (typeof window.gtag === 'function') window.gtag('event', name, data || {}); } catch (error) { /* idem */ }
  }
  window.jaTrack = jaTrack;

  var sectionNames = {
    clientes: 'clientes', diferenciais: 'diferenciais', sobre: 'sobre', servicos: 'serviços',
    setores: 'setores', 'venda-conteineres': 'venda de contêineres', cobertura: 'cobertura',
    galeria: 'galeria', duvidas: 'dúvidas', cotacao: 'cotação', contato: 'contato'
  };

  function placeOf(link) {
    if (link.closest('.mobile-actionbar')) return 'barra do celular';
    if (link.closest('.site-header')) return 'cabeçalho';
    if (link.closest('.hero')) return 'topo';
    if (link.closest('.closing-band')) return 'chamada final';
    if (link.closest('.site-footer')) return 'rodapé';
    if (link.parentElement === document.body) return 'botão flutuante';
    var section = link.closest('section[id], aside[id]');
    if (section && sectionNames[section.id]) return sectionNames[section.id];
    return 'outro';
  }

  // Capture phase: counted even if another handler stops the click.
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    var href = link.getAttribute('href');
    var place = placeOf(link);
    if (/^https:\/\/wa\.me\//.test(href)) {
      jaTrack('WhatsApp', { local: place });
    } else if (href.indexOf('tel:') === 0) {
      jaTrack('Telefone', { local: place });
    } else if (href === '#cotacao') {
      jaTrack('Cotação: botão', { local: place });
    } else if (/^\/servicos\//.test(href)) {
      jaTrack('Serviço: abrir página', { pagina: href.replace('/servicos/', ''), local: place });
    }
  }, true);
}());
