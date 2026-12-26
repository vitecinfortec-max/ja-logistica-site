
(function () {
  'use strict';
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var form = document.getElementById('quoteForm');
  if (form) {
    var service = document.getElementById('quoteService');
    var cargo = document.getElementById('quoteCargo');
    var destination = document.getElementById('quoteDestination');
    var result = document.getElementById('quoteResult');
    var routeRow = document.getElementById('quoteRouteRow');
    function getQuoteData() {
      return {
        service: service.value,
        name: document.getElementById('quoteName').value.trim(),
        origin: document.getElementById('quoteOrigin').value.trim(),
        destination: destination.disabled ? '' : destination.value.trim(),
        cargo: cargo.value.trim(),
        local: destination.disabled
      };
    }
    function updatePreview() {
      form.querySelector('.quote-preview').hidden = false;
      var data = getQuoteData();
      ['service', 'name', 'origin', 'destination', 'cargo'].forEach(function (key) {
        var target = form.querySelector('[data-preview="' + key + '"]');
        var row = form.querySelector('[data-preview-row="' + key + '"]');
        if (target) {
          target.textContent = data[key] || (key === 'service' ? 'Selecione um serviço' : key === 'cargo' ? 'Descreva sua carga' : '');
          target.classList.toggle('is-empty', !data[key]);
        }
        if (row) row.hidden = !data[key];
      });
      document.getElementById('quotePreviewOriginLabel').textContent = data.local ? 'Local da operação' : 'Origem';
      var missing = Number(!data.service) + Number(!data.cargo);
      var status = document.getElementById('quotePreviewStatus');
      var text = missing ? missing + (missing === 1 ? ' campo obrigatório pendente' : ' campos obrigatórios pendentes') : 'Pronto para revisar no WhatsApp';
      if (status.textContent !== text) status.textContent = text;
      status.classList.toggle('is-ready', !missing);
    }
    function syncService() {
      var local = service.value === 'Armazenagem' || service.value === 'Movimentação de cargas';
      document.getElementById('quoteOriginLabel').textContent = local ? 'Local da operação' : 'Origem';
      document.getElementById('quoteDestinationField').hidden = local;
      destination.disabled = local;
      if (routeRow) routeRow.classList.toggle('form-row-local', local);
      result.hidden = true;
      updatePreview();
    }
    // Accept only known service URLs; never reflect an arbitrary query value.
    var requestedService = new URLSearchParams(window.location.search).get('servico');
    var serviceFromPage = {
      'cargas-especiais': 'Cargas especiais',
      'conteineres': 'Contêineres e carga geral',
      'armazenagem': 'Armazenagem',
      'movimentacao-de-cargas': 'Movimentação de cargas'
    };
    if (Object.prototype.hasOwnProperty.call(serviceFromPage, requestedService)) {
      service.value = serviceFromPage[requestedService];
    }
    service.addEventListener('change', syncService);
    form.addEventListener('change', updatePreview);
    form.addEventListener('reset', function () { window.requestAnimationFrame(syncService); });
    form.addEventListener('input', function () {
      cargo.setCustomValidity('');
      result.hidden = true;
      updatePreview();
    });
    document.querySelectorAll('[data-quote-service]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        service.value = link.dataset.quoteService;
        syncService();
      });
    });
    // Steps: one fieldset at a time; each must be valid before the next one opens.
    var steps = Array.from(form.querySelectorAll('.quote-step'));
    var progress = Array.from(form.querySelectorAll('.quote-progress span'));
    var stepCount = document.getElementById('quoteStepCount');
    var backButton = form.querySelector('.quote-back');
    var nextButton = form.querySelector('.quote-next');
    var submitButton = form.querySelector('.quote-submit');
    var currentStep = 1;
    function track(name, data) { if (window.jaTrack) window.jaTrack(name, data); }
    function stepIsValid(step) {
      if (step === 2) cargo.setCustomValidity(cargo.value.trim() ? '' : 'Descreva a carga para preparar sua cotação.');
      var fields = Array.from(steps[step - 1].querySelectorAll('input, select, textarea')).filter(function (field) { return !field.disabled; });
      for (var i = 0; i < fields.length; i += 1) {
        if (!fields[i].checkValidity()) { fields[i].reportValidity(); return false; }
      }
      return true;
    }
    function showStep(step, moveFocus) {
      currentStep = step;
      steps.forEach(function (fieldset, index) { fieldset.hidden = index !== step - 1; });
      progress.forEach(function (bar, index) { bar.classList.toggle('is-done', index < step); });
      stepCount.textContent = 'Passo ' + step + ' de ' + steps.length + ': ' + steps[step - 1].dataset.stepName;
      backButton.hidden = step === 1;
      nextButton.hidden = step === steps.length;
      submitButton.hidden = step !== steps.length;
      if (step === steps.length) updatePreview();
      if (!moveFocus) return;
      var first = steps[step - 1].querySelector('input:not([disabled]), select, textarea');
      if (first) first.focus({ preventScroll: true });
      var top = form.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.4) {
        form.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
      }
    }
    function goNext() {
      if (!stepIsValid(currentStep)) return;
      if (currentStep === 1) track('Cotação: etapa', { etapa: '1 serviço', servico: service.value });
      if (currentStep === 2) track('Cotação: etapa', { etapa: '2 rota e carga', servico: service.value });
      showStep(Math.min(currentStep + 1, steps.length), true);
    }
    nextButton.addEventListener('click', goNext);
    backButton.addEventListener('click', function () { showStep(Math.max(currentStep - 1, 1), true); });
    form.addEventListener('reset', function () { showStep(1, false); });
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (currentStep < steps.length) { goNext(); return; }
      cargo.setCustomValidity(cargo.value.trim() ? '' : 'Descreva a carga para preparar sua cotação.');
      if (!form.reportValidity()) return;
      track('Cotação: enviada', { servico: service.value, local: 'formulário' });
      var data = getQuoteData();
      var lines = ['Olá, Luis Antonio! Vim pelo site da J.A Logística e gostaria de uma cotação.', ''];
      if (data.name) lines.push('Nome: ' + data.name);
      lines.push('Serviço: ' + data.service);
      if (data.origin) lines.push((data.local ? 'Local da operação: ' : 'Origem: ') + data.origin);
      if (data.destination) lines.push('Destino: ' + data.destination);
      lines.push('Carga / detalhes: ' + data.cargo);
      lines.push('', '(Origem no site: formulário de cotação)');
      var url = 'https://wa.me/5585991753831?text=' + encodeURIComponent(lines.join('\n'));
      document.getElementById('quoteFallback').href = url;
      result.hidden = false;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    syncService();
    showStep(1, false);
    form.hidden = false;
  }

  var dialog = document.getElementById('galleryDialog');
  var allLinks = Array.from(document.querySelectorAll('.gallery-open'));
  var links = allLinks;
  if (!dialog || typeof dialog.showModal !== 'function' || !links.length) return;
  var current = 0;
  var opener;
  var quoteDestination = null;
  var request = 0;
  var photoAnimation = null;
  var image = document.getElementById('galleryImage');
  var status = document.getElementById('galleryLoadStatus');
  var thumbnailStrip = document.getElementById('galleryThumbnails');
  var operationDetails = document.getElementById('galleryOperationDetails');
  var category = document.getElementById('galleryCategory');
  var thumbnails = [];
  function stopPhotoAnimation() {
    if (photoAnimation) { photoAnimation.cancel(); photoAnimation = null; }
  }
  reducedMotion.addEventListener('change', function () { if (reducedMotion.matches) stopPhotoAnimation(); });
  function prepareThumbnails() {
    if (!thumbnailStrip) return;
    thumbnailStrip.replaceChildren();
    thumbnails = [];
    links.forEach(function (link, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'gallery-thumbnail';
      button.setAttribute('aria-label', 'Foto ' + (index + 1) + ' de ' + links.length + ': ' + link.closest('figure').querySelector('figcaption strong').textContent);
      var picture = link.querySelector('picture').cloneNode(true);
      picture.querySelectorAll('source').forEach(function (source) { source.sizes = '96px'; });
      var preview = picture.querySelector('img');
      preview.alt = ''; preview.loading = 'lazy'; preview.removeAttribute('id');
      var number = document.createElement('span');
      number.textContent = index + 1; number.setAttribute('aria-hidden', 'true');
      button.append(picture, number);
      button.addEventListener('click', function () { showPhoto(index); });
      thumbnailStrip.appendChild(button);
      thumbnails.push(button);
    });
  }
  function updateThumbnails() {
    thumbnails.forEach(function (button, index) {
      button.setAttribute('aria-pressed', String(index === current));
      button.tabIndex = index === current ? 0 : -1;
    });
    if (thumbnails[current]) {
      var button = thumbnails[current];
      var left = button.offsetLeft - thumbnailStrip.offsetLeft - (thumbnailStrip.clientWidth - button.offsetWidth) / 2;
      thumbnailStrip.scrollTo({ left: left, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
  }
  function showPhoto(index) {
    current = (index + links.length) % links.length;
    stopPhotoAnimation();
    updateThumbnails();
    var link = links[current];
    var figure = link.closest('figure');
    var title = figure.querySelector('figcaption strong').textContent;
    var serial = ++request;
    document.getElementById('galleryTitle').textContent = title;
    document.getElementById('galleryDescription').textContent = figure.querySelector('figcaption > p').textContent;
    document.getElementById('galleryCounter').textContent = (current + 1) + ' de ' + links.length;
    document.getElementById('galleryOriginal').href = link.href;
    if (category) category.textContent = figure.querySelector('.gallery-category').textContent;
    if (operationDetails) {
      var content = figure.querySelector('.operation-story-content');
      operationDetails.replaceChildren();
      if (content) operationDetails.appendChild(content.cloneNode(true));
    }
    image.hidden = true;
    image.removeAttribute('src');
    image.alt = link.querySelector('img').alt;
    status.hidden = false;
    status.textContent = 'Carregando foto…';
    var loader = new Image();
    loader.onload = function () {
      if (serial !== request || !dialog.open) return;
      image.src = loader.src;
      image.hidden = false;
      status.hidden = true;
      if (!reducedMotion.matches && image.animate) photoAnimation = image.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    };
    loader.onerror = function () {
      if (serial !== request || !dialog.open) return;
      status.textContent = 'Não foi possível carregar a foto. Tente abrir a imagem original abaixo.';
    };
    loader.src = link.href;
  }
  function openOperation(link, trigger) {
    links = allLinks.filter(function (item) { return !item.closest('figure').hidden; });
    var index = links.indexOf(link);
    if (index < 0) return;
    opener = trigger;
    quoteDestination = null;
    prepareThumbnails();
    dialog.showModal();
    dialog.scrollTop = 0;
    document.documentElement.classList.add('gallery-modal-open');
    document.dispatchEvent(new Event('gallery:visibility'));
    showPhoto(index);
  }
  allLinks.forEach(function (link) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openOperation(link, link);
    });
    var summary = link.closest('figure').querySelector('.operation-story > summary');
    if (!summary) return;
    summary.setAttribute('aria-haspopup', 'dialog');
    summary.setAttribute('aria-label', 'Ver detalhes da operação: ' + link.closest('figure').querySelector('figcaption strong').textContent);
    summary.addEventListener('click', function (event) {
      event.preventDefault();
      openOperation(link, summary);
    });
  });
  if (operationDetails) operationDetails.addEventListener('click', function (event) {
    var link = event.target.closest('.operation-quote');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    var field = document.getElementById('quoteService');
    var target = document.getElementById('cotacao');
    var name = link.dataset.operationService;
    if (!field || !target || !Array.from(field.options).some(function (option) { return option.value === name; })) return;
    event.preventDefault();
    field.value = name;
    field.dispatchEvent(new Event('change', { bubbles: true }));
    var url = new URL(location.href);
    url.searchParams.set('servico', new URL(link.href).searchParams.get('servico'));
    url.hash = 'cotacao';
    history.pushState(null, '', url);
    quoteDestination = { field: field, section: target };
    dialog.close();
  });
  document.getElementById('galleryClose').addEventListener('click', function () { dialog.close(); });
  document.getElementById('galleryPrev').addEventListener('click', function () { showPhoto(current - 1); });
  document.getElementById('galleryNext').addEventListener('click', function () { showPhoto(current + 1); });
  dialog.addEventListener('keydown', function (event) {
    if (event.ctrlKey || event.metaKey || event.altKey || (operationDetails && operationDetails.contains(event.target))) return;
    var next;
    if (event.key === 'ArrowLeft') next = current - 1;
    if (event.key === 'ArrowRight') next = current + 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = links.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      showPhoto(next);
      if (event.target.closest('.gallery-thumbnail')) thumbnails[current].focus({ preventScroll: true });
    }
  });
  dialog.addEventListener('click', function (event) {
    if (event.target !== dialog) return;
    var rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', function () {
    request++;
    stopPhotoAnimation();
    image.hidden = true;
    image.removeAttribute('src');
    document.documentElement.classList.remove('gallery-modal-open');
    document.dispatchEvent(new Event('gallery:visibility'));
    if (quoteDestination) {
      var destination = quoteDestination;
      quoteDestination = null;
      destination.section.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
      destination.field.focus({ preventScroll: true });
    } else if (opener) opener.focus({ preventScroll: true });
  });
})();

