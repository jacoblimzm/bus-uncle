/**
 * app.js — Main application: views, rendering, auto-refresh, clock, theme, wake lock
 */

(() => {
  const app    = document.getElementById('app');
  const addBtn = document.getElementById('add-btn');
  const clockEl = document.getElementById('clock');

  let refreshTimer   = null;
  let clockTimer     = null;
  let wakeLock       = null;
  let currentView    = 'home';
  let stopsData      = null; // cached after first search view visit

  // ── Tablet landscape detection ──────────────────────────────────────────────

  function isTabletLandscape() {
    return window.innerWidth >= 768 && window.matchMedia('(orientation: landscape)').matches;
  }

  // ── Theme ───────────────────────────────────────────────────────────────────

  function initTheme() {
    const saved = Storage.getTheme();
    if (saved) {
      document.documentElement.dataset.theme = saved;
    }
    // If no saved override, CSS media query handles it automatically.
    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
  }

  function toggleTheme() {
    const current = document.documentElement.dataset.theme;
    // Determine effective theme (accounting for OS preference when no override)
    const osDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const effectiveDark = current ? current === 'dark' : osDark;
    const next = effectiveDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    Storage.setTheme(next);
  }

  // ── Clock ───────────────────────────────────────────────────────────────────

  function startClock() {
    function tick() {
      const now = new Date();
      clockEl.textContent = now.toLocaleTimeString('en-SG', {
        hour: '2-digit', minute: '2-digit', hour12: true,
      });
    }
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  // ── Wake Lock ───────────────────────────────────────────────────────────────

  async function initWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      // Silently fail — user may have denied or browser doesn't support it fully
    }

    // Re-acquire when page becomes visible again (wake lock is released on hide)
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState === 'visible' && wakeLock?.released !== false) {
        try {
          wakeLock = await navigator.wakeLock.request('screen');
        } catch {
          // Ignore
        }
      }
    });
  }

  // ── Home view ───────────────────────────────────────────────────────────────

  function renderHome() {
    currentView = 'home';
    app.classList.remove('search-view-active');
    clearInterval(refreshTimer);

    const favs = Storage.getFavourites();

    if (favs.length === 0) {
      renderEmptyState();
      updateAddBtn(false);
      return;
    }

    app.innerHTML = '';
    updateAddBtn(favs.length >= Storage.MAX_FAVS);

    // Render a card for each favourite
    favs.forEach(fav => {
      const card = buildStopCard(fav);
      app.appendChild(card);
      loadArrivals(fav.id, card);
    });

    // Fill remaining slots with add-stop placeholders (tablet only looks good with 4)
    const remaining = Storage.MAX_FAVS - favs.length;
    if (remaining > 0 && isTabletLandscape()) {
      for (let i = 0; i < remaining; i++) {
        app.appendChild(buildAddPlaceholder());
      }
    }

    // Refresh interval note
    const interval = isTabletLandscape() ? 20000 : 30000;
    const note = document.createElement('p');
    note.className = 'refresh-note';
    note.textContent = `Refreshes every ${interval / 1000}s · ~ = estimated`;
    app.appendChild(note);

    // Auto-refresh
    refreshTimer = setInterval(() => refreshAllCards(), interval);
  }

  function renderEmptyState() {
    app.innerHTML = `
      <div class="empty-state">
        <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <rect x="1" y="3" width="15" height="13" rx="2"/>
          <path d="M16 8h4l3 3v5h-7V8z"/>
          <circle cx="5.5" cy="18.5" r="2.5"/>
          <circle cx="18.5" cy="18.5" r="2.5"/>
        </svg>
        <h2>No stops added yet</h2>
        <p>Add up to 4 favourite bus stops to see their live arrival times here.</p>
        <button class="btn btn-primary" id="empty-add-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add a stop
        </button>
      </div>`;
    document.getElementById('empty-add-btn').addEventListener('click', renderSearch);
  }

  function buildStopCard(fav) {
    const card = document.createElement('div');
    card.className = 'stop-card';
    card.dataset.stopId = fav.id;

    card.innerHTML = `
      <div class="card-header">
        <span class="card-name">${escHtml(fav.customName)}</span>
        <span class="card-stop-id">${escHtml(fav.id)}</span>
        <button class="card-edit-btn" aria-label="Edit ${escHtml(fav.customName)}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
      </div>
      <div class="arrivals-body">
        <div class="arrivals-loading">Loading…</div>
      </div>
      <div class="card-footer">
        <svg class="refresh-indicator" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.37"/>
        </svg>
        <span class="last-updated"></span>
      </div>`;

    card.querySelector('.card-edit-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      showEditModal(fav.id);
    });

    card.addEventListener('click', () => {
      loadArrivals(fav.id, card);
    });

    return card;
  }

  function buildAddPlaceholder() {
    const el = document.createElement('div');
    el.className = 'add-stop-card';
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', 'Add a bus stop');
    el.innerHTML = `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
      <span class="add-stop-card-label">Add stop</span>`;
    el.addEventListener('click', renderSearch);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') renderSearch(); });
    return el;
  }

  // ── Arrival fetching & rendering ─────────────────────────────────────────────

  async function loadArrivals(stopId, card) {
    const body    = card.querySelector('.arrivals-body');
    const spinner = card.querySelector('.refresh-indicator');
    const updated = card.querySelector('.last-updated');

    spinner.classList.add('spinning');

    try {
      const services = await Api.fetchArrivals(stopId);
      body.classList.remove('refreshed');
      // Force reflow so animation re-triggers
      void body.offsetWidth;
      body.classList.add('refreshed');

      if (services.length === 0) {
        body.innerHTML = '<div class="arrivals-loading">No services found.</div>';
      } else {
        body.innerHTML = services.map(svc => `
          <div class="service-row">
            <span class="service-col"><span class="service-no">${escHtml(svc.no)}</span></span>
            ${renderArrival(svc.next,  1)}
            ${renderArrival(svc.next2, 2)}
            ${renderArrival(svc.next3, 3)}
          </div>`).join('');
      }

      updated.textContent = 'just now';
    } catch {
      body.innerHTML = `
        <div class="arrivals-error">
          Unable to load
          <button class="retry-btn" aria-label="Retry loading arrivals for stop ${escHtml(stopId)}">Retry</button>
        </div>`;
      body.querySelector('.retry-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        loadArrivals(stopId, card);
      });
    } finally {
      spinner.classList.remove('spinning');
    }
  }

  function renderArrival(arrival, slot) {
    const slotCls = slot ? `slot-${slot}` : '';
    if (!arrival) return `<span class="arrival-time is-empty ${slotCls}">——</span>`;

    const dot = arrival.load
      ? `<span class="load-dot ${escHtml(arrival.load)}" title="${loadLabel(arrival.load)}"></span>`
      : `<span class="load-dot hidden"></span>`;

    // Estimated (unmonitored): show ~ beneath the number, not as a prefix
    const labelHtml = arrival.estimated && arrival.cls !== 'is-arriving'
      ? `<span class="arrival-val"><span>${escHtml(arrival.label)}</span><span class="est-mark">~</span></span>`
      : escHtml(arrival.label);

    const typeIcon = busTypeIcon(arrival.type);
    const wabIcon  = arrival.wab
      ? `<svg class="wab-icon" viewBox="0 0 8 10" width="10" height="13"
          fill="currentColor" aria-label="Wheelchair accessible" role="img">
          <circle cx="6" cy="1" r="1"/>
          <path d="M6 2.2 L6 5.5 L3.5 5.5" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" fill="none"/>
          <line x1="3.5" y1="5.5" x2="3.5" y2="7.2" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
          <circle cx="3.5" cy="8.8" r="1.2" stroke="currentColor" stroke-width="1" fill="none"/>
        </svg>`
      : '';

    return `<span class="arrival-time ${escHtml(arrival.cls)} ${slotCls}">${dot}${labelHtml}${typeIcon}${wabIcon}</span>`;
  }

  // Returns an inline SVG for double-decker buses; empty string for others.
  function busTypeIcon(type) {
    if (type === 'DD') {
      return `<svg class="bus-type-icon" viewBox="0 0 24 15" width="16" height="10"
        fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"
        aria-label="Double decker" role="img">
        <rect x="1" y="1" width="22" height="13" rx="2"/>
        <line x1="1" y1="7.5" x2="23" y2="7.5"/>
        <rect x="3.5" y="2.5" width="3.5" height="3.5" rx="0.5" fill="currentColor" stroke="none"/>
        <rect x="9"   y="2.5" width="3.5" height="3.5" rx="0.5" fill="currentColor" stroke="none"/>
        <rect x="14.5" y="2.5" width="3.5" height="3.5" rx="0.5" fill="currentColor" stroke="none"/>
        <rect x="3.5" y="9" width="3.5" height="2.5" rx="0.5" fill="currentColor" stroke="none"/>
        <rect x="9"   y="9" width="3.5" height="2.5" rx="0.5" fill="currentColor" stroke="none"/>
      </svg>`;
    }
    return '';
  }

  function loadLabel(load) {
    return { SEA: 'Seats available', SDA: 'Standing available', LSD: 'Crowded' }[load] || load;
  }

  function refreshAllCards() {
    document.querySelectorAll('.stop-card').forEach(card => {
      loadArrivals(card.dataset.stopId, card);
    });
  }

  // ── Search view ─────────────────────────────────────────────────────────────

  function renderSearch() {
    currentView = 'search';
    app.classList.add('search-view-active');
    clearInterval(refreshTimer);

    app.innerHTML = `
      <div class="search-view">
        <div class="search-view-header">
          <button class="back-btn" id="back-btn" aria-label="Back to home">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
          <h2 class="search-view-title">Add a Stop</h2>
        </div>
        <div class="search-input-wrap">
          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input id="search-input" class="search-input" type="search"
            placeholder="Search by stop name or road…"
            autocomplete="off" spellcheck="false" aria-label="Search bus stops">
        </div>
        <button id="location-btn" class="location-btn" aria-label="Find stops near me">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>
          </svg>
          Use my location
        </button>
        <div id="results-list" class="results-list">
          <p class="results-hint">Hint: Start typing to instantly search for stops.</p>
        </div>
      </div>`;

    document.getElementById('back-btn').addEventListener('click', renderHome);
    document.getElementById('location-btn').addEventListener('click', handleLocationSearch);

    const searchInput = document.getElementById('search-input');
    searchInput.focus();

    let debounceTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => handleTextSearch(searchInput.value), 300);
    });
  }

  async function handleTextSearch(query) {
    if (query.trim().length < 2) {
      document.getElementById('results-list').innerHTML =
        '<p class="results-hint">Start typing to search stops.</p>';
      return;
    }
    const stops = await getStopsData();
    if (!stops) return;
    const results = Search.searchStops(query, stops);
    renderResults(results, false);
  }

  async function handleLocationSearch() {
    const btn = document.getElementById('location-btn');
    btn.classList.add('loading');
    btn.textContent = 'Finding your location…';

    try {
      const { lat, lng } = await Search.requestGeolocation();
      const stops = await getStopsData();
      if (!stops) return;
      const results = Search.nearbyStops(lat, lng, stops);
      if (results.length === 0) {
        document.getElementById('results-list').innerHTML =
          '<p class="results-hint">No stops found within 500m.</p>';
      } else {
        renderResults(results, true);
      }
    } catch (err) {
      document.getElementById('results-list').innerHTML =
        `<p class="results-hint">${escHtml(err.message)}</p>`;
    } finally {
      btn.classList.remove('loading');
      btn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>
        </svg>
        Use my location`;
    }
  }

  function renderResults(results, showDist) {
    const list = document.getElementById('results-list');
    if (results.length === 0) {
      list.innerHTML = '<p class="results-hint">No stops found.</p>';
      return;
    }
    list.innerHTML = results.map(stop => {
      const added = Storage.isFavourite(stop.id);
      return `
        <div class="result-item ${added ? 'is-added' : ''}" role="button" tabindex="0"
             data-stop-id="${escHtml(stop.id)}"
             data-stop-desc="${escHtml(stop.desc)}"
             data-stop-road="${escHtml(stop.road)}"
             aria-label="${escHtml(stop.desc)}, ${escHtml(stop.road)}, stop ${escHtml(stop.id)}${added ? ', already added' : ''}">
          <div class="result-text">
            <div class="result-name">${escHtml(stop.desc)}</div>
            <div class="result-road">${escHtml(stop.road)}</div>
          </div>
          <div class="result-meta">
            <div class="result-id">${escHtml(stop.id)}</div>
            ${showDist && stop.dist != null
              ? `<div class="result-dist">${Search.formatDist(stop.dist)}</div>`
              : ''}
            ${added ? '<div class="result-dist">Added</div>' : ''}
          </div>
        </div>`;
    }).join('');

    list.querySelectorAll('.result-item:not(.is-added)').forEach(item => {
      item.addEventListener('click', () => showNamePrompt(
        item.dataset.stopId,
        item.dataset.stopDesc,
        item.dataset.stopRoad,
      ));
      item.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          showNamePrompt(item.dataset.stopId, item.dataset.stopDesc, item.dataset.stopRoad);
        }
      });
    });
  }

  async function getStopsData() {
    if (stopsData) return stopsData;
    const list = document.getElementById('results-list');
    if (list) list.innerHTML = '<p class="results-hint">Loading stop data…</p>';
    try {
      stopsData = await Api.fetchStops();
      return stopsData;
    } catch {
      if (list) list.innerHTML = '<p class="results-hint">Failed to load stop data. Check your connection.</p>';
      return null;
    }
  }

  // ── Name prompt (add stop) ──────────────────────────────────────────────────

  function showNamePrompt(stopId, stopDesc, stopRoad) {
    const overlay   = document.getElementById('name-prompt');
    const descEl    = document.getElementById('prompt-stop-desc');
    const nameInput = document.getElementById('prompt-name-input');
    const saveBtn   = document.getElementById('prompt-save');
    const cancelBtn = document.getElementById('prompt-cancel');

    descEl.textContent  = `${stopDesc} · ${stopRoad} (${stopId})`;
    nameInput.value     = stopDesc || '';
    overlay.hidden      = false;
    nameInput.select();
    nameInput.focus();

    function save() {
      const name = nameInput.value.trim() || stopDesc;
      const added = Storage.addFavourite(stopId, name);
      overlay.hidden = true;
      cleanup();
      if (added) {
        renderHome();
      } else {
        // Max reached or already added — go home anyway
        renderHome();
      }
    }

    function cancel() {
      overlay.hidden = true;
      cleanup();
    }

    function onKey(e) { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }

    saveBtn.addEventListener('click', save);
    cancelBtn.addEventListener('click', cancel);
    nameInput.addEventListener('keydown', onKey);

    function cleanup() {
      saveBtn.removeEventListener('click', save);
      cancelBtn.removeEventListener('click', cancel);
      nameInput.removeEventListener('keydown', onKey);
    }
  }

  // ── Edit modal ──────────────────────────────────────────────────────────────

  function showEditModal(stopId) {
    const favs     = Storage.getFavourites();
    const fav      = favs.find(f => f.id === stopId);
    if (!fav) return;

    const overlay   = document.getElementById('modal');
    const nameInput = document.getElementById('modal-name-input');
    const saveBtn   = document.getElementById('modal-save');
    const cancelBtn = document.getElementById('modal-cancel');
    const removeBtn = document.getElementById('modal-remove');

    nameInput.value = fav.customName;
    overlay.hidden  = false;
    nameInput.select();
    nameInput.focus();

    function save() {
      Storage.renameFavourite(stopId, nameInput.value);
      overlay.hidden = true;
      cleanup();
      renderHome();
    }

    function cancel() {
      overlay.hidden = true;
      cleanup();
    }

    function remove() {
      Storage.removeFavourite(stopId);
      overlay.hidden = true;
      cleanup();
      renderHome();
    }

    function onKey(e) { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }

    saveBtn.addEventListener('click', save);
    cancelBtn.addEventListener('click', cancel);
    removeBtn.addEventListener('click', remove);
    nameInput.addEventListener('keydown', onKey);
    overlay.addEventListener('click', onOverlayClick);

    function onOverlayClick(e) {
      if (e.target === overlay) cancel();
    }

    function cleanup() {
      saveBtn.removeEventListener('click', save);
      cancelBtn.removeEventListener('click', cancel);
      removeBtn.removeEventListener('click', remove);
      nameInput.removeEventListener('keydown', onKey);
      overlay.removeEventListener('click', onOverlayClick);
    }
  }

  // ── Add button ──────────────────────────────────────────────────────────────

  function updateAddBtn(maxReached) {
    addBtn.disabled = maxReached;
    addBtn.title    = maxReached ? 'Maximum 4 stops reached' : 'Add stop';
    addBtn.style.opacity = maxReached ? '0.45' : '';
  }

  addBtn.addEventListener('click', () => {
    if (!addBtn.disabled) renderSearch();
  });

  // ── Orientation change — re-render home to switch grid/column ───────────────

  window.addEventListener('orientationchange', () => {
    if (currentView === 'home') {
      clearInterval(refreshTimer);
      renderHome();
    }
  });

  // ── Utility ──────────────────────────────────────────────────────────────────

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Boot ─────────────────────────────────────────────────────────────────────

  initTheme();
  startClock();
  initWakeLock();
  renderHome();
})();
