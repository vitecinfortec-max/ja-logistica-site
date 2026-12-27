'use strict';
// Writes the source pages. scripts/build-site.js then turns every photo into its responsive versions.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const write = (file, content) => fs.writeFileSync(path.join(root, file), content);
require('./build-services-menu.js')();
// build-operations.js filled the home gallery's operation details; the gallery was removed, so it no longer runs.
const home = read('index.html');
const services = JSON.parse(read('data/services.json'));
const origin = 'https://www.jalogisticas.com';
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const arrow = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>';
const plus = '<span class="faq-indicator" aria-hidden="true"><svg focusable="false" viewBox="0 0 24 24"><path d="M5 12h14"/><path class="faq-plus" d="M12 5v14"/></svg></span>';
function extract(pattern, description) {
  const match = home.match(pattern);
  if (!match) throw new Error('Trecho compartilhado não encontrado: ' + description);
  return match[0];
}
// The home page starts with its quiet header button; pages without that hero must not.
const sharedHead = home.slice(home.indexOf('<head>'), home.indexOf('</head>') + 7).replace(",'hero-cta-visible','whatsapp-wait'", '');
function rebase(html) {
  return html.replace(/(href|src)="(assets|css|js)\//g, '$1="/$2/')
    .replace(/href="#(diferenciais|sobre|servicos|venda-conteineres|cobertura|clientes|contato|cotacao)"/g, 'href="/#$1"');
}
const sharedHeader = rebase(extract(/<a class="skip-link"[\s\S]*?<\/header>/, 'cabeçalho'))
  .replace('href="#topo" class="brand"', 'href="/" class="brand"');
const sharedFooter = rebase(extract(/<footer class="site-footer">[\s\S]*?<\/footer>/, 'rodapé'));
// Floating WhatsApp button and the phone action bar: from the footer's end to the end of the bar.
const sharedActions = rebase((home.slice(home.indexOf('</footer>') + 9).match(/^[\s\S]*?<nav class="mobile-actionbar[\s\S]*?<\/nav>\n?/) || [''])[0]);
if (!sharedActions.includes('mobile-actionbar')) throw new Error('Barra de ações não encontrada na página inicial');
const sharedContainerSales = rebase(extract(/<div class="container-offer">[\s\S]*?<div class="container-offer-contact">[\s\S]*?<\/div>\s*<\/div>/, 'venda de contêineres'))
  // The containers page already opens with this photo, so its band goes without it.
  .replace(/<picture class="container-offer-photo">[\s\S]*?<\/picture>\s*/, '');
const sharedMainScript = rebase(extract(/<script src="js\/main\.js[^"]*"[^>]*><\/script>/, 'script principal'));
function picture(photo, eager = false) {
  if (!fs.existsSync(path.join(root, 'assets/img', photo.file + '.jpg'))) throw new Error('Foto ausente: ' + photo.file);
  return '<picture><img sizes="(min-width: 1200px) and (hover: hover) and (pointer: fine) min(50vw, 1000px), (max-width: 800px) calc(100vw - 64px), 560px" src="/assets/img/' + photo.file +
    '.jpg" alt="' + escape(photo.alt) + '" width="' + photo.width + '" height="' + photo.height +
    '" decoding="async" ' + (eager ? 'fetchpriority="high"' : 'loading="lazy"') + '></picture>';
}
function heroMedia(service) {
  const photos = [service.hero, ...(service.heroGallery || [])];
  if (photos.length < 2) return '<figure class="service-photo service-photo-hero">' + picture(service.hero, true) + '<figcaption>' + escape(service.hero.caption) + '</figcaption></figure>';
  return '<figure class="service-photo service-photo-hero service-photo-carousel" data-service-carousel role="group" aria-roledescription="carrossel" aria-label="Fotos de ' + escape(service.name) + '">' +
    '<div class="service-carousel-stage" style="--service-photo-ratio:' + service.hero.width + ' / ' + service.hero.height + '">' +
    photos.map((photo, i) => '<div class="service-carousel-slide' + (i === 0 ? ' is-active' : '') + '" data-carousel-slide role="group" aria-roledescription="slide" aria-label="Foto ' + (i + 1) + ' de ' + photos.length + '" aria-hidden="' + (i !== 0) + '"' + (i === 0 ? '' : ' hidden') + '>' + picture(photo, i === 0) + '</div>').join('') +
    '<div class="service-carousel-controls" role="group" aria-label="Escolher foto" hidden>' +
    photos.map((photo, i) => '<button type="button" class="service-carousel-dot" data-carousel-index="' + i + '" aria-pressed="' + (i === 0) + '" aria-label="Mostrar foto ' + (i + 1) + ' de ' + photos.length + ': ' + escape(photo.caption) + '"></button>').join('') +
    '</div></div><figcaption class="service-carousel-captions" aria-live="off">' +
    photos.map((photo, i) => '<span class="service-carousel-caption' + (i === 0 ? ' is-active' : '') + '" data-carousel-caption aria-hidden="' + (i !== 0) + '">' + escape(photo.caption) + '</span>').join('') +
    '</figcaption></figure>';
}
const servicePath = service => '/servicos/' + service.slug;
fs.mkdirSync(path.join(root, 'servicos'), {recursive: true});
for (const service of services) {
  const url = origin + servicePath(service);
  const quote = '/?servico=' + service.slug + '#cotacao';
  const whatsapp = 'https://wa.me/5585991753831?text=' + encodeURIComponent(
    'Olá, Luis Antonio! Vim pelo site da J.A Logística e gostaria de uma cotação.\n\nServiço: ' + service.name + '\n');
  let head = sharedHead;
  // Coverage map and gallery filters are only present on the home page.
  // The first-screen layer is home-only; the container band style is for the containers page.
  head = head.replace(/\s*<link rel="stylesheet" href="css\/(?:explore|operations|first-screen)\.css[^"]*">/g, '');
  if (service.slug !== 'conteineres') head = head.replace(/\s*<link rel="stylesheet" href="css\/container-offer\.css[^"]*">/, '');
  head = head.replace(/<title>[\s\S]*?<\/title>/, '<title>' + escape(service.metaTitle) + '</title>')
    .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="' + escape(service.description) + '">')
    .replace(/<link rel="canonical"[^>]*>/, '<link rel="canonical" href="' + url + '">')
    .replace(/(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*"/g, '$1' + escape(service.metaTitle) + '"')
    .replace(/(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*"/g, '$1' + escape(service.description) + '"')
    .replace(/(<meta property="og:url" content=")[^"]*"/, '$1' + url + '"');
  const homeSchema = JSON.parse(extract(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, 'dados da empresa')
    .replace(/^<script[^>]*>|<\/script>$/g, ''));
  // The home page holds a @graph; the business node is the LocalBusiness entry.
  const business = (homeSchema['@graph'] || [homeSchema]).find(node => node['@type'] === 'LocalBusiness');
  delete business['@context'];
  business['@id'] = origin + '/#empresa';
  const schema = {'@context':'https://schema.org', '@graph':[
    business,
    {'@type':'Service','@id':url + '#servico',name:service.title,serviceType:service.name,
      description:service.description,url,image:origin + '/assets/img/' + service.hero.file + '.jpg',
      provider:{'@id':origin + '/#empresa'},
      areaServed:service.slug === 'armazenagem' || service.slug === 'movimentacao-de-cargas'
        ? {'@type':'City',name:'Caucaia, Ceará'}
        : ['Nordeste do Brasil','Parte da região Norte do Brasil']},
    {'@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:'Início',item:origin + '/'},
      {'@type':'ListItem',position:2,name:'Serviços',item:origin + '/#servicos'},
      {'@type':'ListItem',position:3,name:service.name,item:url}
    ]},
    {'@type':'FAQPage','@id':url + '#duvidas',mainEntity:service.faqs.map(([question, answer]) =>
      ({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}}))}
  ]};
  head = rebase(head.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>'))
    .replace(/<link rel="stylesheet" href="\/css\/refresh\.css/, '<link rel="stylesheet" href="/css/services.css?v=20261108-grupo2">\n$&');
  const actions = sharedActions.replace('href="#cotacao"', 'href="' + quote + '"')
    .replace(/href="https:\/\/wa\.me\/5585991753831\?text=[^"]*"/g, 'href="' + escape(whatsapp) + '"');
  const html = [
    '<!DOCTYPE html>',
    '<!-- Gerado por scripts/build-service-pages.js. Edite data/services.json ou o gerador. -->',
    '<html lang="pt-BR">', head, '<body class="service-page">', sharedHeader,
    '<main id="topo" tabindex="-1">',
    '  <section class="service-intro" aria-labelledby="serviceTitle"><div class="container">',
    '    <nav class="service-breadcrumb" aria-label="Caminho de navegação"><ol><li><a href="/">Início</a></li><li><a href="/#servicos">Serviços</a></li><li aria-current="page">' + escape(service.name) + '</li></ol></nav>',
    '    <div class="service-intro-grid"><div class="service-intro-copy">',
    '      <h1 id="serviceTitle">' + escape(service.title) + '</h1>',
    '      <p class="service-lead">' + escape(service.intro) + '</p>',
    '      <div class="service-page-actions"><a class="service-primary" href="' + quote + '" aria-label="Solicitar cotação: ' + escape(service.name) + '"><span>Solicitar cotação</span>' + arrow + '</a><a class="service-text-link" href="#detalhes">Conhecer o serviço <span aria-hidden="true">↓</span></a></div>',
    '      <p class="service-location"><span aria-hidden="true"></span>' + escape(service.tag) + '</p></div>',
    '      ' + heroMedia(service),
    '    </div></div></section>',
    '  <section id="detalhes" class="service-content-section" aria-labelledby="includesTitle"><div class="container">',
    '    <div class="service-section-heading"><h2 id="includesTitle">' + escape(service.includesTitle) + '</h2><p>' + escape(service.includesIntro) + '</p></div>',
    '    <ul class="advantages-list service-capability-list">',
    ...service.includes.map(([title, text]) => '      <li><h3>' + escape(title) + '</h3><p>' + escape(text) + '</p></li>'),
    '    </ul></div></section>',
    ...(service.slug === 'conteineres' ? ['  <div id="venda-conteineres" class="container service-sales-section">' + sharedContainerSales + '</div>'] : []),
    '  <section class="service-planning service-content-section" aria-labelledby="planningTitle"><div class="container service-planning-grid">',
    '    <div class="service-planning-visual"><figure class="service-photo">' + picture(service.detailPhoto) + '<figcaption>' + escape(service.detailPhoto.caption) + '</figcaption></figure>',
    '      <div class="service-location-note"><strong>Nosso terminal</strong><p>Rodovia CE 155, 16.226 · Distrito Industrial<br>Caucaia (CE), em frente à fábrica do Cimento Apodi.</p><a href="/#contato">Ver localização e contatos <span aria-hidden="true">↗</span></a></div></div>',
    '    <div class="service-planning-copy"><h2 id="planningTitle">' + escape(service.planningTitle) + '</h2><p>' + escape(service.planningIntro) + '</p>',
    '      <ul class="service-checklist">' + service.checklist.map(([title, text]) => '<li><span aria-hidden="true">✓</span><div><strong>' + escape(title) + '</strong><p>' + escape(text) + '</p></div></li>').join('') + '</ul>',
    '      <a class="service-primary" href="' + quote + '" aria-label="Preencher cotação: ' + escape(service.name) + '"><span>Preparar minha cotação</span>' + arrow + '</a><p class="service-quote-note">Você revisa a mensagem e conclui o envio pelo WhatsApp.</p>',
    '    </div></div></section>',
    '  <section class="section faq-section" aria-labelledby="serviceFaqTitle"><div class="container faq-layout">',
    '    <div class="faq-intro"><h2 id="serviceFaqTitle" class="section-title">Dúvidas sobre o serviço</h2><p>Informações para planejar sua operação com mais clareza.</p>',
    '      <div class="faq-help"><h3>Fale com Luis Antonio</h3><p>Comercial · (85) 9 9175-3831</p><a class="faq-help-link" href="' + escape(whatsapp) + '" target="_blank" rel="noopener">Conversar pelo WhatsApp ' + arrow + '</a><a class="service-email" href="mailto:luis.antonio@jalogisticas.com">luis.antonio@jalogisticas.com</a></div></div>',
    '    <div class="faq-list">',
    ...service.faqs.map(([question, answer]) => '      <details><summary><span>' + escape(question) + '</span>' + plus + '</summary><p>' + escape(answer) + '</p></details>'),
    '    </div></div></section>',
    '  <section class="service-related service-content-section" aria-labelledby="relatedTitle"><div class="container">',
    '    <div class="service-section-heading"><h2 id="relatedTitle">Outros serviços para sua operação</h2></div>',
    '    <div class="service-related-grid">' + services.filter(other => other.slug !== service.slug).map(other => '<a class="service-related-link" href="' + servicePath(other) + '"><div><span>' + escape(other.category) + '</span><h3>' + escape(other.name) + '</h3></div>' + arrow + '</a>').join('') + '</div>',
    '  </div></section>', '</main>', sharedFooter, actions, sharedMainScript, ...(service.heroGallery && service.heroGallery.length ? ['<script src="/js/service-carousel.js?v=20260927-1" defer></script>'] : []), '</body>', '</html>', ''
  ].join('\n');
  write('servicos/' + service.slug + '.html', html);
  console.log('Gerado: ' + servicePath(service));
}
// Not-found page: same header and footer, kept out of the sitemap and of search results.
const notFoundHead = rebase(sharedHead
  .replace(/\s*<link rel="stylesheet" href="css\/(?:explore|operations|showcase|first-screen|container-offer)\.css[^"]*">/g, '')
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/, '')
  .replace(/<link rel="canonical"[^>]*>\n?/, '')
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Página não encontrada | J.A Logística</title>')
  .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="Esta página não existe. Veja os serviços da J.A Logística ou solicite uma cotação.">\n<meta name="robots" content="noindex">'));
write('404.html', [
  '<!DOCTYPE html>',
  '<!-- Gerado por scripts/build-service-pages.js. -->',
  '<html lang="pt-BR">', notFoundHead, '<body class="service-page">', sharedHeader,
  '<main id="topo" tabindex="-1">',
  '  <section class="not-found"><div class="container">',
  '    <h1>Página não encontrada</h1>',
  '    <p>O endereço pode ter mudado. Escolha um serviço abaixo ou fale com o comercial pela cotação.</p>',
  '    <a class="btn btn-primary" href="/#cotacao">Solicitar cotação</a>',
  '    <ul class="not-found-links">' + services.map(service => '<li><a href="' + servicePath(service) + '">' + escape(service.name) + '</a></li>').join('') + '<li><a href="/">Página inicial</a></li></ul>',
  '  </div></section>',
  '</main>', sharedFooter, sharedActions, sharedMainScript, '</body>', '</html>', ''
].join('\n'));
console.log('Gerado: /404');
// Privacy policy: says only what the site really does with the quote form.
const policyTitle = 'Política de privacidade | J.A Logística';
const policyText = 'O que o formulário de cotação da J.A Logística coleta, para onde os dados vão e como pedir a exclusão.';
const policyUrl = origin + '/privacidade';
const policyHead = rebase(sharedHead
  .replace(/\s*<link rel="stylesheet" href="css\/(?:explore|operations|showcase|first-screen|container-offer)\.css[^"]*">/g, '')
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/, '')
  .replace(/<link rel="canonical"[^>]*>/, '<link rel="canonical" href="' + policyUrl + '">')
  .replace(/<title>[\s\S]*?<\/title>/, '<title>' + policyTitle + '</title>')
  .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="' + policyText + '">')
  .replace(/(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*"/g, '$1' + policyTitle + '"')
  .replace(/(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*"/g, '$1' + policyText + '"')
  .replace(/(<meta property="og:url" content=")[^"]*"/, '$1' + policyUrl + '"'));
write('privacidade.html', [
  '<!DOCTYPE html>',
  '<!-- Gerado por scripts/build-service-pages.js. -->',
  '<html lang="pt-BR">', policyHead, '<body class="service-page">', sharedHeader,
  '<main id="topo" tabindex="-1">',
  '  <section class="policy"><div class="container"><div class="policy-body">',
  '    <h1>Política de privacidade</h1>',
  '    <p>Esta página explica o que acontece com os dados que você informa no site da J.A LOGISTICA LTDA, CNPJ 58.180.321/0001-03, com terminal na Rodovia CE 155, 16.226, Distrito Industrial, Caucaia (CE).</p>',
  '    <h2>O que o formulário de cotação pede</h2>',
  '    <ul><li>Serviço desejado e descrição da carga</li><li>Cidades de origem e destino, se você quiser informar</li><li>Seu nome, se você quiser informar</li></ul>',
  '    <h2>Para onde os dados vão</h2>',
  '    <p>O site não armazena esses dados. Ao concluir, o formulário monta uma mensagem e abre o WhatsApp. Ela só chega à nossa equipe quando você toca em enviar.</p>',
  '    <p>A mensagem também indica em que parte do site você clicou. Depois do envio, recebemos o seu número, e a conversa fica no WhatsApp.</p>',
  '    <h2>Para que usamos</h2>',
  '    <p>Usamos as informações para responder ao seu contato, preparar a cotação e combinar o serviço.</p>',
  '    <h2>Com quem são compartilhados</h2>',
  '    <p>A mensagem passa pelo WhatsApp, que segue a política de privacidade dele. O site é hospedado pela Vercel, que pode registrar dados técnicos de acesso, como o endereço IP. O site não usa cookies nem ferramentas de publicidade.</p>',
  '    <h2>Como pedir acesso, correção ou exclusão</h2>',
  '    <p>Escreva para <a href="mailto:luis.antonio@jalogisticas.com">luis.antonio@jalogisticas.com</a> ou ligue para <a href="tel:+5585991753831">(85) 9 9175-3831</a>. Informe o número de WhatsApp usado no contato para localizarmos a conversa.</p>',
  '    <p>Atualizada em 27 de dezembro de 2026.</p>',
  '    <a class="btn btn-primary" href="/#cotacao">Solicitar cotação</a>',
  '  </div></div></section>',
  '</main>', sharedFooter, sharedActions, sharedMainScript, '</body>', '</html>', ''
].join('\n'));
console.log('Gerado: /privacidade');
write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  ['/', ...services.map(servicePath), '/privacidade'].map(route => '  <url><loc>' + origin + route + '</loc><lastmod>' + new Date().toISOString().slice(0, 10) + '</lastmod></url>').join('\n') + '\n</urlset>\n');