/* Client strip: logos beyond its edge never count as "near the screen", so lazy loading alone
   leaves gaps as they slide in. Load them all once the section comes close. */
(function () {
  'use strict';
  var strip = document.querySelector('.logo-strip');
  if (!strip) return;
  function loadAll() {
    strip.querySelectorAll('img[loading="lazy"]').forEach(function (img) { img.loading = 'eager'; });
  }
  if (!('IntersectionObserver' in window)) { loadAll(); return; }
  var observer = new IntersectionObserver(function (entries) {
    if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
    observer.disconnect();
    loadAll();
  }, { rootMargin: '600px 0px' });
  observer.observe(strip);
})();

/* One orange button per screen. While the hero's own button is in view the header shows a plain link and the
   floating WhatsApp waits until the hero is gone and again while the quote form is on screen; beside the quote form and the container sales button the header one is an outline. */
(function () {
  'use strict';
  var root = document.documentElement;
  var heroButton = document.querySelector('.hero-ctas .btn-primary');
  if (!heroButton || !('IntersectionObserver' in window)) { root.classList.remove('hero-cta-visible', 'whatsapp-wait'); return; }
  new IntersectionObserver(function (entries) {
    root.classList.toggle('hero-cta-visible', entries[entries.length - 1].isIntersecting);
  }).observe(heroButton);
  var holding = new Set([document.querySelector('.hero')]);
  var waiting = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { holding[entry.isIntersecting ? 'add' : 'delete'](entry.target); });
    root.classList.toggle('whatsapp-wait', holding.size > 0);
  }, { rootMargin: '-90px 0px 0px 0px' });
  document.querySelectorAll('.hero, #quoteForm').forEach(function (element) { waiting.observe(element); });
  var visible = new Set();
  var sections = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { visible[entry.isIntersecting ? 'add' : 'delete'](entry.target); });
    root.classList.toggle('section-cta-visible', visible.size > 0);
  }, { rootMargin: '-90px 0px 0px 0px' });
  document.querySelectorAll('.container-offer-contact, .quote-nav').forEach(function (element) { sections.observe(element); });
})();
