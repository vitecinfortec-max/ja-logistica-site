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
