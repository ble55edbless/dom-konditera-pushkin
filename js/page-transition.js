/* =============================================================
   Cross-page transition (multi-page links: index.html ↔ menu.html)
   - Intercepts navigation to internal HTML pages
   - Plays exit animation, then loads the target page
   - Plays enter animation on load
============================================================= */
(function () {
  'use strict';

  var main = document.querySelector('main');
  if (!main) return;

  // Enter animation on initial page load.
  main.classList.add('is-entering');
  main.addEventListener('animationend', function onEnter() {
    main.classList.remove('is-entering');
    main.removeEventListener('animationend', onEnter);
  });

  // Intercept clicks on internal HTML links (e.g. /menu.html, /index.html).
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a) return;
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;

    var href = a.getAttribute('href');
    if (!href) return;
    if (a.target && a.target !== '_self') return;
    if (a.hasAttribute('download')) return;

    // Only handle internal .html links.
    var isInternalHtml = /^(\.\/)?[\w\-/]+\.html(\?.*)?(#.*)?$/.test(href) ||
                         href === 'index.html' || href === 'menu.html';
    if (!isInternalHtml) return;

    e.preventDefault();

    main.classList.add('is-exiting');
    main.addEventListener('animationend', function onExit() {
      main.removeEventListener('animationend', onExit);
      window.scrollTo({ top: 0, behavior: 'instant' in window.scrollTo ? 'instant' : 'auto' });
      window.location.href = href;
    });
  });
})();
