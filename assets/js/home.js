/**
 * Digital Suchna - Clean Homepage Controller
 * Powers: Unified Central/State Search, All-India 36 State/UT Live Count Grid,
 * Filterable Job Rows (Desktop Table / Mobile Card Stack), and Portal Feeds.
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;
  var statesApi = window.DSStates;

  var allJobs = [];
  var counts = { total: 0, central: 0, stateTotal: 0, activeStates: 0, byState: {} };
  var stateTab = 'popular';
  var jobTab = 'all';

  function sampleBadge(it) {
    return it && it.isSample ? ' <span class="badge badge-demo">Sample</span>' : '';
  }

  function populateHeroStatesDropdown() {
    var grp = document.getElementById('hero-states-optgroup');
    if (!grp || !statesApi) return;
    var sorted = statesApi.STATES.slice().sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
    grp.innerHTML = sorted.map(function (s) {
      var c = counts.byState[s.name] || 0;
      return '<option value="state:' + esc(s.slug) + '">' + esc(s.name) + ' (' + c + ')</option>';
    }).join('');
  }

  function bindHeroSearch() {
    var form = document.getElementById('ds-hero-search-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = (document.getElementById('hero-q').value || '').trim();
      var loc = (document.getElementById('hero-location').value || 'all');
      var params = [];
      if (q) params.push('q=' + encodeURIComponent(q));
      if (loc === 'central') {
        params.push('scope=Central');
      } else if (loc.indexOf('state:') === 0) {
        params.push('state=' + encodeURIComponent(loc.slice(6)));
      }
      window.location.href = cfg.url('jobs/' + (params.length ? '?' + params.join('&') : ''));
    });
  }

  function renderStatesGrid() {
    var grid = document.getElementById('ds-states-grid');
    var toggleBtn = document.getElementById('btn-toggle-all-states');
    if (!grid || !statesApi) return;

    var q = ((document.getElementById('state-quick-search') || {}).value || '').trim().toLowerCase();
    var list = statesApi.STATES.slice();

    if (q) {
      list = list.filter(function (s) {
        return s.name.toLowerCase().indexOf(q) !== -1 || s.code.toLowerCase().indexOf(q) !== -1;
      });
    } else if (stateTab === 'active') {
      list = list.filter(function (s) { return (counts.byState[s.name] || 0) > 0; });
    } else if (stateTab === 'popular') {
      list = list.filter(function (s) { return s.popular || (counts.byState[s.name] || 0) > 0; });
    }

    // Show states with active jobs first
    list.sort(function (a, b) {
      var ca = counts.byState[a.name] || 0;
      var cb = counts.byState[b.name] || 0;
      if (ca !== cb) return cb - ca;
      return a.name.localeCompare(b.name);
    });

    if (!list.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:22px;">No matching states found. Try clearing the filter.</div>';
    } else {
      grid.innerHTML = list.map(function (s) {
        var c = counts.byState[s.name] || 0;
        var label = c === 1 ? '1 job' : c + ' jobs';
        return '<a class="state-tile ' + (c > 0 ? 'has-jobs' : '') + '" href="' + cfg.url('jobs/?state=' + encodeURIComponent(s.slug)) + '">' +
                 '<span class="state-tile-left">' +
                   '<span class="state-code">' + esc(s.code) + '</span>' +
                   '<span class="state-name">' + esc(s.name) + '</span>' +
                 '</span>' +
                 '<span class="state-count">' + label + '</span>' +
               '</a>';
      }).join('');
    }

    if (toggleBtn) {
      if (q || stateTab === 'active') {
        toggleBtn.hidden = true;
      } else {
        toggleBtn.hidden = false;
        toggleBtn.innerHTML = stateTab === 'all'
          ? '<i class="fa-solid fa-chevron-up"></i> Show Fewer States'
          : '<i class="fa-solid fa-chevron-down"></i> Show All 28 States &amp; 8 UTs';
      }
    }
  }

  function renderJobsList() {
    var box = document.getElementById('ds-jobs-list');
    var label = document.getElementById('jobs-showing-label');
    if (!box) return;

    var filtered = allJobs.filter(function (j) {
      if (jobTab === 'all') return true;
      return statesApi.inferJobScope(j) === jobTab;
    });

    if (label) label.textContent = filtered.length + (filtered.length === 1 ? ' job available' : ' jobs available');

    if (!filtered.length) {
      box.innerHTML = '<div class="state-box"><i class="fa-regular fa-folder-open"></i><p>No job notifications found under this filter yet.</p></div>';
      return;
    }

    box.innerHTML = filtered.slice(0, 8).map(function (j) {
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

  function renderSimpleList(containerId, items, urlPath, dateKey) {
    var el = document.getElementById(containerId);
    if (!el) return;
    if (!items.length) {
      el.innerHTML = '<li class="update-item-link text-muted text-center">No updates published yet.</li>';
      return;
    }
    el.innerHTML = items.slice(0, 6).map(function (it) {
      var target = it.officialUrl ? safeUrl(it.officialUrl) : cfg.url(urlPath);
      var ext = it.officialUrl ? ' target="_blank" rel="noopener noreferrer"' : '';
      return '<li>' +
               '<a class="update-item-link" href="' + target + '"' + ext + '>' +
                 '<span class="update-item-title"><i class="fa-solid fa-chevron-right"></i><span>' + esc(it.title) + sampleBadge(it) + '</span></span>' +
                 '<span class="update-item-meta">' +
                   (it.organization ? '<span>' + esc(it.organization) + '</span>' : '') +
                   '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(it[dateKey] || it.createdAt) + '</span>' +
                 '</span>' +
               '</a>' +
             '</li>';
    }).join('');
  }

  function renderCategories(categories, data) {
    var el = document.getElementById('ds-categories-grid');
    if (!el) return;
    var mapCounts = {
      'latest-jobs': data.jobs.length,
      'results': data.results.length,
      'admit-cards': data.admitCards.length,
      'answer-keys': data.answerKeys.length,
      'admissions': data.admissions.length,
      'syllabus': data.articles.filter(function (a) { return a.categorySlug === 'syllabus'; }).length,
      'government-schemes': data.articles.filter(function (a) { return a.categorySlug === 'government-schemes'; }).length,
      'education-news': data.articles.filter(function (a) { return a.categorySlug === 'education-news'; }).length
    };
    var shown = categories.filter(function (c) {
      return c.showOnHome !== false && String(c.showOnHome).toLowerCase() !== 'false';
    }).slice(0, 8);

    el.innerHTML = shown.map(function (c) {
      var target = c.pageUrl ? cfg.url(c.pageUrl) : cfg.url('news/?category=' + encodeURIComponent(c.slug));
      var cnt = mapCounts[c.slug] !== undefined
        ? mapCounts[c.slug]
        : data.articles.filter(function (a) { return a.categorySlug === c.slug; }).length;
      return '<a class="category-card" href="' + safeUrl(target) + '">' +
               '<span class="category-icon"><i class="fa-solid ' + esc(c.icon || 'fa-folder') + '"></i></span>' +
               '<span>' +
                 '<span class="category-card-title">' + esc(c.name) + '</span>' +
                 '<span class="category-card-count">' + cnt + (cnt === 1 ? ' Update' : ' Updates') + '</span>' +
               '</span>' +
             '</a>';
    }).join('');
  }

  function renderArticles(articles) {
    var el = document.getElementById('ds-news-grid');
    if (!el) return;
    if (!articles.length) {
      el.innerHTML = '<div class="panel state-box" style="grid-column:1/-1;"><i class="fa-regular fa-newspaper"></i><p>No articles published yet.</p></div>';
      return;
    }
    el.innerHTML = articles.slice(0, 6).map(function (a) {
      var link = cfg.articleUrl(a.slug, false);
      return '<article class="news-card">' +
               '<div class="d-flex align-center gap-2 flex-wrap">' +
                 '<span class="badge badge-navy">' + esc(String(a.categorySlug || 'Update').replace(/-/g, ' ')) + '</span>' +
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

  function bindTabs() {
    document.querySelectorAll('[data-state-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-state-tab]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        stateTab = btn.getAttribute('data-state-tab');
        renderStatesGrid();
      });
    });

    var stateSearch = document.getElementById('state-quick-search');
    if (stateSearch) stateSearch.addEventListener('input', renderStatesGrid);

    var expandBtn = document.getElementById('btn-toggle-all-states');
    if (expandBtn) {
      expandBtn.addEventListener('click', function () {
        stateTab = stateTab === 'all' ? 'popular' : 'all';
        document.querySelectorAll('[data-state-tab]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-state-tab') === stateTab);
        });
        renderStatesGrid();
      });
    }

    document.querySelectorAll('[data-job-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-job-tab]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        jobTab = btn.getAttribute('data-job-tab');
        renderJobsList();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindHeroSearch();
    bindTabs();

    window.DSLayout.initLayout().then(function (data) {
      allJobs = data.jobs || [];
      counts = statesApi.computeCounts(allJobs);

      var results = data.results || [];
      var admits = data.admitCards || [];
      var keys = data.answerKeys || [];
      var admissions = data.admissions || [];
      var articles = data.articles || [];
      var categories = data.categories || [];

      if (window.DSSeo && data.settings) {
        window.DSSeo.applyPageSeo({
          title: data.settings.seoDefaultTitle || 'Digital Suchna – Central & State Government Jobs Portal',
          description: data.settings.seoDefaultDescription || 'Search Central & State-wise government jobs across India with live counts, results, admit cards, and schemes.',
          canonical: cfg.SITE_DOMAIN + '/'
        });
      }

      // Live Counters
      document.getElementById('stat-total-jobs').textContent = counts.total;
      document.getElementById('stat-central-jobs').textContent = counts.central;
      document.getElementById('stat-active-states').textContent = counts.activeStates;
      document.getElementById('stat-results-admits').textContent = results.length + admits.length;
      document.getElementById('count-central-card').textContent = counts.central + (counts.central === 1 ? ' Job' : ' Jobs');
      document.getElementById('count-state-card').textContent = counts.stateTotal + (counts.stateTotal === 1 ? ' Job' : ' Jobs');

      populateHeroStatesDropdown();
      renderStatesGrid();
      renderJobsList();
      renderSimpleList('ds-results-list', results, 'results/', 'resultDate');
      renderSimpleList('ds-admits-list', admits, 'admit-cards/', 'releaseDate');
      renderSimpleList('ds-keys-list', keys, 'answer-keys/', 'releaseDate');
      renderSimpleList('ds-admissions-list', admissions, 'admissions/', 'releaseDate');

      var importantAlerts = articles.filter(function (a) {
        return a.categorySlug === 'government-schemes' || a.categorySlug === 'important-notifications' || a.isBreaking === true || String(a.isBreaking).toLowerCase() === 'true';
      });
      var schemeEl = document.getElementById('ds-schemes-list');
      if (schemeEl) {
        var useList = importantAlerts.length ? importantAlerts : articles;
        schemeEl.innerHTML = useList.length
          ? useList.slice(0, 6).map(function (a) {
              return '<li><a class="update-item-link" href="' + safeUrl(cfg.articleUrl(a.slug, false)) + '">' +
                       '<span class="update-item-title"><i class="fa-solid fa-bell"></i><span>' + esc(a.title) + sampleBadge(a) + '</span></span>' +
                       '<span class="update-item-meta"><span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span></span>' +
                     '</a></li>';
            }).join('')
          : '<li class="update-item-link text-muted text-center">No alerts published yet.</li>';
      }

      renderCategories(categories, data);
      renderArticles(articles);
    });
  });
})();
