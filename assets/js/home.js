/**
 * Digital Suchna - Focused Homepage Controller
 * Rajasthan + Central Jobs, Yojanas, Admissions, YouTube Videos, and Promo Ads.
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;
  var statesApi = window.DSStates;

  var allJobs = [];
  var jobTab = 'all';

  function sampleBadge(it) {
    return it && it.isSample ? ' <span class="badge badge-demo">Sample</span>' : '';
  }

  function extractYouTubeId(url) {
    var s = String(url || '').trim();
    if (!s) return '';
    var m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  }

  function isRajasthanJob(j) {
    var st = String(j.state || '').toLowerCase();
    var cat = String(j.categorySlug || '').toLowerCase();
    return st.indexOf('rajasthan') !== -1 || cat.indexOf('rajasthan') !== -1;
  }

  function isCentralJob(j) {
    return statesApi ? statesApi.inferJobScope(j) === 'Central' : String(j.jobScope || '').toLowerCase() === 'central';
  }

  function bindHeroSearch() {
    var form = document.getElementById('ds-hero-search-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = (document.getElementById('hero-q').value || '').trim();
      var sc = (document.getElementById('hero-location').value || 'all');
      if (sc === 'site') {
        window.location.href = cfg.url('search.html' + (q ? '?q=' + encodeURIComponent(q) : ''));
        return;
      }
      var params = [];
      if (q) params.push('q=' + encodeURIComponent(q));
      if (sc === 'Rajasthan' || sc === 'Central') params.push('scope=' + encodeURIComponent(sc));
      window.location.href = cfg.url('jobs/' + (params.length ? '?' + params.join('&') : ''));
    });
  }

  function renderJobsList() {
    var box = document.getElementById('ds-jobs-list');
    var label = document.getElementById('jobs-showing-label');
    if (!box) return;

    var filtered = allJobs.filter(function (j) {
      if (jobTab === 'Rajasthan') return isRajasthanJob(j);
      if (jobTab === 'Central') return isCentralJob(j);
      return true;
    });

    if (label) label.textContent = filtered.length + (filtered.length === 1 ? ' job available' : ' jobs available');

    if (!filtered.length) {
      box.innerHTML = '<div class="state-box"><i class="fa-regular fa-folder-open"></i><p>No job notifications posted yet under this filter. Add verified updates in <strong>Admin Panel &rarr; Job Notifications</strong>.</p></div>';
      return;
    }

    box.innerHTML = filtered.slice(0, 10).map(function (j) {
      var link = cfg.articleUrl(j.slug, true);
      var rj = isRajasthanJob(j);
      var locBadge = rj
        ? '<span class="badge badge-state"><i class="fa-solid fa-location-dot"></i> Rajasthan</span>'
        : '<span class="badge badge-central"><i class="fa-solid fa-landmark"></i> Central • All India</span>';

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

  function renderVideos(videos) {
    var grid = document.getElementById('ds-videos-grid');
    if (!grid) return;
    var valid = (videos || []).filter(function (v) { return Boolean(extractYouTubeId(v.youtubeUrl)); });
    if (!valid.length) {
      grid.innerHTML = '<div class="panel state-box" style="grid-column:1/-1;padding:24px;"><i class="fa-brands fa-youtube" style="color:#dc2626;opacity:0.85;"></i><p style="margin:0;">No videos added yet. Paste any YouTube link in <strong>Admin Panel &rarr; YouTube Videos</strong> to display it here.</p></div>';
      return;
    }

    grid.innerHTML = valid.slice(0, 6).map(function (v) {
      var vid = extractYouTubeId(v.youtubeUrl);
      var thumb = 'https://img.youtube.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg';
      return '<article class="video-card">' +
               '<button type="button" class="video-thumb-btn" data-yt-id="' + esc(vid) + '" data-yt-title="' + esc(v.title) + '" aria-label="Play ' + esc(v.title) + '">' +
                 '<img src="' + thumb + '" alt="' + esc(v.title) + '" loading="lazy">' +
                 '<span class="video-play-icon"><span class="video-play-circle"><i class="fa-solid fa-play"></i></span></span>' +
               '</button>' +
               '<div class="video-card-body">' +
                 '<div><span class="badge badge-orange">' + esc(v.category || 'Video Guide') + '</span></div>' +
                 '<h3>' + esc(v.title) + '</h3>' +
                 (v.description ? '<p>' + esc(v.description) + '</p>' : '') +
               '</div>' +
             '</article>';
    }).join('');
  }

  function bindVideoModal() {
    var modal = document.getElementById('ds-video-modal');
    var frameWrap = document.getElementById('ds-video-frame-wrap');
    var titleEl = document.getElementById('ds-video-modal-title');
    var closeBtn = document.getElementById('ds-video-modal-close');
    var grid = document.getElementById('ds-videos-grid');
    if (!modal || !grid) return;

    function close() {
      modal.hidden = true;
      frameWrap.innerHTML = '';
    }

    grid.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-yt-id]');
      if (!btn) return;
      var id = btn.getAttribute('data-yt-id');
      titleEl.textContent = btn.getAttribute('data-yt-title') || 'Video Guide';
      frameWrap.innerHTML = '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
      modal.hidden = false;
    });

    closeBtn.addEventListener('click', close);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) close();
    });
  }

  function renderArticles(articles) {
    var el = document.getElementById('ds-news-grid');
    if (!el) return;
    if (!articles.length) {
      el.innerHTML = '<div class="panel state-box" style="grid-column:1/-1;"><i class="fa-regular fa-newspaper"></i><p>No additional articles published yet. Check out the featured Railway RRB Group D guide above!</p></div>';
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

  document.addEventListener('DOMContentLoaded', function () {
    bindHeroSearch();
    bindVideoModal();

    document.querySelectorAll('[data-job-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-job-tab]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        jobTab = btn.getAttribute('data-job-tab');
        renderJobsList();
      });
    });

    window.DSLayout.initLayout().then(function (data) {
      // Strictly show Rajasthan + Central jobs on this focused portal
      allJobs = (data.jobs || []).filter(function (j) {
        return isRajasthanJob(j) || isCentralJob(j);
      });
      var rjCount = allJobs.filter(isRajasthanJob).length;
      var centralCount = allJobs.filter(isCentralJob).length;

      var results = data.results || [];
      var admits = data.admitCards || [];
      var keys = data.answerKeys || [];
      var admissions = data.admissions || [];
      var articles = data.articles || [];
      var yojanas = articles.filter(function (a) {
        return String(a.categorySlug || '').toLowerCase().indexOf('scheme') !== -1 ||
               String(a.categorySlug || '').toLowerCase().indexOf('yojana') !== -1;
      });

      document.getElementById('stat-rajasthan-jobs').textContent = rjCount;
      document.getElementById('stat-central-jobs').textContent = centralCount;
      document.getElementById('stat-yojanas').textContent = yojanas.length || articles.length;
      document.getElementById('stat-admissions').textContent = admissions.length;
      document.getElementById('count-central-card').textContent = centralCount + (centralCount === 1 ? ' Job' : ' Jobs');
      document.getElementById('count-rajasthan-card').textContent = rjCount + (rjCount === 1 ? ' Job' : ' Jobs');

      renderJobsList();
      renderSimpleList('ds-results-list', results, 'results/', 'resultDate');
      renderSimpleList('ds-admits-list', admits, 'admit-cards/', 'releaseDate');
      renderSimpleList('ds-keys-list', keys, 'answer-keys/', 'releaseDate');
      renderSimpleList('ds-admissions-list', admissions, 'admissions/', 'releaseDate');

      var schemeEl = document.getElementById('ds-schemes-list');
      if (schemeEl) {
        var useList = yojanas.length ? yojanas : articles;
        schemeEl.innerHTML = useList.length
          ? useList.slice(0, 6).map(function (a) {
              return '<li><a class="update-item-link" href="' + safeUrl(cfg.articleUrl(a.slug, false)) + '">' +
                       '<span class="update-item-title"><i class="fa-solid fa-hand-holding-heart"></i><span>' + esc(a.title) + sampleBadge(a) + '</span></span>' +
                       '<span class="update-item-meta"><span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span></span>' +
                     '</a></li>';
            }).join('')
          : '<li class="update-item-link text-muted text-center">No yojanas published yet. Add schemes in Admin Panel &rarr; Add Article (Government Schemes).</li>';
      }

      renderVideos(data.videos || []);
      renderArticles(articles);
    });
  });
})();
