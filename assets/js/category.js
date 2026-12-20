/**
 * Digital Suchna - Category Listing Page Controller
 * Shared across jobs/, results/, admit-cards/, answer-keys/, admissions/,
 * syllabus/, schemes/, and news/.
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;

  function sampleBadge(it) {
    return it && it.isSample ? ' <span class="badge badge-demo">Sample</span>' : '';
  }

  function renderJobsPage(data, filterVal) {
    var listEl = document.getElementById('ds-listing-body');
    var jobs = (data.jobs || []).slice();
    var params = new URLSearchParams(window.location.search);
    var catQuery = (params.get('filter') || filterVal || '').toLowerCase();
    var q = (document.getElementById('ds-filter-input') || {}).value || '';
    q = q.trim().toLowerCase();

    if (catQuery && catQuery !== 'all') {
      jobs = jobs.filter(function (j) {
        return String(j.categorySlug || '').toLowerCase().indexOf(catQuery) !== -1 ||
               String(j.organizationName || '').toLowerCase().indexOf(catQuery) !== -1;
      });
    }
    if (q) {
      jobs = jobs.filter(function (j) {
        return [j.organizationName, j.recruitmentName, j.postName, j.qualification].join(' ').toLowerCase().indexOf(q) !== -1;
      });
    }

    if (!jobs.length) {
      listEl.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:28px;">No matching job notifications found.</td></tr>';
      return;
    }

    listEl.innerHTML = jobs.map(function (j) {
      var link = cfg.articleUrl(j.slug, true);
      return '<tr>' +
               '<td class="org-cell">' + esc(j.organizationName) + sampleBadge(j) + '</td>' +
               '<td><a class="post-title-link" href="' + safeUrl(link) + '">' + esc(j.postName || j.recruitmentName) + '</a></td>' +
               '<td><span class="vacancy-pill">' + esc(j.totalVacancies || '—') + '</span></td>' +
               '<td>' + esc(j.qualification || 'Refer Notice') + '</td>' +
               '<td class="date-cell">' + fmtDate(j.applicationLastDate) + '</td>' +
               '<td><a class="btn btn-primary btn-sm" href="' + safeUrl(link) + '">Details</a></td>' +
             '</tr>';
    }).join('');
  }

  function renderSimpleTablePage(items, cols, query) {
    var listEl = document.getElementById('ds-listing-body');
    var q = String(query || '').trim().toLowerCase();
    var filtered = items.filter(function (it) {
      if (!q) return true;
      return [it.title, it.organization, it.notes].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    if (!filtered.length) {
      listEl.innerHTML = '<tr><td colspan="' + (cols.length + 1) + '" class="text-center text-muted" style="padding:28px;">No records found.</td></tr>';
      return;
    }
    listEl.innerHTML = filtered.map(function (it) {
      var cells = cols.map(function (c) {
        if (c.key === 'title') {
          return '<td class="org-cell">' + esc(it.title) + sampleBadge(it) + '</td>';
        }
        if (c.isDate) {
          return '<td>' + fmtDate(it[c.key]) + '</td>';
        }
        return '<td>' + esc(it[c.key] || '—') + '</td>';
      }).join('');
      var btn = it.officialUrl
        ? '<a class="btn btn-primary btn-sm" href="' + safeUrl(it.officialUrl) + '" target="_blank" rel="noopener noreferrer">Official Link <i class="fa-solid fa-up-right-from-square"></i></a>'
        : '<span class="text-muted">Pending</span>';
      return '<tr>' + cells + '<td>' + btn + '</td></tr>';
    }).join('');
  }

  function renderArticlesPage(data, categorySlug, query) {
    var grid = document.getElementById('ds-articles-grid');
    var params = new URLSearchParams(window.location.search);
    var activeCat = params.get('category') || categorySlug || '';
    var q = String(query || '').trim().toLowerCase();

    var items = (data.articles || []).filter(function (a) {
      if (activeCat && activeCat !== 'all' && String(a.categorySlug || '').toLowerCase() !== activeCat.toLowerCase()) {
        return false;
      }
      if (q) {
        return [a.title, a.shortDescription, a.tags, a.keywords].join(' ').toLowerCase().indexOf(q) !== -1;
      }
      return true;
    });

    if (!items.length) {
      grid.innerHTML = '<div class="panel state-box" style="grid-column:1/-1;"><i class="fa-regular fa-folder-open"></i><p>No articles found in this category yet.</p></div>';
      return;
    }

    grid.innerHTML = items.map(function (a) {
      var link = cfg.articleUrl(a.slug, false);
      var catLabel = String(a.categorySlug || 'General').replace(/-/g, ' ');
      return '<article class="news-card">' +
               '<div class="d-flex align-center gap-2 flex-wrap">' +
                 '<span class="badge badge-navy">' + esc(catLabel) + '</span>' +
                 (a.isSample ? '<span class="badge badge-demo">Sample</span>' : '') +
               '</div>' +
               '<h3 class="news-card-title"><a href="' + safeUrl(link) + '">' + esc(a.title) + '</a></h3>' +
               '<p class="news-card-excerpt">' + esc(a.shortDescription || '') + '</p>' +
               '<div class="news-card-meta">' +
                 '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span>' +
                 '<a class="section-link" href="' + safeUrl(link) + '">Read Full Guide &rarr;</a>' +
               '</div>' +
             '</article>';
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', function () {
    var mode = document.body.getAttribute('data-page-type') || 'articles';
    var catSlug = document.body.getAttribute('data-category-slug') || '';

    window.DSLayout.initLayout().then(function (data) {
      var input = document.getElementById('ds-filter-input');
      var sel = document.getElementById('ds-filter-select');

      function draw() {
        var q = input ? input.value : '';
        var f = sel ? sel.value : '';
        if (mode === 'jobs') {
          renderJobsPage(data, f);
        } else if (mode === 'results') {
          renderSimpleTablePage(data.results || [], [
            { key: 'title' }, { key: 'organization' }, { key: 'examDate' }, { key: 'resultDate', isDate: true }
          ], q);
        } else if (mode === 'admit-cards') {
          renderSimpleTablePage(data.admitCards || [], [
            { key: 'title' }, { key: 'organization' }, { key: 'examDate' }, { key: 'releaseDate', isDate: true }
          ], q);
        } else if (mode === 'answer-keys') {
          renderSimpleTablePage(data.answerKeys || [], [
            { key: 'title' }, { key: 'organization' }, { key: 'objectionLastDate' }, { key: 'releaseDate', isDate: true }
          ], q);
        } else if (mode === 'admissions') {
          renderSimpleTablePage(data.admissions || [], [
            { key: 'title' }, { key: 'organization' }, { key: 'lastDate' }, { key: 'releaseDate', isDate: true }
          ], q);
        } else {
          renderArticlesPage(data, f || catSlug, q);
        }
      }

      if (input) input.addEventListener('input', draw);
      if (sel) sel.addEventListener('change', draw);
      draw();
    });
  });
})();
