/**
 * Digital Suchna - Site Search Page Controller
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;

  document.addEventListener('DOMContentLoaded', function () {
    var params = new URLSearchParams(window.location.search);
    var query = (params.get('q') || '').trim();
    var input = document.getElementById('ds-search-page-input');
    var form = document.getElementById('ds-search-page-form');
    var resultsEl = document.getElementById('ds-search-results');
    var summaryEl = document.getElementById('ds-search-summary');

    if (input) input.value = query;

    function runSearch(q) {
      if (!q) {
        summaryEl.textContent = 'Enter keywords such as a recruitment name, exam result, admit card, syllabus, or scheme.';
        resultsEl.innerHTML = '';
        return;
      }
      summaryEl.innerHTML = 'Searching for <strong>"' + esc(q) + '"</strong>...';
      window.DSApi.searchAll(q).then(function (resp) {
        var items = resp.results || [];
        summaryEl.innerHTML = 'Found <strong>' + items.length + '</strong> ' + (items.length === 1 ? 'result' : 'results') + ' for <strong>"' + esc(q) + '"</strong>';
        if (!items.length) {
          resultsEl.innerHTML = '<div class="panel state-box"><i class="fa-solid fa-magnifying-glass"></i><p>No matching jobs, results, admit cards, or articles found. Try a broader keyword.</p></div>';
          return;
        }
        resultsEl.innerHTML = items.map(function (it) {
          var url = it.url ? window.DS_CONFIG.url(it.url) : '#';
          return '<article class="news-card mb-2">' +
                   '<div class="d-flex align-center gap-2 flex-wrap">' +
                     '<span class="badge badge-orange">' + esc(it.type || 'Update') + '</span>' +
                     (it.category ? '<span class="badge badge-navy">' + esc(String(it.category).replace(/-/g, ' ')) + '</span>' : '') +
                     (it.isSample ? '<span class="badge badge-demo">Sample</span>' : '') +
                   '</div>' +
                   '<h3 class="news-card-title"><a href="' + safeUrl(url) + '">' + esc(it.title) + '</a></h3>' +
                   (it.subtitle ? '<p class="news-card-excerpt">' + esc(it.subtitle) + '</p>' : '') +
                   '<div class="news-card-meta">' +
                     '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(it.date) + '</span>' +
                     '<a class="section-link" href="' + safeUrl(url) + '">Open &rarr;</a>' +
                   '</div>' +
                 '</article>';
        }).join('');
      }).catch(function () {
        summaryEl.textContent = 'Search could not be completed right now. Please try again.';
      });
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var nextQ = input.value.trim();
        var nextUrl = window.location.pathname + '?q=' + encodeURIComponent(nextQ);
        window.history.replaceState(null, '', nextUrl);
        runSearch(nextQ);
      });
    }

    window.DSLayout.initLayout().then(function () {
      runSearch(query);
    });
  });
})();
