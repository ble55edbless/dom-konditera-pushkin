/* =============================================================
   Дом кондитера Пушкин — main.js
   - Navbar scroll behavior
   - Mobile drawer
   - Scroll reveal (IntersectionObserver)
   - Scroll-to-top button
   - Smooth scroll + active nav link
   - Contact form validation + sanitization
   - About image parallax
============================================================= */
(function () {
  'use strict';

  /* ---------- Helpers ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }

  function sanitizeInput(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .trim();
  }

  /* ---------- Navbar scroll ---------- */
  function initNavbarScroll() {
    var navbar = $('.navbar');
    if (!navbar) return;

    var solidByDefault = navbar.classList.contains('is-solid');

    function update() {
      if (solidByDefault) return; // pages other than index keep solid
      if (window.scrollY > 60) {
        navbar.classList.add('is-scrolled');
      } else {
        navbar.classList.remove('is-scrolled');
      }
    }

    update();
    window.addEventListener('scroll', update, { passive: true });
  }

  /* ---------- Mobile drawer ---------- */
  function initDrawer() {
    var toggle = $('.nav-toggle');
    var drawer = $('.nav-drawer');
    var overlay = $('.nav-overlay');
    if (!toggle || !drawer || !overlay) return;

    function open() {
      toggle.classList.add('is-open');
      drawer.classList.add('is-open');
      overlay.classList.add('is-open');
      document.body.classList.add('has-drawer-open');
      toggle.setAttribute('aria-expanded', 'true');
    }
    function close() {
      toggle.classList.remove('is-open');
      drawer.classList.remove('is-open');
      overlay.classList.remove('is-open');
      document.body.classList.remove('has-drawer-open');
      toggle.setAttribute('aria-expanded', 'false');
    }

    toggle.addEventListener('click', function () {
      if (drawer.classList.contains('is-open')) close();
      else open();
    });

    overlay.addEventListener('click', close);

    $$('.nav-drawer a').forEach(function (a) {
      a.addEventListener('click', close);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) close();
    });
  }

  /* ---------- Smooth scroll for in-page anchors ---------- */
  function initSmoothScroll() {
    $$('a[href^="#"]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (!href || href === '#') return;
      a.addEventListener('click', function (e) {
        var target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        var y = target.getBoundingClientRect().top + window.scrollY - 70;
        window.scrollTo({ top: y, behavior: 'smooth' });
        history.replaceState(null, '', href);
      });
    });
  }

  /* ---------- Active nav link ---------- */
  function initActiveLink() {
    var sections = $$('main section[id]');
    var links = $$('.nav-links a[href^="#"]');
    if (!sections.length || !links.length) return;

    var byId = {};
    links.forEach(function (l) {
      var id = (l.getAttribute('href') || '').replace('#', '');
      if (id) byId[id] = l;
    });

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var id = entry.target.id;
        var link = byId[id];
        if (!link) return;
        if (entry.isIntersecting) {
          links.forEach(function (l) { l.classList.remove('is-active'); });
          link.classList.add('is-active');
        }
      });
    }, { rootMargin: '-40% 0px -50% 0px', threshold: 0 });

    sections.forEach(function (s) { observer.observe(s); });
  }

  /* ---------- Scroll reveal ---------- */
  function initReveal() {
    var nodes = $$('.reveal, .reveal-stagger');
    if (!nodes.length) return;
    if (!('IntersectionObserver' in window)) {
      nodes.forEach(function (n) { n.classList.add('is-revealed'); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    nodes.forEach(function (n) { observer.observe(n); });
  }

  /* ---------- Scroll-to-top ---------- */
  function initToTop() {
    var btn = $('.to-top');
    if (!btn) return;

    function update() {
      if (window.scrollY > 400) btn.classList.add('is-visible');
      else btn.classList.remove('is-visible');
    }

    update();
    window.addEventListener('scroll', update, { passive: true });

    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- About image parallax ---------- */
  function initAboutParallax() {
    var img = $('.about-image img');
    if (!img) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var parent = img.parentElement;
    var ticking = false;

    function update() {
      var rect = parent.getBoundingClientRect();
      var vh = window.innerHeight;
      if (rect.bottom < 0 || rect.top > vh) {
        ticking = false;
        return;
      }
      var progress = (rect.top + rect.height / 2 - vh / 2) / vh;
      var translateY = Math.max(-30, Math.min(30, -progress * 40));
      img.style.transform = 'translateY(' + translateY.toFixed(1) + 'px) scale(1.06)';
      ticking = false;
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  }

  /* ---------- Contact form ---------- */
  var validators = {
    name:    function (v) { var t = String(v || '').trim(); return t.length >= 2 && t.length <= 100; },
    phone:   function (v) { return /^[\+]?[\d\s\-\(\)]{7,15}$/.test(String(v || '').trim()); },
    message: function (v) { return String(v || '').trim().length <= 500; },
  };

  var errorMessages = {
    name:    'Введите имя (от 2 до 100 символов).',
    phone:   'Введите корректный номер телефона.',
    message: 'Сообщение слишком длинное (макс. 500 символов).',
  };

  function setFieldError(field, message) {
    var wrapper = field.closest('.field');
    if (!wrapper) return;
    var errorEl = wrapper.querySelector('.field-error');
    if (message) {
      wrapper.classList.add('is-invalid');
      if (errorEl) errorEl.textContent = message;
    } else {
      wrapper.classList.remove('is-invalid');
      if (errorEl) errorEl.textContent = '';
    }
  }

  function validateField(field) {
    var name = field.name;
    var validator = validators[name];
    if (!validator) return true;
    var value = field.value;
    if ((name === 'name' || name === 'phone') && !value.trim()) {
      setFieldError(field, 'Это поле обязательно.');
      return false;
    }
    if (!validator(value)) {
      setFieldError(field, errorMessages[name]);
      return false;
    }
    setFieldError(field, '');
    return true;
  }

  function initContactForm() {
    var form = $('#contact-form');
    if (!form) return;
    var status = form.querySelector('.form-status');

    var fields = $$('input[name], textarea[name]', form);
    fields.forEach(function (f) {
      f.addEventListener('blur', function () { validateField(f); });
      f.addEventListener('input', function () {
        var wrapper = f.closest('.field');
        if (wrapper && wrapper.classList.contains('is-invalid')) validateField(f);
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      fields.forEach(function (f) { if (!validateField(f)) ok = false; });
      if (!ok) {
        if (status) {
          status.style.color = '#B5371A';
          status.textContent = 'Пожалуйста, проверьте поля и попробуйте снова.';
        }
        return;
      }
      var clean = {
        name:    sanitizeInput(form.name.value),
        phone:   sanitizeInput(form.phone.value),
        message: sanitizeInput(form.message.value),
      };
      // No backend yet — log sanitized payload and show a friendly success.
      console.info('[Pushkin contact form]', clean);
      form.reset();
      fields.forEach(function (f) { setFieldError(f, ''); });
      if (status) {
        status.style.color = '';
        status.textContent =
          'Спасибо, ' + clean.name + '! Мы свяжемся с вами по телефону ' + clean.phone + '.';
      }
    });
  }

  /* ---------- Year in footer ---------- */
  function initYear() {
    $$('[data-year]').forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  /* ---------- Boot ---------- */
  function boot() {
    initNavbarScroll();
    initDrawer();
    initSmoothScroll();
    initActiveLink();
    initReveal();
    initToTop();
    initAboutParallax();
    initContactForm();
    initYear();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
