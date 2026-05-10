/* =============================================================
   Menu page logic
   - Fetch CSV (Google Sheets or local), cache 30 min in localStorage
   - Parse CSV (vanilla JS, supports quoted fields)
   - Render category tabs + sections + cards per PRD rules
   - Real-time search by name + description
   - Force-refresh with ?refresh=menu
============================================================= */
(function () {
  'use strict';

  var CONFIG = window.PUSHKIN_CONFIG || {};
  var CACHE_KEY = CONFIG.CACHE_KEY || 'pushkin_menu_data';
  var CACHE_TTL = CONFIG.CACHE_TTL || 30 * 60 * 1000;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }

  function sanitizeInput(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;');
  }

  function isFalsy(v) {
    if (v === undefined || v === null) return true;
    var s = String(v).trim().toLowerCase();
    return s === '' || s === '0' || s === 'false' || s === 'нет' || s === 'no';
  }

  function isTruthy(v) {
    if (v === undefined || v === null) return false;
    var s = String(v).trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'да' || s === 'yes';
  }

  /* ---------- CSV parser (vanilla, supports quoted fields, escaped quotes, CRLF) ---------- */
  function parseCSV(text) {
    var rows = [];
    var current = [];
    var field = '';
    var inQuotes = false;

    text = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else { inQuotes = false; }
        } else {
          field += c;
        }
      } else {
        if (c === '"') {
          inQuotes = true;
        } else if (c === ',') {
          current.push(field); field = '';
        } else if (c === '\n') {
          current.push(field); field = '';
          rows.push(current); current = [];
        } else {
          field += c;
        }
      }
    }
    if (field.length || current.length) {
      current.push(field);
      rows.push(current);
    }

    rows = rows.filter(function (r) {
      return r.length && r.some(function (cell) { return String(cell).trim() !== ''; });
    });

    if (!rows.length) return [];

    var headers = rows[0].map(function (h) { return String(h).trim(); });
    return rows.slice(1).map(function (r) {
      var obj = {};
      headers.forEach(function (h, idx) {
        obj[h] = r[idx] !== undefined ? String(r[idx]).trim() : '';
      });
      return obj;
    });
  }

  /* ---------- Cache ---------- */
  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.timestamp) return null;
      if (Date.now() - parsed.timestamp > CACHE_TTL) return null;
      return parsed.data;
    } catch (_) { return null; }
  }

  function writeCache(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        data: data,
        timestamp: Date.now(),
      }));
    } catch (_) { /* quota / private mode — ignore */ }
  }

  function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
  }

  /* ---------- Fetch ---------- */
  function buildSourceUrl() {
    if (CONFIG.MENU_SOURCE === 'google_sheets') {
      return CONFIG.GOOGLE_SHEETS_CSV_URL;
    }
    return CONFIG.LOCAL_CSV_PATH || 'data/menu.csv';
  }

  function fetchMenu() {
    var forceRefresh = new URLSearchParams(window.location.search).get('refresh') === 'menu';
    if (forceRefresh) clearCache();

    if (!forceRefresh) {
      var cached = readCache();
      if (cached) return Promise.resolve(cached);
    }

    var url = buildSourceUrl();
    if (!url || /\[SHEET_ID\]/i.test(url)) {
      // No real Google Sheets URL configured — fall back to local
      url = CONFIG.LOCAL_CSV_PATH || 'data/menu.csv';
    }

    return fetch(url, { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('Network error: ' + r.status);
        return r.text();
      })
      .then(function (text) {
        var data = parseCSV(text);
        writeCache(data);
        return data;
      });
  }

  /* ---------- Group items ---------- */
  function groupItems(items) {
    var sections = {};
    var order = [];
    items.forEach(function (item) {
      var section = (item.section || '').trim() || 'Меню';
      if (!sections[section]) {
        sections[section] = [];
        order.push(section);
      }
      sections[section].push(item);
    });

    order.forEach(function (s) {
      sections[s].sort(function (a, b) {
        var sortA = parseInt(a.sort, 10);
        var sortB = parseInt(b.sort, 10);
        if (isNaN(sortA)) sortA = 9999;
        if (isNaN(sortB)) sortB = 9999;
        if (sortA !== sortB) return sortA - sortB;
        return (a.name || '').localeCompare(b.name || '', 'ru');
      });
    });

    return { sections: sections, order: order };
  }

  /* ---------- Rendering ---------- */
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'dataset') {
          Object.keys(attrs[k]).forEach(function (dk) { node.dataset[dk] = attrs[k][dk]; });
        }
        else if (k === 'html') node.innerHTML = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c == null) return;
        if (typeof c === 'string') node.appendChild(document.createTextNode(c));
        else node.appendChild(c);
      });
    }
    return node;
  }

  function slug(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^\w\-а-яё]+/gi, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section';
  }

  function renderCard(item) {
    var card = el('div', {
      class: 'menu-card card-in' + (isTruthy(item.available) || (!isFalsy(item.available)) ? '' : ' is-unavailable'),
      dataset: {
        name: (item.name || '').toLowerCase(),
        desc: (item.description || '').toLowerCase(),
      },
    });

    // Some users may write "1"/"да". Available unless explicitly falsy.
    var unavailable = isFalsy(item.available);
    if (unavailable) card.classList.add('is-unavailable');

    if (item.photo) {
      var photoUrl = item.photo;
      // Append Unsplash sizing params automatically
      if (/images\.unsplash\.com/.test(photoUrl) && !/[?&]w=/.test(photoUrl)) {
        photoUrl += (photoUrl.indexOf('?') === -1 ? '?' : '&') + 'w=800&q=80&auto=format&fit=crop';
      }
      var imgWrap = el('div', { class: 'menu-card-img' });
      var img = el('img', {
        src: photoUrl,
        alt: item.name || '',
        loading: 'lazy',
        decoding: 'async',
        width: '800',
        height: '500',
      });
      // If the image fails to load, drop the photo area entirely.
      img.addEventListener('error', function () {
        if (imgWrap && imgWrap.parentNode) imgWrap.parentNode.removeChild(imgWrap);
      });
      imgWrap.appendChild(img);
      card.appendChild(imgWrap);
    }

    var body = el('div', { class: 'menu-card-body' });

    var h = el('h3');
    h.textContent = item.name || '';
    body.appendChild(h);

    if (item.description) {
      var desc = el('p', { class: 'desc', html: sanitizeInput(item.description) });
      body.appendChild(desc);
    }

    var hasWeight = item.weight && String(item.weight).trim() !== '';
    var hasPrice = item.price && String(item.price).trim() !== '';
    if (hasWeight || hasPrice) {
      var meta = el('div', { class: 'meta' });
      if (hasWeight) {
        var weightTxt = String(item.weight).trim();
        if (item.unit) weightTxt += ' ' + String(item.unit).trim();
        meta.appendChild(el('span', { class: 'weight' }, weightTxt));
      } else {
        meta.appendChild(el('span', { class: 'weight' }, ''));
      }
      if (hasPrice) {
        meta.appendChild(el('span', { class: 'price' }, String(item.price).trim() + ' ₽'));
      }
      body.appendChild(meta);
    }

    if (unavailable) {
      body.appendChild(el('span', { class: 'badge' }, 'Временно недоступно'));
    }

    card.appendChild(body);
    return card;
  }

  function renderSection(name, items) {
    var section = el('section', {
      class: 'menu-section',
      id: 'section-' + slug(name),
      dataset: { section: name },
    });

    section.appendChild(el('h2', { class: 'menu-section-title' }, name));

    // Group by subcategory preserving order of first appearance.
    var subOrder = [];
    var subMap = {};
    items.forEach(function (it) {
      var sub = (it.subcategory || '').trim();
      if (!subMap[sub]) { subMap[sub] = []; subOrder.push(sub); }
      subMap[sub].push(it);
    });

    subOrder.forEach(function (sub) {
      if (sub) {
        section.appendChild(el('h3', { class: 'menu-subcategory' }, sub));
      }
      var grid = el('div', { class: 'menu-grid' });
      subMap[sub].forEach(function (it) { grid.appendChild(renderCard(it)); });
      section.appendChild(grid);
    });

    return section;
  }

  function renderTabs(order, sections, container) {
    container.innerHTML = '';
    order.forEach(function (name, i) {
      var btn = el('button', {
        type: 'button',
        class: 'menu-tab' + (i === 0 ? ' is-active' : ''),
        dataset: { target: 'section-' + slug(name) },
      });
      btn.appendChild(document.createTextNode(name));
      var count = el('span', { class: 'count' }, '(' + sections[name].length + ')');
      btn.appendChild(count);
      container.appendChild(btn);
    });

    container.addEventListener('click', function (e) {
      var btn = e.target.closest('.menu-tab');
      if (!btn) return;
      var id = btn.dataset.target;
      var target = document.getElementById(id);
      if (!target) return;
      var y = target.getBoundingClientRect().top + window.scrollY - 110;
      window.scrollTo({ top: y, behavior: 'smooth' });
    });
  }

  function renderEmptyState(message) {
    var wrap = el('div', { class: 'menu-empty' });
    wrap.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>' +
      '<line x1="8" y1="11" x2="14" y2="11"/></svg>';
    wrap.appendChild(el('h3', null, 'Ничего не найдено'));
    wrap.appendChild(el('p', null, message || 'Попробуйте изменить запрос или выбрать другую категорию.'));
    return wrap;
  }

  function renderError(msg) {
    var wrap = el('div', { class: 'menu-empty' });
    wrap.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 9v3.5"/><circle cx="12" cy="16" r="0.6" fill="currentColor"/>' +
      '<path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>';
    wrap.appendChild(el('h3', null, 'Не удалось загрузить меню'));
    wrap.appendChild(el('p', null, msg || 'Проверьте подключение и попробуйте снова.'));
    return wrap;
  }

  /* ---------- Search ---------- */
  function applySearch(query) {
    var cards = $$('.menu-card');
    var q = query.trim().toLowerCase();
    var visibleBySection = {};
    cards.forEach(function (card) {
      var match = !q ||
        (card.dataset.name && card.dataset.name.indexOf(q) !== -1) ||
        (card.dataset.desc && card.dataset.desc.indexOf(q) !== -1);
      card.classList.toggle('is-leaving', !match);
      card.style.display = match ? '' : 'none';
      var section = card.closest('.menu-section');
      if (!section) return;
      var sid = section.id;
      if (match) visibleBySection[sid] = (visibleBySection[sid] || 0) + 1;
    });

    // Hide whole sections / subcategories with no matches.
    $$('.menu-section').forEach(function (section) {
      var visible = visibleBySection[section.id] || 0;
      section.style.display = visible ? '' : 'none';
      // Hide subcategory headers if all cards in their grid are hidden.
      var grids = $$('.menu-grid', section);
      grids.forEach(function (grid) {
        var anyVisible = $$('.menu-card', grid).some(function (c) { return c.style.display !== 'none'; });
        var prev = grid.previousElementSibling;
        if (prev && prev.classList.contains('menu-subcategory')) {
          prev.style.display = anyVisible ? '' : 'none';
        }
        grid.style.display = anyVisible ? '' : 'none';
      });
    });

    // Show / hide global empty state.
    var content = $('.menu-content');
    if (!content) return;
    var existing = content.querySelector('.menu-empty');
    var totalVisible = Object.keys(visibleBySection).reduce(function (a, k) { return a + visibleBySection[k]; }, 0);
    if (totalVisible === 0 && q) {
      if (!existing) content.appendChild(renderEmptyState('Попробуйте другой запрос.'));
    } else if (existing) {
      existing.remove();
    }
  }

  /* ---------- Boot ---------- */
  function boot() {
    var content = $('.menu-content');
    var tabsHost = $('.menu-tabs');
    var search = $('#menu-search');
    var clearBtn = $('.menu-search button.clear');
    if (!content) return;

    fetchMenu()
      .then(function (data) {
        var grouped = groupItems(data || []);
        var order = grouped.order;
        var sections = grouped.sections;

        content.innerHTML = '';
        if (!order.length) {
          content.appendChild(renderEmptyState('Меню пока пустое — загляните позже.'));
          if (tabsHost) tabsHost.innerHTML = '';
          return;
        }

        if (tabsHost) renderTabs(order, sections, tabsHost);
        order.forEach(function (name) {
          content.appendChild(renderSection(name, sections[name]));
        });

        if (search) {
          var wrap = search.closest('.menu-search');
          search.addEventListener('input', function () {
            applySearch(search.value);
            if (wrap) wrap.classList.toggle('has-value', search.value.length > 0);
          });
          if (clearBtn) {
            clearBtn.addEventListener('click', function () {
              search.value = '';
              applySearch('');
              if (wrap) wrap.classList.remove('has-value');
              search.focus();
            });
          }
        }

        // Activate first tab as user scrolls.
        var sectionEls = $$('.menu-section');
        var tabBtns = $$('.menu-tab');
        if (sectionEls.length && tabBtns.length && 'IntersectionObserver' in window) {
          var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              var id = entry.target.id;
              tabBtns.forEach(function (b) {
                b.classList.toggle('is-active', b.dataset.target === id);
              });
            });
          }, { rootMargin: '-45% 0px -50% 0px' });
          sectionEls.forEach(function (s) { observer.observe(s); });
        }
      })
      .catch(function (err) {
        console.error('[menu] failed', err);
        content.innerHTML = '';
        content.appendChild(renderError('Не удалось загрузить меню. Попробуйте позже.'));
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
