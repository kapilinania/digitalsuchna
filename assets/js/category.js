/**
 * Digital Suchna - Category & State-wise Jobs Listing Controller
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;
  var statesApi = window.DSStates;

  function sampleBadge(it) {
    return it && it.isSample ? ' <span class="badge badge-demo">Sample</span>' : '';
  }

  function initJobsDirectory(data) {
    var allJobs = (data.jobs || []).slice();
    var counts = statesApi.computeCounts(allJobs);
    var params = new URLSearchParams(window.location.search);

    var searchInput = document.getElementById('ds-filter-input');
    var scopeSelect = document.getElementById('ds-scope-select');
    var stateSelect = document.getElementById('ds-state-select');
    var chipStrip = document.getElementById('jobs-chip-strip');
    var listEl = document.getElementById('ds-listing-body');
    var countLabel = document.getElementById('jobs-count-label');
    var headingEl = document.getElementById('jobs-page-heading');
    var clearBtn = document.getElementById('btn-clear-job-filters');

    // Populate all 36 States & UTs dropdown with exact counts
    var sortedStates = statesApi.STATES.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
    stateSelect.innerHTML = '<option value="all">All States &amp; UTs</option>' +
      sortedStates.map(function (s) {
        return '<option value="' + esc(s.slug) + '">' + esc(s.name) + ' (' + (counts.byState[s.name] || 0) + ')</option>';
      }).join('');

    // Initialize from URL query parameters
    if (params.get('q')) searchInput.value = params.get('q');
    var initScope = params.get('scope');
    var initFilter = (params.get('filter') || '').toLowerCase();
    var initState = params.get('state') || '';

    if (initScope && (initScope.toLowerCase() === 'central' || initScope.toLowerCase() === 'state')) {
      scopeSelect.value = initScope.toLowerCase() === 'central' ? 'Central' : 'State';
    } else if (initFilter === 'central') {
      scopeSelect.value = 'Central';
    } else if (initFilter === 'rajasthan') {
      initState = 'rajasthan';
    }

    if (initState) {
      var found = statesApi.findBySlugOrName(initState);
      if (found) {
        stateSelect.value = found.slug;
        scopeSelect.value = 'State';
      }
    }

    function renderChips() {
      var activeScope = scopeSelect.value;
      var activeState = stateSelect.value;
      var chips = [
        { label: 'All India', count: counts.total, scope: 'all', state: 'all' },
        { label: 'Central Govt', count: counts.central, scope: 'Central', state: 'all' },
        { label: 'All State Jobs', count: counts.stateTotal, scope: 'State', state: 'all' }
      ];
      // Add states with jobs or popular ones
      statesApi.STATES.forEach(function (s) {
        var c = counts.byState[s.name] || 0;
        if (c > 0 || s.slug === activeState) {
          chips.push({ label: s.name, count: c, scope: 'State', state: s.slug });
        }
      });

      chipStrip.innerHTML = chips.map(function (ch) {
        var isActive = (ch.state !== 'all' && activeState === ch.state) ||
                       (ch.state === 'all' && activeState === 'all' && activeScope === ch.scope);
        return '<button type="button" class="state-filter-chip ' + (isActive ? 'active' : '') + '" data-chip-scope="' + esc(ch.scope) + '" data-chip-state="' + esc(ch.state) + '">' +
                 esc(ch.label) + ' <span class="cnt">' + ch.count + '</span>' +
               '</button>';
      }).join('');
    }

    function renderJobs() {
      var q = (searchInput.value || '').trim().toLowerCase();
      var sc = scopeSelect.value;
      var stSlug = stateSelect.value;
      var stObj = stSlug !== 'all' ? statesApi.findBySlugOrName(stSlug) : null;

      var filtered = allJobs.filter(function (j) {
        var jScope = statesApi.inferJobScope(j);
        var jState = statesApi.inferJobState(j);
        if (sc !== 'all' && jScope !== sc) return false;
        if (stObj && jState.toLowerCase() !== stObj.name.toLowerCase()) return false;
        if (q) {
          var hay = [j.organizationName, j.recruitmentName, j.postName, j.qualification, jState, jScope].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      if (headingEl) {
        if (stObj) {
          headingEl.innerHTML = '<i class="fa-solid fa-location-dot"></i> ' + esc(stObj.name) + ' Government Jobs';
        } else if (sc === 'Central') {
          headingEl.innerHTML = '<i class="fa-solid fa-landmark"></i> Central Government Jobs (All India)';
        } else if (sc === 'State') {
          headingEl.innerHTML = '<i class="fa-solid fa-building-columns"></i> State-wise Government Jobs';
        } else {
          headingEl.innerHTML = '<i class="fa-solid fa-briefcase"></i> Central &amp; State Government Jobs';
        }
      }

      countLabel.textContent = filtered.length + (filtered.length === 1 ? ' job found' : ' jobs found');
      renderChips();

      if (!filtered.length) {
        listEl.innerHTML = '<div class="state-box"><i class="fa-regular fa-folder-open"></i><p>No matching jobs found for this selection. Try choosing "All India" or clearing filters.</p></div>';
        return;
      }

      listEl.innerHTML = filtered.map(function (j) {
        var link = cfg.articleUrl(j.slug, true);
        var scope = statesApi.inferJobScope(j);
        var stName = statesApi.inferJobState(j);
        var locBadge = scope === 'Central'
          ? '<span class="badge badge-central"><i class="fa-solid fa-landmark"></i> Central • All India</span>'
          : '<span class="badge badge-state"><i class="fa-solid fa-location-dot"></i> ' + esc(stName || 'State Govt') + '</span>';

        return '<div class="job-row">' +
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
      }).join('');
    }

    searchInput.addEventListener('input', renderJobs);
    scopeSelect.addEventListener('change', function () {
      if (this.value === 'Central') stateSelect.value = 'all';
      renderJobs();
    });
    stateSelect.addEventListener('change', function () {
      if (this.value !== 'all') scopeSelect.value = 'State';
      renderJobs();
    });
    chipStrip.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-chip-scope]');
      if (!btn) return;
      scopeSelect.value = btn.getAttribute('data-chip-scope');
      stateSelect.value = btn.getAttribute('data-chip-state');
      renderJobs();
    });
    clearBtn.addEventListener('click', function () {
      searchInput.value = '';
      scopeSelect.value = 'all';
      stateSelect.value = 'all';
      window.history.replaceState(null, '', window.location.pathname);
      renderJobs();
    });

    renderJobs();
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
        if (c.key === 'title') return '<td class="org-cell">' + esc(it.title) + sampleBadge(it) + '</td>';
        if (c.isDate) return '<td>' + fmtDate(it[c.key]) + '</td>';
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
      if (activeCat && activeCat !== 'all' && String(a.categorySlug || '').toLowerCase() !== activeCat.toLowerCase()) return false;
      if (q) return [a.title, a.shortDescription, a.tags, a.keywords].join(' ').toLowerCase().indexOf(q) !== -1;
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
                 sampleBadge(a) +
               '</div>' +
               '<h3 class="news-card-title"><a href="' + safeUrl(link) + '">' + esc(a.title) + '</a></h3>' +
               '<p class="news-card-excerpt">' + esc(a.shortDescription || '') + '</p>' +
               '<div class="news-card-meta">' +
                 '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span>' +
                 '<a class="section-link" href="' + safeUrl(link) + '">Read &rarr;</a>' +
               '</div>' +
             '</article>';
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', function () {
    var mode = document.body.getAttribute('data-page-type') || 'articles';
    var catSlug = document.body.getAttribute('data-category-slug') || '';

    window.DSLayout.initLayout().then(function (data) {
      if (mode === 'jobs') {
        initJobsDirectory(data);
        return;
      }
      var input = document.getElementById('ds-filter-input');
      var sel = document.getElementById('ds-filter-select');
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
      if (input) input.addEventListener('input', draw);
      if (sel) sel.addEventListener('change', draw);
      draw();
    });
  });
})();
