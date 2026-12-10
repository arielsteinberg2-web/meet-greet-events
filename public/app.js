(function () {
  'use strict';

  var W3F_KEY = '709e5197-368c-4e11-8de9-efd273a85b18';
  var SAVED_KEY = 'mng_saved_v2';
  var THEME_KEY = 'mng_theme';
  var VIEW_KEY = 'mng_view';

  // ── SMART FUZZY SEARCH + AUTOCOMPLETE (Typo-tolerant across entire site) ──
  function normSearch(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ø/gi, 'o')
      .toLowerCase();
  }
  function editDist(a, b, maxD) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > maxD) return maxD + 1;
    if (a === b) return 0;
    var prev = new Array(lb + 1);
    var cur = new Array(lb + 1);
    for (var j = 0; j <= lb; j++) prev[j] = j;
    for (var i = 1; i <= la; i++) {
      cur[0] = i;
      var rowMin = i;
      for (var k = 1; k <= lb; k++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(k - 1) ? 0 : 1;
        var v = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + cost);
        if (i > 1 && k > 1 && a.charCodeAt(i - 1) === b.charCodeAt(k - 2) && a.charCodeAt(i - 2) === b.charCodeAt(k - 1)) {
          v = Math.min(v, prev[k - 1]);
        }
        cur[k] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > maxD) return maxD + 1;
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[lb];
  }
  function fuzzyTokenMatch(hayNorm, hayWords, tok) {
    if (hayNorm.indexOf(tok) !== -1) return 1;
    if (tok.length < 3) return 0;
    var maxD = tok.length >= 7 ? 2 : 1;
    for (var i = 0; i < hayWords.length; i++) {
      var w = hayWords[i];
      if (w.length < 3) continue;
      if (editDist(tok, w, maxD) <= maxD) return 2;
      if (w.length > tok.length && editDist(tok, w.slice(0, tok.length), 1) <= 1) return 2;
    }
    return 0;
  }
  function fuzzyMatches(haystack, query) {
    var q = normSearch(query).trim();
    if (!q) return true;
    var hayNorm = normSearch(haystack);
    if (hayNorm.indexOf(q) !== -1) return true;
    var tokens = q.split(/\s+/).filter(Boolean);
    var hayWords = hayNorm.split(/[^a-z0-9]+/).filter(Boolean);
    for (var i = 0; i < tokens.length; i++) {
      if (!fuzzyTokenMatch(hayNorm, hayWords, tokens[i])) return false;
    }
    return true;
  }
  function attachAutocomplete(inputEl, items, onPick) {
    if (!inputEl || !items || !items.length) return;
    var parent = inputEl.parentNode;
    if (parent && getComputedStyle(parent).position === 'static') parent.classList.add('ac-wrap');
    inputEl.setAttribute('autocomplete', 'off');

    var box = document.createElement('div');
    box.className = 'ac-dropdown';
    box.style.display = 'none';
    parent.appendChild(box);

    var prepped = items.map(function (it) {
      var n = normSearch(it.label);
      return { label: it.label, sub: it.sub || '', norm: n, words: n.split(/[^a-z0-9]+/).filter(Boolean) };
    });
    var activeIdx = -1;
    var currentMatches = [];

    function close() { box.style.display = 'none'; activeIdx = -1; }
    function pick(label) {
      inputEl.value = label;
      close();
      if (onPick) onPick(label);
      else inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function render() {
      var raw = inputEl.value.trim();
      var q = normSearch(raw);
      if (q.length < 2) { close(); return; }
      var tokens = q.split(/\s+/).filter(Boolean);
      var scored = [];
      for (var i = 0; i < prepped.length; i++) {
        var it = prepped[i];
        var score = 0;
        var isFuzzy = false;
        if (it.norm.indexOf(q) === 0) score = 100;
        else if (it.norm.indexOf(q) !== -1) score = 80;
        else {
          var allOk = true;
          for (var t = 0; t < tokens.length; t++) {
            var m = fuzzyTokenMatch(it.norm, it.words, tokens[t]);
            if (!m) { allOk = false; break; }
            if (m === 2) isFuzzy = true;
          }
          if (allOk) score = isFuzzy ? 50 : 70;
        }
        if (score > 0) scored.push({ label: it.label, sub: it.sub, score: score, isFuzzy: isFuzzy });
      }
      scored.sort(function (a, b) { return b.score - a.score || a.label.length - b.label.length; });
      currentMatches = scored.slice(0, 7);
      if (!currentMatches.length || (currentMatches.length === 1 && normSearch(currentMatches[0].label) === q)) {
        close();
        return;
      }
      box.innerHTML = '';
      currentMatches.forEach(function (m) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ac-item';
        var left = document.createElement('span');
        left.textContent = m.label;
        if (m.isFuzzy) {
          var tag = document.createElement('span');
          tag.className = 'ac-item-fuzzy';
          tag.textContent = 'auto-match';
          left.appendChild(tag);
        }
        btn.appendChild(left);
        if (m.sub) {
          var right = document.createElement('span');
          right.className = 'ac-item-sub';
          right.textContent = m.sub;
          btn.appendChild(right);
        }
        btn.addEventListener('mousedown', function (e) { e.preventDefault(); pick(m.label); });
        box.appendChild(btn);
      });
      activeIdx = -1;
      box.style.display = 'block';
    }

    inputEl.addEventListener('input', render);
    inputEl.addEventListener('focus', render);
    inputEl.addEventListener('blur', function () { setTimeout(close, 160); });
    inputEl.addEventListener('keydown', function (e) {
      if (box.style.display === 'none') return;
      var btns = box.querySelectorAll('.ac-item');
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % btns.length;
        btns.forEach(function (b, i) { b.classList.toggle('active', i === activeIdx); });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + btns.length) % btns.length;
        btns.forEach(function (b, i) { b.classList.toggle('active', i === activeIdx); });
      } else if (e.key === 'Enter' && activeIdx >= 0 && currentMatches[activeIdx]) {
        e.preventDefault();
        pick(currentMatches[activeIdx].label);
      } else if (e.key === 'Escape') {
        close();
      }
    });
  }
  function resolveBestMatch(raw, items) {
    var q = normSearch(raw);
    if (!q || q.length < 3 || !items || !items.length) return null;
    // Exact match already? Return canonical casing
    for (var i = 0; i < items.length; i++) {
      if (normSearch(items[i].label) === q) return items[i].label;
    }
    var tokens = q.split(/\s+/).filter(Boolean);
    var best = null;
    var bestDist = 99;
    for (var j = 0; j < items.length; j++) {
      var lbl = items[j].label;
      var n = normSearch(lbl);
      var words = n.split(/[^a-z0-9]+/).filter(Boolean);
      // Require similar word count for full-name typo auto-correction (avoids turning "NBA" into a random player)
      if (tokens.length !== words.length) continue;
      var totalDist = 0;
      var ok = true;
      for (var k = 0; k < tokens.length; k++) {
        var maxD = tokens[k].length >= 6 ? 2 : (tokens[k].length >= 4 ? 1 : 0);
        var d = editDist(tokens[k], words[k], maxD);
        if (d > maxD) { ok = false; break; }
        totalDist += d;
      }
      if (ok && totalDist > 0 && totalDist <= 3 && totalDist < bestDist) {
        bestDist = totalDist;
        best = lbl;
      }
    }
    return best;
  }

  var alertAcItems = null;
  var alertAcLoaded = false;
  var selectedAlertTopics = [];

  function findIndexItem(label) {
    if (!alertAcItems || !label) return null;
    var q = normSearch(label);
    for (var i = 0; i < alertAcItems.length; i++) {
      if (normSearch(alertAcItems[i].label) === q) return alertAcItems[i];
    }
    return null;
  }

  function renderSelectedAlertChips() {
    var tray = document.getElementById('notSelectedChips');
    if (!tray) return;
    tray.innerHTML = '';
    selectedAlertTopics.forEach(function (item, idx) {
      var chip = document.createElement('span');
      chip.className = 'not-chip' + (item.matched ? ' verified' : '');
      var txt = document.createElement('span');
      txt.textContent = (item.matched ? '✓ ' : '• ') + item.label + (item.sub ? ' · ' + item.sub : '');
      chip.appendChild(txt);
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'not-chip-x';
      rm.setAttribute('aria-label', 'Remove ' + item.label);
      rm.textContent = '×';
      rm.addEventListener('click', function () {
        selectedAlertTopics.splice(idx, 1);
        renderSelectedAlertChips();
      });
      chip.appendChild(rm);
      tray.appendChild(chip);
    });
  }

  function showMatchHint(msg, isVerified) {
    var hint = document.getElementById('notMatchHint');
    if (!hint) return;
    hint.textContent = msg || '';
    hint.className = 'not-match-hint' + (isVerified ? ' verified' : '');
  }

  function addAlertTopic(raw) {
    var clean = String(raw || '').trim();
    if (!clean) return false;
    var exact = findIndexItem(clean);
    var corrected = !exact && alertAcItems ? resolveBestMatch(clean, alertAcItems) : null;
    var matchedItem = exact || (corrected ? findIndexItem(corrected) : null);
    var finalLabel = matchedItem ? matchedItem.label : clean;
    var key = normSearch(finalLabel);
    if (selectedAlertTopics.some(function (t) { return normSearch(t.label) === key; })) {
      showMatchHint('✓ "' + finalLabel + '" is already added — add another or enter your email below.', Boolean(matchedItem));
      return true;
    }
    var subShort = matchedItem && matchedItem.sub
      ? (matchedItem.sub.match(/\d+\s+live/i) ? matchedItem.sub.match(/\d+\s+live/i)[0] : 'Verified')
      : '';
    selectedAlertTopics.push({ label: finalLabel, matched: Boolean(matchedItem), sub: subShort });
    renderSelectedAlertChips();
    if (matchedItem) {
      var correctedNote = (corrected && normSearch(corrected) !== normSearch(clean)) ? 'Auto-matched "' + finalLabel + '"' : 'Matched "' + finalLabel + '"';
      showMatchHint('✓ ' + correctedNote + ' (' + matchedItem.sub + ') — add more or enter your email!', true);
    } else {
      showMatchHint('✓ Tracking "' + finalLabel + '" — you can add more names or enter your email!', false);
    }
    return true;
  }

  function ensureAlertAutocomplete() {
    var topicIn = document.getElementById('not-topic');
    if (!topicIn || alertAcLoaded) return;
    alertAcLoaded = true;
    fetch('/search-index.json')
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (items) {
        if (!Array.isArray(items) || !items.length) return;
        alertAcItems = items;
        // Upgrade any prefilled chip with verified badge now that index loaded
        if (selectedAlertTopics.length) {
          selectedAlertTopics.forEach(function (t) {
            var m = findIndexItem(t.label);
            if (m) {
              t.label = m.label;
              t.matched = true;
              t.sub = m.sub.match(/\d+\s+live/i) ? m.sub.match(/\d+\s+live/i)[0] : 'Verified';
            }
          });
          renderSelectedAlertChips();
        }
        attachAutocomplete(topicIn, items, function (pickedLabel) {
          addAlertTopic(pickedLabel);
          topicIn.value = '';
          topicIn.focus();
        });
        if (topicIn.value.trim().length >= 2 && document.activeElement === topicIn) {
          topicIn.dispatchEvent(new Event('input', { bubbles: true }));
        }
      })
      .catch(function () { alertAcLoaded = false; });
  }

  window.MngSearch = { matches: fuzzyMatches, attachAutocomplete: attachAutocomplete, norm: normSearch, resolveBestMatch: resolveBestMatch };

  function getSavedSet() {
    try { return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')); }
    catch (e) { return new Set(); }
  }
  function persistSaved(set) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(set))); } catch (e) {}
  }

  var toastTimer = null;
  function showToast(title, body) {
    var el = document.getElementById('toast');
    if (!el) return;
    document.getElementById('toastTitle').textContent = title;
    document.getElementById('toastBody').textContent = body || '';
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3600);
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
      if (diff < 0) el.textContent = 'Past event';
      else if (diff === 0) { el.textContent = 'Today!'; el.classList.add('today'); }
      else if (diff === 1) { el.textContent = 'Tomorrow'; el.classList.add('today'); }
      else if (diff <= 7) { el.textContent = 'In ' + diff + ' days'; el.classList.add('soon'); }
      else el.textContent = 'In ' + diff + ' days';
    });
  }
  updateCountdowns();

  // ── LAZY WIKIPEDIA PHOTO FALLBACK (only when scrolled into view) ──────────
  var wikiCache = {};
  function cleanWikiName(raw) {
    return (raw || '')
      .replace(/^(?:TeamUp\s*[-–—]\s*|Add-?On:\s*|An Evening With\s+)/i, '')
      .split(/\s*(?:&|\+|,|—|–|\band\b|\bfrom\b)\s*/i)[0]
      .replace(/\s*\([^)]*\)/g, '')
      .trim();
  }
  if ('IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var img = entry.target;
        obs.unobserve(img);
        var name = cleanWikiName(img.getAttribute('data-wiki-player'));
        if (!name || name.split(' ').length > 4) return;
        if (wikiCache[name] !== undefined) {
          if (wikiCache[name]) { img.src = wikiCache[name]; img.style.display = 'block'; }
          return;
        }
        wikiCache[name] = null;
        fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(name.replace(/\s+/g, '_')))
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            var src = d && d.type !== 'disambiguation' && d.thumbnail && d.thumbnail.source;
            if (src) {
              wikiCache[name] = src;
              img.src = src;
              img.style.display = 'block';
            }
          })
          .catch(function () {});
      });
    }, { rootMargin: '200px' });
    document.querySelectorAll('img[data-wiki-player]').forEach(function (img) { obs.observe(img); });
  }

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
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//meetandgreet.events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'DTSTART' + vDate + ':' + startDT,
      'DTEND' + vDate + ':' + endDT,
      'SUMMARY:' + meta.player.replace(/[,;\\]/g, function (s) { return '\\' + s; }),
      'DESCRIPTION:' + desc,
      'LOCATION:' + loc,
      'URL:' + meta.url,
      'UID:' + dt + '-' + meta.player.replace(/[^a-z0-9]/gi, '') + '@meetandgreet.events',
      'END:VEVENT', 'END:VCALENDAR',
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
      '<a href="' + gcal + '" target="_blank" rel="noopener noreferrer" class="cal-option">📅 Google Calendar</a>' +
      '<a href="' + outlook + '" target="_blank" rel="noopener noreferrer" class="cal-option">📆 Outlook</a>' +
      '<button type="button" class="cal-option" data-ics-dl>📥 Apple / Other (.ics)</button>';
    menu.querySelector('[data-ics-dl]').addEventListener('click', function () {
      downloadICS(meta);
      closeCalendarMenus();
      showToast('Calendar file downloaded', meta.player);
    });
    document.body.appendChild(menu);
    var rect = btn.getBoundingClientRect();
    menu.style.top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 150)) + 'px';
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 224)) + 'px';
  }

  // ── MODALS ─────────────────────────────────────────────────────────────────
  function openModal(id, prefillTopic) {
    var el = document.getElementById(id);
    if (!el) return;
    if (id === 'notifyModal') {
      ensureAlertAutocomplete();
      if (prefillTopic && prefillTopic !== 'Custom Star Request') {
        addAlertTopic(prefillTopic);
        var topicIn = document.getElementById('not-topic');
        if (topicIn) topicIn.value = '';
      }
    }
    el.classList.add('open');
  }
  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.open').forEach(function (m) { m.classList.remove('open'); });
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    if (!target.closest('.cal-popover') && !target.closest('[data-cal-player]')) closeCalendarMenus();

    var calBtn = target.closest('[data-cal-player]');
    if (calBtn) { e.preventDefault(); openCalendarMenu(calBtn); return; }

    var shareBtn = target.closest('[data-share-url]');
    if (shareBtn) {
      e.preventDefault();
      var title = shareBtn.getAttribute('data-share-title') || 'Meet & Greet Event';
      var url = shareBtn.getAttribute('data-share-url') || location.href;
      var date = shareBtn.getAttribute('data-share-date') || '';
      var loc = shareBtn.getAttribute('data-share-loc') || '';
      var txt = title + (date ? '\n📅 ' + date : '') + (loc ? '\n📍 ' + loc : '') + '\n👉 ' + url;
      if (navigator.share) navigator.share({ title: title, text: txt, url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { showToast('Copied!', url); });
      return;
    }

    var saveBtn = target.closest('[data-save-id]');
    if (saveBtn) {
      e.preventDefault();
      var id = saveBtn.getAttribute('data-save-id');
      if (savedIds.has(id)) { savedIds.delete(id); showToast('Removed from Saved', ''); }
      else { savedIds.add(id); showToast('Saved!', 'Click Saved coin to filter.'); }
      persistSaved(savedIds);
      syncSaveButtons();
      if (typeof window.__applyDirectoryFilters === 'function') window.__applyDirectoryFilters();
      return;
    }

    var quickTopicBtn = target.closest('[data-quick-topic]');
    if (quickTopicBtn) {
      e.preventDefault();
      var qt = quickTopicBtn.getAttribute('data-quick-topic') || '';
      ensureAlertAutocomplete();
      addAlertTopic(qt);
      var tIn = document.getElementById('not-topic');
      if (tIn) tIn.value = '';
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
      var reason = prompt('Report an issue with "' + evName + '":');
      if (reason === null) return;
      sendW3F('[meetandgreet.events] Reported: ' + evName, 'Event: ' + evName + '\nURL: ' + location.href + '\nReason: ' + (reason || 'None'));
      showToast('Reported', 'Thanks — we will review shortly.');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeAllModals(); closeCalendarMenus(); }
  });

  async function sendW3F(subject, message) {
    try {
      var res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ access_key: W3F_KEY, subject: subject, message: message }),
      });
      return res.ok;
    } catch (e) { return false; }
  }

  var submitForm = document.getElementById('submitForm');
  if (submitForm) {
    submitForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var status = document.getElementById('subStatus');
      var btn = submitForm.querySelector('button[type="submit"]');
      btn.disabled = true; status.textContent = 'Submitting…';
      await sendW3F(
        '[meetandgreet.events] Event Submission: ' + document.getElementById('sub-player').value.trim(),
        'From: ' + (document.getElementById('sub-from').value.trim() || 'Anonymous') +
        '\nPlayer: ' + document.getElementById('sub-player').value.trim() +
        '\nCategory: ' + document.getElementById('sub-sport').value +
        '\nDate: ' + document.getElementById('sub-date').value +
        '\nVenue: ' + document.getElementById('sub-venue').value.trim() +
        '\nCity: ' + document.getElementById('sub-city').value.trim() +
        '\nPrice: ' + (document.getElementById('sub-price').value.trim() || '—') +
        '\nLink: ' + document.getElementById('sub-link').value.trim()
      );
      status.textContent = '✅ Submitted! We will review within 24 hours.';
      submitForm.reset(); btn.disabled = false;
      setTimeout(function () { status.textContent = ''; closeAllModals(); }, 1800);
    });
  }

  var notifyForm = document.getElementById('notifyForm');
  var notifyTopicIn = document.getElementById('not-topic');
  if (notifyTopicIn) {
    notifyTopicIn.addEventListener('focus', ensureAlertAutocomplete, { once: true });
    notifyTopicIn.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ',') && notifyTopicIn.value.trim()) {
        // Let autocomplete pick active item if dropdown has one highlighted
        var activeAc = notifyTopicIn.parentNode && notifyTopicIn.parentNode.querySelector('.ac-item.active');
        if (e.key === 'Enter' && activeAc) return;
        e.preventDefault();
        addAlertTopic(notifyTopicIn.value.replace(/,+$/, ''));
        notifyTopicIn.value = '';
      }
    });
  }
  if (notifyForm) {
    notifyForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var status = document.getElementById('notStatus');
      var btn = notifyForm.querySelector('button[type="submit"]');
      var topicEl = document.getElementById('not-topic');
      var rawTyping = topicEl.value.trim();
      if (rawTyping) {
        rawTyping.split(',').forEach(function (part) { addAlertTopic(part); });
        topicEl.value = '';
      }
      var topics = selectedAlertTopics.map(function (t) { return t.label; });
      if (!topics.length) {
        status.textContent = 'Please add at least one star, team, or city above.';
        topicEl.focus();
        return;
      }
      var email = document.getElementById('not-email').value.trim();
      btn.disabled = true;
      status.textContent = topics.length > 1
        ? ('Saving ' + topics.length + ' alerts…')
        : ('Saving alert for "' + topics[0] + '"…');

      var totalMatches = 0;
      var anyHandled = false;
      await Promise.all(topics.map(async function (topic) {
        var handled = false;
        try {
          var r = await fetch('/api/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic: topic, email: email }),
          });
          if (r.ok) {
            var data = await r.json();
            handled = Boolean(data && data.ok);
            if (handled) {
              anyHandled = true;
              totalMatches += Number(data.matchesCount || 0);
            }
          }
        } catch (err) {}
        if (!handled) {
          await sendW3F(
            '[meetandgreet.events] Notify Me: ' + topic,
            'Topic: ' + topic + '\nEmail: ' + email
          );
        }
      }));

      if (anyHandled && totalMatches > 0) {
        status.textContent = '✅ Saved ' + topics.length + ' alert(s)! Found ' + totalMatches + ' live event(s) — check your inbox!';
      } else {
        status.textContent = '✅ Saved ' + topics.length + ' alert(s)! We will email you whenever new matching events drop.';
      }
      selectedAlertTopics = [];
      renderSelectedAlertChips();
      showMatchHint('', false);
      notifyForm.reset(); btn.disabled = false;
      setTimeout(function () { status.textContent = ''; closeAllModals(); }, 2500);
    });
  }

  var feedbackForm = document.getElementById('feedbackForm');
  if (feedbackForm) {
    feedbackForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var status = document.getElementById('fbStatus');
      var btn = feedbackForm.querySelector('button[type="submit"]');
      btn.disabled = true; status.textContent = 'Sending…';
      await sendW3F(
        '[meetandgreet.events] Feedback from ' + (document.getElementById('fb-from').value.trim() || 'Anonymous'),
        document.getElementById('fb-msg').value.trim()
      );
      status.textContent = 'Thanks! Your feedback was sent.';
      feedbackForm.reset(); btn.disabled = false;
      setTimeout(function () { status.textContent = ''; closeAllModals(); }, 1800);
    });
  }

  // ── DIRECTORY FILTERING ────────────────────────────────────────────────────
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
    var activeSpecial = null;

    var params = new URLSearchParams(location.search);
    if (searchIn && params.get('q')) searchIn.value = params.get('q');
    if (cityIn && params.get('city')) cityIn.value = params.get('city');
    if (sortIn && params.get('sort')) sortIn.value = params.get('sort');
    if (params.get('sport')) activeSport = params.get('sport');

    function applyView(mode) {
      document.querySelectorAll('.grid').forEach(function (g) { g.classList.toggle('list-view', mode === 'list'); });
      viewBtns.forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view-mode') === mode); });
      try { localStorage.setItem(VIEW_KEY, mode); } catch (e) {}
    }
    var initialView = 'grid';
    try { initialView = localStorage.getItem(VIEW_KEY) || 'grid'; } catch (e) {}
    applyView(initialView);
    viewBtns.forEach(function (b) { b.addEventListener('click', function () { applyView(b.getAttribute('data-view-mode')); }); });

    function syncChipsUI() {
      chips.forEach(function (c) {
        var val = c.getAttribute('data-filter-chip');
        var cls = c.getAttribute('data-active-cls') || 'active-all';
        var isActive = (activeSpecial && val === activeSpecial) || (!activeSpecial && val === activeSport);
        c.classList.toggle(cls, Boolean(isActive));
      });
    }

    function syncURL() {
      if (location.pathname !== '/') return;
      var cur = new URLSearchParams(location.search);
      var p = new URLSearchParams();
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid'].forEach(function (k) {
        if (cur.get(k)) p.set(k, cur.get(k));
      });
      if (searchIn && searchIn.value.trim()) p.set('q', searchIn.value.trim());
      if (cityIn && cityIn.value) p.set('city', cityIn.value);
      if (activeSport && activeSport !== 'all' && !activeSpecial) p.set('sport', activeSport);
      if (sortIn && sortIn.value !== 'date-asc') p.set('sort', sortIn.value);
      var qs = p.toString();
      try { history.replaceState(null, '', qs ? '/?' + qs : '/'); } catch (e) {}
    }

    function scrollToResults() {
      var anchor = document.getElementById('dirSummary') || groupsContainer;
      if (!anchor) return;
      var stickyBar = document.querySelector('.sticky-header') || document.querySelector('.toolbar-wrap') || document.querySelector('.toolbar');
      var offset = (stickyBar ? stickyBar.offsetHeight : 84) + 12;
      var rect = anchor.getBoundingClientRect();
      if (rect.top < offset || rect.top > window.innerHeight - 120) {
        var targetY = Math.max(0, window.scrollY + rect.top - offset);
        window.scrollTo({ top: targetY, behavior: 'auto' });
      }
    }

    function applyFilters(shouldScroll) {
      var q = searchIn ? searchIn.value.trim().toLowerCase() : '';
      var qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
      var cityVal = cityIn ? cityIn.value : '';
      var sortVal = sortIn ? sortIn.value : 'date-asc';
      var groups = Array.from(groupsContainer.querySelectorAll('.tgroup'));
      var totalVisible = 0;

      groups.sort(function (a, b) {
        var ao = a.getAttribute('data-group-order') || '';
        var bo = b.getAttribute('data-group-order') || '';
        return sortVal === 'date-desc' ? bo.localeCompare(ao) : ao.localeCompare(bo);
      });
      groups.forEach(function (g) { groupsContainer.appendChild(g); });

      groups.forEach(function (group) {
        var grid = group.querySelector('.grid');
        var cards = Array.from(grid.querySelectorAll('.card'));
        cards.sort(function (a, b) {
          if (sortVal === 'date-desc') return (b.getAttribute('data-date') || '').localeCompare(a.getAttribute('data-date') || '');
          if (sortVal === 'player') return (a.getAttribute('data-player') || '').localeCompare(b.getAttribute('data-player') || '');
          return (a.getAttribute('data-date') || '').localeCompare(b.getAttribute('data-date') || '');
        });
        cards.forEach(function (c) { grid.appendChild(c); });

        var vis = 0;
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
          if (ok && qTokens.length) {
            if (!fuzzyMatches(blob, q)) ok = false;
          }
          card.style.display = ok ? '' : 'none';
          if (ok) vis++;
        });

        group.style.display = vis > 0 ? '' : 'none';
        var tc = group.querySelector('.tc');
        if (tc) tc.textContent = String(vis);
        totalVisible += vis;
      });

      if (countEl) countEl.textContent = String(totalVisible);
      var unitEl = document.getElementById('dirVisibleUnit');
      if (unitEl) unitEl.textContent = totalVisible === 1 ? 'upcoming event' : 'upcoming events';
      if (emptyEl) emptyEl.style.display = totalVisible === 0 ? '' : 'none';
      if (resetBtn) resetBtn.style.display = (q || cityVal || activeSport !== 'all' || activeSpecial) ? '' : 'none';
      syncChipsUI();
      syncURL();
      if (shouldScroll) scrollToResults();
    }

    window.__applyDirectoryFilters = function () { applyFilters(false); };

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
        applyFilters(true);
      });
    });

    if (searchIn) {
      var seenAc = new Set();
      var acItems = [];
      document.querySelectorAll('#directoryRoot .card').forEach(function (card) {
        var pEl = card.querySelector('.pname a');
        var pName = pEl ? pEl.textContent.trim() : '';
        if (pName && !seenAc.has('p:' + pName.toLowerCase())) {
          seenAc.add('p:' + pName.toLowerCase());
          acItems.push({ label: pName, sub: 'Star / Event' });
        }
      });
      if (cityIn) {
        Array.from(cityIn.options).forEach(function (opt) {
          var cTxt = (opt.textContent || '').replace(/\s*\(\d+\)\s*$/, '').replace(/^[^\w]+/, '').trim();
          if (opt.value && cTxt && !seenAc.has('c:' + cTxt.toLowerCase())) {
            seenAc.add('c:' + cTxt.toLowerCase());
            acItems.push({ label: cTxt, sub: 'City' });
          }
        });
      }
      attachAutocomplete(searchIn, acItems, function () { applyFilters(true); });
      searchIn.addEventListener('input', function () { applyFilters(true); });
      searchIn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); applyFilters(true); searchIn.blur(); }
      });
    }
    if (cityIn) cityIn.addEventListener('change', function () { applyFilters(true); });
    if (sortIn) sortIn.addEventListener('change', function () { applyFilters(true); });
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (searchIn) searchIn.value = '';
        if (cityIn) cityIn.value = '';
        if (sortIn) sortIn.value = 'date-asc';
        activeSport = 'all';
        activeSpecial = null;
        applyFilters(true);
      });
    }

    applyFilters(false);
  }

  // Lightweight privacy-friendly traffic, UTM & GA4 action telemetry -> BuildSpec Monitor Telegram Bot + GA4
  (function () {
    var ENDPOINT = 'https://buildspec-monitor.arielsteinberg2.workers.dev/hit';
    var urlParams = new URLSearchParams(location.search);
    var utmSource = urlParams.get('utm_source') || '';
    var utmMedium = urlParams.get('utm_medium') || '';
    var utmCampaign = urlParams.get('utm_campaign') || '';
    var refWithUtm = utmSource
      ? 'https://utm.' + utmSource.replace(/[^a-z0-9._-]/gi, '') + (utmMedium ? '/' + utmMedium : '') + (utmCampaign ? '/' + utmCampaign : '')
      : (document.referrer || '');

    function sendGA(name, params) {
      try {
        if (typeof window.gtag === 'function') {
          window.gtag('event', name, Object.assign({ transport_type: 'beacon' }, params || {}));
        }
      } catch (e) {}
    }

    function sendHit(eventName) {
      try {
        fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body: JSON.stringify({
            site: 'meetandgreet',
            event: eventName || 'pageview',
            path: location.pathname || '/',
            ref: refWithUtm,
          }),
        }).catch(function () {});
      } catch (e) {}
    }

    if (location.hostname && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      sendHit('pageview');
      document.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var ticketLink = t.closest('a.rl, a.cta-primary');
        if (ticketLink) {
          var card = ticketLink.closest('.card');
          var destHost = '';
          try { destHost = new URL(ticketLink.href).hostname.replace(/^www\./, ''); } catch (err) {}
          sendHit('ticket_click');
          sendGA('outbound_ticket_click', {
            event_category: card ? (card.getAttribute('data-sport') || 'event') : 'event',
            event_label: card ? (card.getAttribute('data-player') || location.pathname) : location.pathname,
            destination_host: destHost,
          });
        } else if (t.closest('[data-save-id]')) {
          sendHit('save_event');
          sendGA('save_event', { page_path: location.pathname });
        } else if (t.closest('[data-cal-trigger], .cal-option')) {
          sendHit('calendar_add');
          sendGA('calendar_add', { page_path: location.pathname });
        } else if (t.closest('[data-share-url]')) {
          sendHit('share');
          sendGA('share_event', { page_path: location.pathname });
        }
      });
      if (notifyForm) {
        notifyForm.addEventListener('submit', function () {
          sendHit('alert_signup');
          sendGA('generate_lead', { lead_type: 'event_alert', page_path: location.pathname });
        });
      }
    }
  })();

  // ── INLINE ALERT FORMS ON ALL EVENT / STAR / CITY / STATE LANDING PAGES ───
  document.querySelectorAll('.inline-alert-form').forEach(function (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var topic = form.getAttribute('data-topic') || 'Meet & Greet Alerts';
      var emailIn = form.querySelector('input[name="email"]');
      var statusEl = form.querySelector('.inline-alert-status');
      var btn = form.querySelector('button[type="submit"]');
      var email = emailIn ? emailIn.value.trim() : '';
      if (!email) return;
      if (btn) btn.disabled = true;
      if (statusEl) statusEl.textContent = 'Saving your alert…';
      try {
        var r = await fetch('/api/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: topic, email: email }),
        });
        var data = r.ok ? await r.json() : null;
        if (data && data.ok) {
          if (statusEl) {
            statusEl.textContent = data.matchesCount > 0
              ? '✅ Subscribed! Found ' + data.matchesCount + ' live event(s) — check your inbox!'
              : '✅ Alert active! We will email you the moment a new ' + topic + ' signing drops.';
          }
          if (typeof window.gtag === 'function') {
            window.gtag('event', 'generate_lead', { lead_type: 'inline_alert', topic: topic, page_path: location.pathname });
          }
          form.reset();
        } else {
          throw new Error('fail');
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = '⚠️ Could not save right now. Try the Alerts button in the header.';
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  });

  // ── BRAND TURQUOISE EMOJI TINT (leaves SVG category icons untouched) ──────
  (function tintSiteEmojis() {
    try {
      var EMOJI_RE = /([\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu;
      var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, OPTION: 1, SELECT: 1, SVG: 1, CODE: 1, PRE: 1, NOSCRIPT: 1 };
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      var n;
      while ((n = walker.nextNode())) {
        if (!n.nodeValue || !EMOJI_RE.test(n.nodeValue)) continue;
        EMOJI_RE.lastIndex = 0;
        var p = n.parentNode;
        if (!p || SKIP_TAGS[p.nodeName]) continue;
        if (p.closest && p.closest('.emj, svg, .stat-coin, .av-fb')) continue;
        nodes.push(n);
      }
      for (var i = 0; i < nodes.length; i++) {
        var txtNode = nodes[i];
        var str = txtNode.nodeValue;
        EMOJI_RE.lastIndex = 0;
        var frag = document.createDocumentFragment();
        var last = 0;
        var m;
        while ((m = EMOJI_RE.exec(str)) !== null) {
          if (m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
          var sp = document.createElement('span');
          sp.className = 'emj';
          sp.textContent = m[0];
          frag.appendChild(sp);
          last = m.index + m[0].length;
        }
        if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
        if (txtNode.parentNode) txtNode.parentNode.replaceChild(frag, txtNode);
      }
    } catch (e) {}
  })();
})();
