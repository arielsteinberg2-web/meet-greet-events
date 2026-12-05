(function () {
  'use strict';

  var W3F_KEY = '709e5197-368c-4e11-8de9-efd273a85b18';
  var SAVED_KEY = 'mng_saved_v2';
  var THEME_KEY = 'mng_theme';
  var VIEW_KEY = 'mng_view';

  function getSavedSet() {
    try {
      return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'));
    } catch (e) {
      return new Set();
    }
  }
  function persistSaved(set) {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(set)));
    } catch (e) {}
  }

  // ── TOAST ──────────────────────────────────────────────────────────────────
  var toastTimer = null;
  function showToast(title, body) {
    var el = document.getElementById('toast');
    if (!el) return;
    document.getElementById('toastTitle').textContent = title;
    document.getElementById('toastBody').textContent = body || '';
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 3600);
  }

  // ── THEME TOGGLE ───────────────────────────────────────────────────────────
  var themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var isLight = document.documentElement.getAttribute('data-theme') === 'light';
      if (isLight) {
        document.documentElement.removeAttribute('data-theme');
        try { localStorage.setItem(THEME_KEY, 'dark'); } catch (e) {}
      } else {
        document.documentElement.setAttribute('data-theme', 'light');
        try { localStorage.setItem(THEME_KEY, 'light'); } catch (e) {}
      }
    });
  }

  // ── LIVE COUNTDOWNS ────────────────────────────────────────────────────────
  function updateCountdowns() {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    document.querySelectorAll('[data-countdown]').forEach(function (el) {
      var dateStr = el.getAttribute('data-countdown');
      if (!dateStr) return;
      var d = new Date(dateStr + 'T00:00:00');
      if (isNaN(d.getTime())) return;
      var diff = Math.round((d - today) / 86400000);
      el.classList.remove('today', 'soon');
      if (diff < 0) {
        el.textContent = 'Past event';
      } else if (diff === 0) {
        el.textContent = 'Today!';
        el.classList.add('today');
      } else if (diff === 1) {
        el.textContent = 'Tomorrow';
        el.classList.add('today');
      } else if (diff <= 7) {
        el.textContent = 'In ' + diff + ' days';
        el.classList.add('soon');
      } else {
        el.textContent = 'In ' + diff + ' days';
      }
    });
  }
  updateCountdowns();

  // ── BOOKMARKS ──────────────────────────────────────────────────────────────
  var savedIds = getSavedSet();
  function syncSaveButtons() {
    document.querySelectorAll('[data-save-id]').forEach(function (btn) {
      var id = btn.getAttribute('data-save-id');
      var isSaved = savedIds.has(id);
      btn.classList.toggle('saved', isSaved);
      btn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
    });
    var savedCountEl = document.getElementById('savedCount');
    if (savedCountEl) savedCountEl.textContent = String(savedIds.size);
  }
  syncSaveButtons();

  // ── CALENDAR POPOVER ───────────────────────────────────────────────────────
  function closeCalendarMenus() {
    document.querySelectorAll('.cal-popover').forEach(function (m) { m.remove(); });
  }

  function downloadICS(meta) {
    var dt = meta.date.replace(/-/g, '');
    var hasTime = Boolean(meta.time);
    var hh = hasTime ? meta.time.split(':')[0] : '12';
    var mm = hasTime ? meta.time.split(':')[1] : '00';
    var endHH = String((parseInt(hh, 10) + 2) % 24).padStart(2, '0');
    var vDate = hasTime ? '' : ';VALUE=DATE';
    var startDT = hasTime ? dt + 'T' + hh + mm + '00' : dt;
    var endDT = hasTime ? dt + 'T' + endHH + mm + '00' : dt;
    var loc = [meta.venue, meta.city].filter(Boolean).join(', ');
    var desc = [meta.notes, meta.url].filter(Boolean).join(' — ').replace(/[\r\n]+/g, '\\n');
    var ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//meetandgreet.events//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'DTSTART' + vDate + ':' + startDT,
      'DTEND' + vDate + ':' + endDT,
      'SUMMARY:' + meta.player.replace(/[,;\\]/g, function (s) { return '\\' + s; }),
      'DESCRIPTION:' + desc,
      'LOCATION:' + loc,
      'URL:' + meta.url,
      'UID:' + dt + '-' + meta.player.replace(/[^a-z0-9]/gi, '') + '@meetandgreet.events',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = meta.player.slice(0, 40).replace(/[^a-z0-9]/gi, '_') + '.ics';
    a.click();
  }

  function openCalendarMenu(btn) {
    closeCalendarMenus();
    var meta = {
      player: btn.getAttribute('data-cal-player') || 'Meet & Greet Event',
      date: btn.getAttribute('data-cal-date') || '',
      time: btn.getAttribute('data-cal-time') || '',
      venue: btn.getAttribute('data-cal-venue') || '',
      city: btn.getAttribute('data-cal-city') || '',
      notes: btn.getAttribute('data-cal-notes') || '',
      url: btn.getAttribute('data-cal-url') || location.href,
    };
    if (!meta.date) return;

    var dt = meta.date.replace(/-/g, '');
    var hasTime = Boolean(meta.time);
    var hh = hasTime ? meta.time.split(':')[0] : '10';
    var mm = hasTime ? meta.time.split(':')[1] : '00';
    var endHH = String((parseInt(hh, 10) + 2) % 24).padStart(2, '0');
    var title = encodeURIComponent(meta.player);
    var loc = encodeURIComponent([meta.venue, meta.city].filter(Boolean).join(', '));
    var desc = encodeURIComponent([meta.notes, meta.url].filter(Boolean).join(' — '));
    var gStart = hasTime ? dt + 'T' + hh + mm + '00' : dt;
    var gEnd = hasTime ? dt + 'T' + endHH + mm + '00' : dt;
    var oStart = hasTime ? meta.date + 'T' + hh + ':' + mm + ':00' : meta.date;
    var oEnd = hasTime ? meta.date + 'T' + endHH + ':' + mm + ':00' : meta.date;

    var gcal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + title + '&dates=' + gStart + '/' + gEnd + '&details=' + desc + '&location=' + loc;
    var outlook = 'https://outlook.live.com/calendar/0/deeplink/compose?subject=' + title + '&startdt=' + encodeURIComponent(oStart) + '&enddt=' + encodeURIComponent(oEnd) + '&body=' + desc + '&location=' + loc;

    var menu = document.createElement('div');
    menu.className = 'cal-popover';
    menu.innerHTML =
      '<a href="' + gcal + '" target="_blank" rel="noopener noreferrer" class="cal-option">Google Calendar</a>' +
      '<a href="' + outlook + '" target="_blank" rel="noopener noreferrer" class="cal-option">Outlook Calendar</a>' +
      '<button type="button" class="cal-option" data-ics-dl>Apple / Download (.ics)</button>';

    menu.querySelector('[data-ics-dl]').addEventListener('click', function () {
      downloadICS(meta);
      closeCalendarMenus();
      showToast('Calendar file downloaded', meta.player);
    });

    document.body.appendChild(menu);
    var rect = btn.getBoundingClientRect();
    var top = Math.min(rect.bottom + 6, window.innerHeight - 150);
    var left = Math.min(rect.left, window.innerWidth - 224);
    menu.style.top = Math.max(8, top) + 'px';
    menu.style.left = Math.max(8, left) + 'px';
  }

  // ── MODALS ─────────────────────────────────────────────────────────────────
  function openModal(id, prefillTopic) {
    var el = document.getElementById(id);
    if (!el) return;
    if (id === 'notifyModal' && prefillTopic) {
      var topicIn = document.getElementById('not-topic');
      if (topicIn) topicIn.value = prefillTopic;
    }
    el.classList.add('open');
  }
  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.open').forEach(function (m) {
      m.classList.remove('open');
    });
  }

  // ── GLOBAL CLICK DELEGATION ────────────────────────────────────────────────
  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    // Close calendar popover if clicked outside
    if (!target.closest('.cal-popover') && !target.closest('[data-cal-player]')) {
      closeCalendarMenus();
    }

    var calBtn = target.closest('[data-cal-player]');
    if (calBtn) {
      e.preventDefault();
      openCalendarMenu(calBtn);
      return;
    }

    var shareBtn = target.closest('[data-share-url]');
    if (shareBtn) {
      e.preventDefault();
      var title = shareBtn.getAttribute('data-share-title') || 'Meet & Greet Event';
      var url = shareBtn.getAttribute('data-share-url') || location.href;
      var date = shareBtn.getAttribute('data-share-date') || '';
      var loc = shareBtn.getAttribute('data-share-loc') || '';
      var shareText = title + (date ? '\n' + date : '') + (loc ? '\n' + loc : '') + '\n' + url;
      if (navigator.share) {
        navigator.share({ title: title, text: shareText, url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () {
          showToast('Link copied!', url);
        });
      }
      return;
    }

    var saveBtn = target.closest('[data-save-id]');
    if (saveBtn) {
      e.preventDefault();
      var id = saveBtn.getAttribute('data-save-id');
      if (savedIds.has(id)) {
        savedIds.delete(id);
        showToast('Removed from saved', '');
      } else {
        savedIds.add(id);
        showToast('Saved event', 'Filter by Saved anytime.');
      }
      persistSaved(savedIds);
      syncSaveButtons();
      if (typeof window.__applyDirectoryFilters === 'function') window.__applyDirectoryFilters();
      return;
    }

    var openBtn = target.closest('[data-open-modal]');
    if (openBtn) {
      e.preventDefault();
      openModal(openBtn.getAttribute('data-open-modal'), openBtn.getAttribute('data-notify-topic'));
      return;
    }

    if (target.closest('[data-close-modal]') || target.classList.contains('modal-backdrop')) {
      closeAllModals();
      return;
    }

    var reportBtn = target.closest('[data-report-event]');
    if (reportBtn) {
      e.preventDefault();
      var evName = reportBtn.getAttribute('data-report-event');
      var reason = prompt('Report an issue with "' + evName + '":\n(e.g., cancelled, wrong date, broken link)');
      if (reason === null) return;
      sendW3F('[meetandgreet.events] Reported: ' + evName, 'Event: ' + evName + '\nURL: ' + location.href + '\nReason: ' + (reason || 'None provided'));
      showToast('Report received', 'Thanks — we will verify this listing.');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAllModals();
      closeCalendarMenus();
    }
  });

  // ── WEB3FORMS SUBMISSION ───────────────────────────────────────────────────
  async function sendW3F(subject, message) {
    try {
      var res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ access_key: W3F_KEY, subject: subject, message: message }),
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  var submitForm = document.getElementById('submitForm');
  if (submitForm) {
    submitForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var status = document.getElementById('subStatus');
      var btn = submitForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      status.textContent = 'Submitting…';
      var player = document.getElementById('sub-player').value.trim();
      var sport = document.getElementById('sub-sport').value;
      var date = document.getElementById('sub-date').value;
      var venue = document.getElementById('sub-venue').value.trim();
      var city = document.getElementById('sub-city').value.trim();
      var price = document.getElementById('sub-price').value.trim();
      var link = document.getElementById('sub-link').value.trim();
      var from = document.getElementById('sub-from').value.trim() || 'Anonymous';
      await sendW3F(
        '[meetandgreet.events] Event Submission: ' + player,
        'From: ' + from + '\nPlayer: ' + player + '\nCategory: ' + sport + '\nDate: ' + date + '\nVenue: ' + venue + '\nCity: ' + city + '\nPrice: ' + (price || '—') + '\nLink: ' + link
      );
      status.textContent = 'Submitted! We will review and add it shortly.';
      submitForm.reset();
      btn.disabled = false;
      setTimeout(function () {
        status.textContent = '';
        closeAllModals();
      }, 1800);
    });
  }

  var notifyForm = document.getElementById('notifyForm');
  if (notifyForm) {
    notifyForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var status = document.getElementById('notStatus');
      var btn = notifyForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      status.textContent = 'Subscribing…';
      var topic = document.getElementById('not-topic').value.trim();
      var email = document.getElementById('not-email').value.trim();
      await sendW3F(
        '[meetandgreet.events] Alert Request: ' + topic,
        'Topic: ' + topic + '\nEmail: ' + email + '\nPage: ' + location.href
      );
      status.textContent = 'You’re on the alert list!';
      notifyForm.reset();
      btn.disabled = false;
      setTimeout(function () {
        status.textContent = '';
        closeAllModals();
      }, 1800);
    });
  }

  var feedbackForm = document.getElementById('feedbackForm');
  if (feedbackForm) {
    feedbackForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var status = document.getElementById('fbStatus');
      var btn = feedbackForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      status.textContent = 'Sending…';
      var msg = document.getElementById('fb-msg').value.trim();
      var from = document.getElementById('fb-from').value.trim() || 'Anonymous';
      await sendW3F('[meetandgreet.events] Feedback from ' + from, 'From: ' + from + '\nPage: ' + location.href + '\n\n' + msg);
      status.textContent = 'Thanks for your feedback!';
      feedbackForm.reset();
      btn.disabled = false;
      setTimeout(function () {
        status.textContent = '';
        closeAllModals();
      }, 1800);
    });
  }

  // ── INTERACTIVE DIRECTORY FILTERING (Homepage & Listing Pages) ─────────────
  var dirRoot = document.getElementById('directoryRoot');
  if (dirRoot) {
    var searchIn = document.getElementById('dirSearch');
    var cityIn = document.getElementById('dirCity');
    var sortIn = document.getElementById('dirSort');
    var chips = Array.from(document.querySelectorAll('[data-filter-chip]'));
    var resetBtn = document.getElementById('dirReset');
    var countEl = document.getElementById('dirVisibleCount');
    var emptyEl = document.getElementById('dirEmpty');
    var groupsContainer = document.getElementById('timelineGroups');
    var viewBtns = Array.from(document.querySelectorAll('[data-view-mode]'));

    var activeSport = 'all';
    var activeSpecial = null; // 'new' | 'saved' | null

    // Restore URL params on load (shareable filtered URLs + Google SearchAction support!)
    var params = new URLSearchParams(location.search);
    if (searchIn && params.get('q')) searchIn.value = params.get('q');
    if (cityIn && params.get('city')) cityIn.value = params.get('city');
    if (sortIn && params.get('sort')) sortIn.value = params.get('sort');
    if (params.get('sport')) {
      activeSport = params.get('sport');
    }

    function applyView(mode) {
      document.querySelectorAll('.events-grid').forEach(function (g) {
        g.classList.toggle('list-view', mode === 'list');
      });
      viewBtns.forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-view-mode') === mode);
      });
      try { localStorage.setItem(VIEW_KEY, mode); } catch (e) {}
    }

    var initialView = 'grid';
    try { initialView = localStorage.getItem(VIEW_KEY) || 'grid'; } catch (e) {}
    applyView(initialView);

    viewBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyView(btn.getAttribute('data-view-mode'));
      });
    });

    function syncChipsUI() {
      chips.forEach(function (c) {
        var val = c.getAttribute('data-filter-chip');
        var isActive =
          (activeSpecial && val === activeSpecial) ||
          (!activeSpecial && val === activeSport);
        c.classList.toggle('active', Boolean(isActive));
      });
    }

    function syncURL() {
      if (location.pathname !== '/') return;
      var p = new URLSearchParams();
      if (searchIn && searchIn.value.trim()) p.set('q', searchIn.value.trim());
      if (cityIn && cityIn.value) p.set('city', cityIn.value);
      if (activeSport && activeSport !== 'all' && !activeSpecial) p.set('sport', activeSport);
      if (sortIn && sortIn.value !== 'date-asc') p.set('sort', sortIn.value);
      var qs = p.toString();
      var nextUrl = qs ? '/?' + qs : '/';
      try { history.replaceState(null, '', nextUrl); } catch (e) {}
    }

    function applyFilters() {
      var q = searchIn ? searchIn.value.trim().toLowerCase() : '';
      var cityVal = cityIn ? cityIn.value : '';
      var sortVal = sortIn ? sortIn.value : 'date-asc';

      var groups = Array.from(groupsContainer.querySelectorAll('.timeline-group'));
      var totalVisible = 0;

      // Sort groups if date-desc
      if (sortVal === 'date-desc') {
        groups.sort(function (a, b) {
          return (b.getAttribute('data-group-order') || '').localeCompare(a.getAttribute('data-group-order') || '');
        });
      } else {
        groups.sort(function (a, b) {
          return (a.getAttribute('data-group-order') || '').localeCompare(b.getAttribute('data-group-order') || '');
        });
      }
      groups.forEach(function (g) { groupsContainer.appendChild(g); });

      groups.forEach(function (group) {
        var grid = group.querySelector('.events-grid');
        var cards = Array.from(grid.querySelectorAll('.event-card'));

        cards.sort(function (a, b) {
          if (sortVal === 'date-desc') {
            return (b.getAttribute('data-date') || '').localeCompare(a.getAttribute('data-date') || '');
          }
          if (sortVal === 'player') {
            return (a.getAttribute('data-player') || '').localeCompare(b.getAttribute('data-player') || '');
          }
          return (a.getAttribute('data-date') || '').localeCompare(b.getAttribute('data-date') || '');
        });
        cards.forEach(function (c) { grid.appendChild(c); });

        var groupVisible = 0;
        cards.forEach(function (card) {
          var sport = card.getAttribute('data-sport') || '';
          var city = card.getAttribute('data-city') || '';
          var id = card.getAttribute('data-id') || '';
          var isNew = card.getAttribute('data-new') === '1';
          var blob = card.getAttribute('data-search') || '';

          var ok = true;
          if (activeSpecial === 'new' && !isNew) ok = false;
          else if (activeSpecial === 'saved' && !savedIds.has(id)) ok = false;
          else if (!activeSpecial && activeSport !== 'all' && sport !== activeSport) ok = false;

          if (ok && cityVal && city !== cityVal) ok = false;
          if (ok && q && blob.indexOf(q) === -1) ok = false;

          card.style.display = ok ? '' : 'none';
          if (ok) groupVisible++;
        });

        group.style.display = groupVisible > 0 ? '' : 'none';
        var cp = group.querySelector('.count-pill');
        if (cp) cp.textContent = String(groupVisible);
        totalVisible += groupVisible;
      });

      if (countEl) countEl.textContent = String(totalVisible);
      var unitEl = document.getElementById('dirVisibleUnit');
      if (unitEl) unitEl.textContent = totalVisible === 1 ? 'upcoming event' : 'upcoming events';
      if (emptyEl) emptyEl.style.display = totalVisible === 0 ? '' : 'none';
      if (resetBtn) {
        var isFiltered = Boolean(q || cityVal || activeSport !== 'all' || activeSpecial);
        resetBtn.style.display = isFiltered ? '' : 'none';
      }
      syncChipsUI();
      syncURL();
    }

    window.__applyDirectoryFilters = applyFilters;

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var val = chip.getAttribute('data-filter-chip');
        if (val === 'new' || val === 'saved') {
          activeSpecial = activeSpecial === val ? null : val;
          if (activeSpecial) activeSport = 'all';
        } else {
          activeSpecial = null;
          activeSport = activeSport === val ? 'all' : val;
        }
        applyFilters();
      });
    });

    if (searchIn) searchIn.addEventListener('input', applyFilters);
    if (cityIn) cityIn.addEventListener('change', applyFilters);
    if (sortIn) sortIn.addEventListener('change', applyFilters);
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (searchIn) searchIn.value = '';
        if (cityIn) cityIn.value = '';
        if (sortIn) sortIn.value = 'date-asc';
        activeSport = 'all';
        activeSpecial = null;
        applyFilters();
      });
    }

    applyFilters();
  }
})();
