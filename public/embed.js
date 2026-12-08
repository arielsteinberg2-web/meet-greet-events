(function () {
  'use strict';
  var FEED = 'https://meetandgreet.events/events-feed.json';

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function renderWidget(el, events) {
    var sport = (el.getAttribute('data-sport') || 'all').toLowerCase();
    var city = (el.getAttribute('data-city') || '').toLowerCase();
    var limit = Math.min(20, Math.max(1, parseInt(el.getAttribute('data-limit') || '6', 10) || 6));
    var theme = (el.getAttribute('data-theme') || 'dark').toLowerCase();
    var isLight = theme === 'light';

    var list = events.filter(function (ev) {
      if (sport !== 'all' && ev.sport !== sport) return false;
      if (city && (ev.city || '').toLowerCase().indexOf(city) === -1) return false;
      return true;
    }).slice(0, limit);

    var bg = isLight ? '#ffffff' : '#0b161a';
    var fg = isLight ? '#111827' : '#e6f4f1';
    var muted = isLight ? '#4b5563' : '#94b3b8';
    var border = isLight ? '#e5e7eb' : 'rgba(255,255,255,0.12)';
    var accent = isLight ? '#00796b' : '#00e5cc';

    var rows = list.length
      ? list.map(function (ev) {
          var href = ev.url + '?utm_source=embed_widget&utm_medium=referral&utm_campaign=backlink_widget';
          return (
            '<a href="' + esc(href) + '" target="_blank" rel="noopener" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid ' + border + ';text-decoration:none;color:' + fg + '">' +
              '<div style="min-width:0">' +
                '<div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(ev.player) + '</div>' +
                '<div style="font-size:12px;color:' + muted + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(ev.city || ev.venue) + '</div>' +
              '</div>' +
              '<span style="font-size:12px;font-weight:600;color:' + accent + ';white-space:nowrap">' + esc(ev.date) + ' ↗</span>' +
            '</a>'
          );
        }).join('')
      : '<div style="padding:14px;font-size:13px;color:' + muted + '">No upcoming events for this filter right now.</div>';

    var catHref = sport !== 'all'
      ? 'https://meetandgreet.events/category/' + encodeURIComponent(sport === 'celeb' ? 'celebrity' : sport === 'book' ? 'talks' : sport) + '/'
      : 'https://meetandgreet.events/';

    el.innerHTML =
      '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:' + bg + ';color:' + fg + ';border:1px solid ' + border + ';border-radius:12px;overflow:hidden;max-width:520px">' +
        '<div style="padding:11px 14px;border-bottom:1px solid ' + border + ';display:flex;justify-content:space-between;align-items:center">' +
          '<strong style="font-size:14px">Upcoming Meet &amp; Greets</strong>' +
          '<a href="' + esc(catHref) + '" target="_blank" rel="noopener" style="font-size:12px;color:' + accent + ';text-decoration:none;font-weight:600">View all →</a>' +
        '</div>' +
        rows +
        '<div style="padding:8px 14px;font-size:11px;color:' + muted + ';text-align:right">' +
          'Live calendar powered by <a href="https://meetandgreet.events/" target="_blank" rel="noopener" style="color:' + accent + ';text-decoration:none;font-weight:600">meetandgreet.events</a>' +
        '</div>' +
      '</div>';
  }

  function init() {
    var nodes = document.querySelectorAll('.mng-widget');
    if (!nodes.length) return;
    fetch(FEED)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var events = (data && data.events) || [];
        nodes.forEach(function (el) { renderWidget(el, events); });
      })
      .catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
