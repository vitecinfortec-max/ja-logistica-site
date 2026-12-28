(function () {
  'use strict';
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var coverage = document.querySelector('.coverage-explorer');
  if (coverage) {
    if ('IntersectionObserver' in window) {
      coverage.classList.add('coverage-fade');
      var mapObserver = new IntersectionObserver(function (entries) {
        if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
        coverage.classList.add('coverage-map-in-view');
        mapObserver.disconnect();
      }, { threshold: .2 });
      mapObserver.observe(coverage.querySelector('.coverage-map picture'));
    } else coverage.classList.add('coverage-map-in-view');
  }

  // Terminal photos: fades every 5 seconds while the section is on screen and nobody is using it.
  document.querySelectorAll('.terminal-carousel').forEach(function (root) {
    var slides = Array.from(root.querySelectorAll('.terminal-slide'));
    var controls = root.querySelector('.terminal-carousel-controls');
    var dots = Array.from(root.querySelectorAll('.terminal-dots button'));
    var current = 0, request = 0, timer = 0, visible = false, hovered = false, focused = false, touched = false, start = null;
    controls.hidden = false;

    // A hidden slide does not download its photo; it is revealed (still transparent) one step ahead.
    function prepare(index) {
      var slide = slides[(index + slides.length) % slides.length];
      slide.hidden = false;
      return slide.querySelector('img');
    }
    function schedule() {
      clearTimeout(timer);
      if (!visible || hovered || focused || touched || document.hidden || reducedMotion.matches) return;
      timer = setTimeout(function () { show(current + 1); }, 5000);
    }
    function show(index) {
      var next = (index + slides.length) % slides.length;
      var ticket = ++request;
      clearTimeout(timer);
      var photo = prepare(next);
      var ready = photo.decode ? photo.decode().catch(function () {}) : Promise.resolve();
      ready.then(function () {
        if (ticket !== request) return;
        current = next;
        slides.forEach(function (slide, i) {
          slide.classList.toggle('is-active', i === current);
          if (i === current) slide.removeAttribute('aria-hidden'); else slide.setAttribute('aria-hidden', 'true');
        });
        dots.forEach(function (dot, i) {
          if (i === current) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current');
        });
        if (visible) prepare(current + 1);
        schedule();
      });
    }

    controls.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) return;
      var dot = dots.indexOf(button);
      show(dot >= 0 ? dot : current + Number(button.dataset.step));
    });
    root.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    });
    root.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') { hovered = true; schedule(); } });
    root.addEventListener('pointerleave', function (event) { if (event.pointerType === 'mouse') { hovered = false; schedule(); } });
    root.addEventListener('focusin', function (event) { focused = event.target.matches(':focus-visible'); schedule(); });
    root.addEventListener('focusout', function (event) { if (!root.contains(event.relatedTarget)) { focused = false; schedule(); } });
    // After a touch the photos wait for the visitor; they move again once the section has left the screen and come back.
    root.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse') { touched = true; schedule(); }
      start = event.target.closest('button') ? null : { x: event.clientX, y: event.clientY };
    });
    window.addEventListener('pointerup', function (event) {
      if (!start) return;
      var dx = event.clientX - start.x, dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) show(current + (dx < 0 ? 1 : -1));
    });
    window.addEventListener('pointercancel', function () { start = null; });
    root.addEventListener('dragstart', function (event) { event.preventDefault(); });
    document.addEventListener('visibilitychange', schedule);
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', schedule);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) prepare(current + 1); else touched = false;
        schedule();
      }, { threshold: .4 }).observe(root);
    }
  });

  var toolbar = document.querySelector('.gallery-toolbar');
  var grid = document.querySelector('.gallery-grid');
  if (!toolbar || !grid) return;
  var cards = Array.from(grid.querySelectorAll('figure[data-gallery-categories]'));
  var buttons = Array.from(toolbar.querySelectorAll('[data-gallery-filter]'));
  var status = toolbar.querySelector('.gallery-filter-status');
  var imageSizes = new Map();
  grid.querySelectorAll('source[srcset]').forEach(function (source) { imageSizes.set(source, source.sizes); });
  var activeFilter = 'all';
  var animations = [];
  function matches(card, category) {
    return category === 'all' || card.dataset.galleryCategories.split(' ').includes(category);
  }
  function cancelAnimations() {
    animations.forEach(function (animation) { animation.cancel(); });
    animations = [];
  }
  function selectFilter(button) {
    var category = button.dataset.galleryFilter;
    if (category === activeFilter) return;
    activeFilter = category;
    cancelAnimations();
    // Cancel a pending entry animation before measuring card positions for this layout.
    cards.forEach(function (card) {
      if (card.getAnimations) card.getAnimations().forEach(function (animation) { animation.cancel(); });
    });
    grid.dataset.filtering = 'true';
    var before = new Map();
    cards.forEach(function (card) { if (!card.hidden) before.set(card, card.getBoundingClientRect()); });
    var visible = [];
    cards.forEach(function (card) {
      var show = matches(card, category);
      if (!show && card.contains(document.activeElement)) button.focus({ preventScroll: true });
      card.hidden = !show;
      if (show) visible.push(card);
    });
    grid.dataset.visibleCount = String(visible.length);
    imageSizes.forEach(function (original, source) {
      source.sizes = visible.length === 2
        ? '(min-width: 1200px) and (hover: hover) and (pointer: fine) min(46vw, 950px), ' + original
        : original;
    });
    buttons.forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); });
    status.textContent = visible.length + (visible.length === 1 ? ' foto · ' : ' fotos · ') + button.dataset.galleryLabel;
    if (reducedMotion.matches) return;
    visible.forEach(function (card) {
      if (!card.animate || card.contains(document.activeElement)) return;
      var after = card.getBoundingClientRect(), old = before.get(card);
      var from = old
        ? { transform: 'translate(' + (old.left - after.left) + 'px,' + (old.top - after.top) + 'px)', opacity: 1 }
        : { transform: 'translateY(8px)', opacity: .4 };
      var animation = card.animate([from, { transform: 'translate(0,0)', opacity: 1 }], {
        duration: 280, easing: 'cubic-bezier(.22,1,.36,1)'
      });
      animations.push(animation);
      animation.onfinish = function () { animations = animations.filter(function (item) { return item !== animation; }); };
    });
  }
  buttons.forEach(function (button) {
    var count = cards.filter(function (card) { return matches(card, button.dataset.galleryFilter); }).length;
    button.querySelector('span').textContent = count;
    button.setAttribute('aria-controls', 'operationGallery');
    button.addEventListener('click', function () { selectFilter(button); });
  });
  grid.addEventListener('focusin', function () { cancelAnimations(); });
  reducedMotion.addEventListener('change', function () { if (reducedMotion.matches) cancelAnimations(); });
  toolbar.hidden = false;
})();
