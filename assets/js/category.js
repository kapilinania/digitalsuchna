/**
 * Digital Suchna - Focused Listing Controller (Rajasthan & Central Jobs + Portals)
 * Uses viewport-first progressive rendering so mobile, tablet & laptop screens
 * paint the visible items immediately and stream the rest smoothly on scroll.
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;
  var statesApi = window.DSStates;
  var perf = window.DSPerf;
  var listController = null;

  function sampleBadge(it) {
    return it && it.isSample ? ' <span class="badge badge-demo">Sample</span>' : '';
  }

  function isRajasthanJob(j) {
    var st = String(j.state || '').toLowerCase();
    var cat = String(j.categorySlug || '').toLowerCase();
    return st.indexOf('rajasthan') !== -1 || cat.indexOf('rajasthan') !== -1;
  }

  function isCentralJob(j) {
    return statesApi ? statesApi.inferJobScope(j) === 'Central' : String(j.jobScope || '').toLowerCase() === 'central';
  }

  function resetController() {
    if (listController) {
      listController.destroy();
      listController = null;
    }
  }

  function initJobsDirectory(data) {
    var allJobs = (data.jobs || []).filter(function (j) {
      return isRajasthanJob(j) || isCentralJob(j);
    });
    var rjCount = allJobs.filter(isRajasthanJob).length;
    var centralCount = allJobs.filter(isCentralJob).length;

    var params = new URLSearchParams(window.location.search);
    var searchInput = document.getElementById('ds-filter-input');
    var scopeSelect = document.getElementById('ds-scope-select');
    var chipStrip = document.getElementById('jobs-chip-strip');
    var listEl = document.getElementById('ds-listing-body');
    var countLabel = document.getElementById('jobs-count-label');
    var headingEl = document.getElementById('jobs-page-heading');
    var clearBtn = document.getElementById('btn-clear-job-filters');
    var searchTimer = null;

    if (params.get('q')) searchInput.value = params.get('q');
    var initScope = (params.get('scope') || params.get('state') || params.get('filter') || '').toLowerCase();
    if (initScope.indexOf('rajasthan') !== -1) scopeSelect.value = 'Rajasthan';
    else if (initScope.indexOf('central') !== -1) scopeSelect.value = 'Central';

    function renderChips() {
      var active = scopeSelect.value;
      var chips = [
        { label: 'All (RJ + Central)', count: allJobs.length, scope: 'all' },
        { label: 'Rajasthan Jobs', count: rjCount, scope: 'Rajasthan' },
        { label: 'Central Govt Jobs', count: centralCount, scope: 'Central' }
      ];
      chipStrip.innerHTML = chips.map(function (ch) {
        return '<button type="button" class="state-filter-chip ' + (active === ch.scope ? 'active' : '') + '" data-chip-scope="' + esc(ch.scope) + '">' +
                 esc(ch.label) + ' <span class="cnt">' + ch.count + '</span>' +
               '</button>';
      }).join('');
    }

    function renderJobCard(j, _idx, isEager) {
      var link = cfg.articleUrl(j.slug, true);
      var locBadge = isRajasthanJob(j)
        ? '<span class="badge badge-state"><i class="fa-solid fa-location-dot"></i> Rajasthan</span>'
        : '<span class="badge badge-central"><i class="fa-solid fa-landmark"></i> Central • All India</span>';

      return '<div class="job-row' + (isEager ? ' is-eager' : '') + '">' +
               '<div class="job-main">' +
                 '<div class="job-main-org">' + esc(j.organizationName) + sampleBadge(j) + '</div>' +
                 '<a class="job-main-title" href="' + safeUrl(link) + '">' + esc(j.postName || j.recruitmentName) + '</a>' +
                 '<div class="job-tags">' + locBadge + '</div>' +
               '</div>' +
               '<div><span class="job-cell-label">Vacancies</span><span class="vacancy-pill">' + esc(j.totalVacancies || '—') + '</span></div>' +
               '<div><span class="job-cell-label">Qualification</span><span>' + esc(j.qualification || 'Refer Notice') + '</span></div>' +
               '<div><span class="job-cell-label">Last Date</span><span class="date-pill">' + fmtDate(j.applicationLastDate) + '</span></div>' +
               '<div class="job-action"><a class="btn btn-primary btn-sm" href="' + safeUrl(link) + '">View Details <i class="fa-solid fa-arrow-right"></i></a></div>' +
             '</div>';
    }

    function renderJobs() {
      var q = (searchInput.value || '').trim().toLowerCase();
      var sc = scopeSelect.value;

      var filtered = allJobs.filter(function (j) {
        if (sc === 'Rajasthan' && !isRajasthanJob(j)) return false;
        if (sc === 'Central' && !isCentralJob(j)) return false;
        if (q) {
          var hay = [j.organizationName, j.recruitmentName, j.postName, j.qualification, j.state, j.jobScope].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      if (headingEl) {
        if (sc === 'Rajasthan') headingEl.innerHTML = '<i class="fa-solid fa-location-dot"></i> Rajasthan Government Jobs';
        else if (sc === 'Central') headingEl.innerHTML = '<i class="fa-solid fa-landmark"></i> Central Government Jobs';
        else headingEl.innerHTML = '<i class="fa-solid fa-briefcase"></i> Rajasthan &amp; Central Government Jobs';
      }

      countLabel.textContent = filtered.length + (filtered.length === 1 ? ' job found' : ' jobs found');
      renderChips();
      resetController();

      var emptyHtml = '<div class="state-box"><i class="fa-regular fa-folder-open"></i><p>No matching jobs found yet. Add verified Rajasthan or Central notifications in <strong>Admin Panel &rarr; Job Notifications</strong>.</p></div>';
      if (!filtered.length) {
        listEl.innerHTML = emptyHtml;
        return;
      }

      if (perf && perf.renderProgressiveList) {
        listController = perf.renderProgressiveList({
          container: listEl,
          items: filtered,
          kind: 'jobs',
          itemLabel: 'jobs',
          renderItem: renderJobCard,
          emptyHtml: emptyHtml
        });
      } else {
        listEl.innerHTML = filtered.map(function (j, i) { return renderJobCard(j, i, i < 8); }).join('');
      }
    }

    if (!searchInput.dataset.dsBound) {
      searchInput.dataset.dsBound = '1';
      searchInput.addEventListener('input', function () {
        if (searchTimer) window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(renderJobs, 90);
      });
      scopeSelect.addEventListener('change', renderJobs);
      chipStrip.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-chip-scope]');
        if (!btn) return;
        scopeSelect.value = btn.getAttribute('data-chip-scope');
        renderJobs();
      });
      clearBtn.addEventListener('click', function () {
        searchInput.value = '';
        scopeSelect.value = 'all';
        window.history.replaceState(null, '', window.location.pathname);
        renderJobs();
      });
    }

    renderJobs();
  }

  function renderSimpleTablePage(items, cols, query) {
    var listEl = document.getElementById('ds-listing-body');
    var q = String(query || '').trim().toLowerCase();
    var filtered = items.filter(function (it) {
      if (!q) return true;
      return [it.title, it.organization, it.notes].join(' ').toLowerCase().indexOf(q) !== -1;
    });

    resetController();
    var emptyHtml = '<tr><td colspan="' + (cols.length + 1) + '" class="text-center text-muted" style="padding:28px;">No records found.</td></tr>';
    if (!filtered.length) {
      listEl.innerHTML = emptyHtml;
      return;
    }

    function renderRow(it) {
      var cells = cols.map(function (c) {
        if (c.key === 'title') return '<td class="org-cell">' + esc(it.title) + sampleBadge(it) + '</td>';
        if (c.isDate) return '<td>' + fmtDate(it[c.key]) + '</td>';
        return '<td>' + esc(it[c.key] || '—') + '</td>';
      }).join('');
      var btn = it.officialUrl
        ? '<a class="btn btn-primary btn-sm" href="' + safeUrl(it.officialUrl) + '" target="_blank" rel="noopener noreferrer">Official Link <i class="fa-solid fa-up-right-from-square"></i></a>'
        : '<span class="text-muted">Pending</span>';
      return '<tr>' + cells + '<td>' + btn + '</td></tr>';
    }

    if (perf && perf.renderProgressiveList) {
      listController = perf.renderProgressiveList({
        container: listEl,
        items: filtered,
        kind: 'rows',
        itemLabel: 'records',
        isTable: true,
        renderItem: renderRow,
        emptyHtml: emptyHtml
      });
    } else {
      listEl.innerHTML = filtered.map(renderRow).join('');
    }
  }

  function renderArticlesPage(data, categorySlug, query) {
    var grid = document.getElementById('ds-articles-grid');
    var params = new URLSearchParams(window.location.search);
    var activeCat = params.get('category') || categorySlug || '';
    var q = String(query || '').trim().toLowerCase();

    var items = (data.articles || []).filter(function (a) {
      if (activeCat && activeCat !== 'all' && String(a.categorySlug || '').toLowerCase() !== activeCat.toLowerCase()) return false;
      if (q) return [a.title, a.shortDescription, a.tags, a.keywords].join(' ').toLowerCase().indexOf(q) !== -1;
      return true;
    });

    resetController();
    var emptyHtml = '<div class="panel state-box" style="grid-column:1/-1;"><i class="fa-regular fa-folder-open"></i><p>No articles found in this category yet.</p></div>';
    if (!items.length) {
      grid.innerHTML = emptyHtml;
      return;
    }

    function renderCard(a, _idx, isEager) {
      var link = cfg.articleUrl(a.slug, false);
      var catLabel = String(a.categorySlug || 'General').replace(/-/g, ' ');
      return '<article class="news-card' + (isEager ? ' is-eager' : '') + '">' +
               '<div class="d-flex align-center gap-2 flex-wrap">' +
                 '<span class="badge badge-navy">' + esc(catLabel) + '</span>' +
                 sampleBadge(a) +
               '</div>' +
               '<h3 class="news-card-title"><a href="' + safeUrl(link) + '">' + esc(a.title) + '</a></h3>' +
               '<p class="news-card-excerpt">' + esc(a.shortDescription || '') + '</p>' +
               '<div class="news-card-meta">' +
                 '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span>' +
                 '<a class="section-link" href="' + safeUrl(link) + '">Read &rarr;</a>' +
               '</div>' +
             '</article>';
    }

    if (perf && perf.renderProgressiveList) {
      listController = perf.renderProgressiveList({
        container: grid,
        items: items,
        kind: 'cards',
        itemLabel: 'articles',
        renderItem: renderCard,
        emptyHtml: emptyHtml
      });
    } else {
      grid.innerHTML = items.map(function (a, i) { return renderCard(a, i, i < 6); }).join('');
    }
  }

  function init() {
    var mode = document.body.getAttribute('data-page-type') || 'articles';
    var catSlug = document.body.getAttribute('data-category-slug') || '';
    var input = document.getElementById('ds-filter-input');
    var sel = document.getElementById('ds-filter-select');
    var timer = null;

    function renderForMode(data) {
      if (mode === 'jobs') {
        initJobsDirectory(data);
        return;
      }
      function draw() {
        var q = input ? input.value : '';
        var f = sel ? sel.value : '';
        if (mode === 'results') {
          renderSimpleTablePage(data.results || [], [{ key: 'title' }, { key: 'organization' }, { key: 'examDate' }, { key: 'resultDate', isDate: true }], q);
        } else if (mode === 'admit-cards') {
          renderSimpleTablePage(data.admitCards || [], [{ key: 'title' }, { key: 'organization' }, { key: 'examDate' }, { key: 'releaseDate', isDate: true }], q);
        } else if (mode === 'answer-keys') {
          renderSimpleTablePage(data.answerKeys || [], [{ key: 'title' }, { key: 'organization' }, { key: 'objectionLastDate' }, { key: 'releaseDate', isDate: true }], q);
        } else if (mode === 'admissions') {
          renderSimpleTablePage(data.admissions || [], [{ key: 'title' }, { key: 'organization' }, { key: 'lastDate' }, { key: 'releaseDate', isDate: true }], q);
        } else {
          renderArticlesPage(data, f || catSlug, q);
        }
      }
      if (input && !input.dataset.dsBound) {
        input.dataset.dsBound = '1';
        input.addEventListener('input', function () {
          if (timer) window.clearTimeout(timer);
          timer = window.setTimeout(draw, 90);
        });
      }
      if (sel && !sel.dataset.dsBound) {
        sel.dataset.dsBound = '1';
        sel.addEventListener('change', draw);
      }
      draw();
    }

    window.DSLayout.initLayout({
      deferExtras: true,
      onUpdate: renderForMode
    }).then(renderForMode);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
