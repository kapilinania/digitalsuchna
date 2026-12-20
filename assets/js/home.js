/**
 * Digital Suchna - Homepage Controller
 * Renders Hero Stats, Highlight Strip, Important Categories, Latest Jobs Table,
 * Results / Admit Cards / Answer Keys columns, Admissions, and Important Updates.
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;

  function sampleBadge(item) {
    return item && item.isSample ? ' <span class="badge badge-demo">Sample</span>' : '';
  }

  function renderHighlights(jobs, articles, results, admitCards) {
    var el = document.getElementById('ds-highlights');
    if (!el) return;
    var items = [];
    jobs.slice(0, 3).forEach(function (j) {
      items.push({ title: j.recruitmentName || j.postName, url: cfg.articleUrl(j.slug, true), icon: 'fa-briefcase' });
    });
    results.slice(0, 2).forEach(function (r) {
      items.push({ title: r.title, url: cfg.url('results/'), icon: 'fa-square-poll-vertical' });
    });
    admitCards.slice(0, 1).forEach(function (a) {
      items.push({ title: a.title, url: cfg.url('admit-cards/'), icon: 'fa-id-card' });
    });
    articles.slice(0, 2).forEach(function (a) {
      items.push({ title: a.title, url: cfg.articleUrl(a.slug, false), icon: 'fa-newspaper' });
    });

    var palette = ['c-navy', 'c-orange', 'c-teal', 'c-indigo', 'c-crimson', 'c-amber', 'c-slate', 'c-green'];
    if (!items.length) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = items.slice(0, 8).map(function (it, i) {
      return '<a class="highlight-pill ' + palette[i % palette.length] + '" href="' + safeUrl(it.url) + '">' +
               '<span class="highlight-pill-title">' + esc(it.title) + '</span>' +
               '<i class="fa-solid ' + esc(it.icon) + '"></i>' +
             '</a>';
    }).join('');
  }

  function renderCategories(categories, data) {
    var el = document.getElementById('ds-categories-grid');
    if (!el) return;
    var counts = {
      'latest-jobs': data.jobs.length,
      'government-jobs': data.jobs.length,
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
    });
    if (!shown.length) shown = categories.slice(0, 8);

    el.innerHTML = shown.slice(0, 8).map(function (c) {
      var target = c.pageUrl ? cfg.url(c.pageUrl) : cfg.url('news/?category=' + encodeURIComponent(c.slug));
      var cnt = counts[c.slug];
      if (cnt === undefined) {
        cnt = data.articles.filter(function (a) { return a.categorySlug === c.slug; }).length;
      }
      return '<a class="category-card" href="' + safeUrl(target) + '">' +
               '<span class="category-icon"><i class="fa-solid ' + esc(c.icon || 'fa-folder') + '"></i></span>' +
               '<span class="category-card-body">' +
                 '<span class="category-card-title" style="display:block;">' + esc(c.name) + '</span>' +
                 '<span class="category-card-desc" style="display:block;">' + esc(c.description || 'View latest updates and notifications.') + '</span>' +
                 '<span class="category-card-count">' + cnt + (cnt === 1 ? ' Update' : ' Updates') + '</span>' +
               '</span>' +
             '</a>';
    }).join('');
  }

  function renderJobsTable(jobs) {
    var tbody = document.getElementById('ds-jobs-tbody');
    if (!tbody) return;
    if (!jobs.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:26px;">No job notifications published yet. Add verified recruitments from the Admin Panel.</td></tr>';
      return;
    }
    tbody.innerHTML = jobs.slice(0, 10).map(function (j) {
      var link = cfg.articleUrl(j.slug, true);
      var newTag = (String(j.isBreaking).toLowerCase() === 'true' || j.isBreaking === true)
        ? ' <span class="badge badge-new">New</span>' : '';
      return '<tr>' +
               '<td class="org-cell">' + esc(j.organizationName) + sampleBadge(j) + '</td>' +
               '<td><a class="post-title-link" href="' + safeUrl(link) + '">' + esc(j.postName || j.recruitmentName) + '</a>' + newTag + '</td>' +
               '<td><span class="vacancy-pill">' + esc(j.totalVacancies || '—') + '</span></td>' +
               '<td>' + esc(j.qualification || 'Refer Notice') + '</td>' +
               '<td class="date-cell">' + fmtDate(j.applicationLastDate) + '</td>' +
               '<td><a class="btn btn-primary btn-sm" href="' + safeUrl(link) + '">Details <i class="fa-solid fa-arrow-right"></i></a></td>' +
             '</tr>';
    }).join('');
  }

  function renderSimpleList(containerId, items, urlPath, dateKey, iconClass) {
    var el = document.getElementById(containerId);
    if (!el) return;
    if (!items.length) {
      el.innerHTML = '<li class="text-muted text-center" style="padding:22px 14px;">No updates published yet.</li>';
      return;
    }
    el.innerHTML = items.slice(0, 8).map(function (it) {
      var target = it.officialUrl ? safeUrl(it.officialUrl) : cfg.url(urlPath);
      var targetAttr = it.officialUrl ? ' target="_blank" rel="noopener noreferrer"' : '';
      return '<li>' +
               '<a class="update-item-link" href="' + target + '"' + targetAttr + '>' +
                 '<span class="update-item-title"><i class="fa-solid ' + esc(iconClass) + '"></i><span>' + esc(it.title) + sampleBadge(it) + '</span></span>' +
                 '<span class="update-item-meta">' +
                   (it.organization ? '<span><i class="fa-regular fa-building"></i> ' + esc(it.organization) + '</span>' : '') +
                   '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(it[dateKey] || it.createdAt) + '</span>' +
                 '</span>' +
               '</a>' +
             '</li>';
    }).join('');
  }

  function renderUpdates(articles) {
    var el = document.getElementById('ds-news-grid');
    if (!el) return;
    if (!articles.length) {
      el.innerHTML = '<div class="panel state-box" style="grid-column:1/-1;"><i class="fa-regular fa-newspaper"></i><p>No articles published yet.</p></div>';
      return;
    }
    el.innerHTML = articles.slice(0, 6).map(function (a) {
      var link = cfg.articleUrl(a.slug, false);
      var catLabel = String(a.categorySlug || 'Update').replace(/-/g, ' ');
      return '<article class="news-card">' +
               '<div class="d-flex align-center gap-2 flex-wrap">' +
                 '<span class="badge badge-navy">' + esc(catLabel) + '</span>' +
                 (a.isBreaking === true || String(a.isBreaking).toLowerCase() === 'true' ? '<span class="badge badge-new">Breaking</span>' : '') +
                 (a.isSample ? '<span class="badge badge-demo">Sample</span>' : '') +
               '</div>' +
               '<h3 class="news-card-title"><a href="' + safeUrl(link) + '">' + esc(a.title) + '</a></h3>' +
               '<p class="news-card-excerpt">' + esc(a.shortDescription || '') + '</p>' +
               '<div class="news-card-meta">' +
                 '<span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span>' +
                 '<a class="section-link" href="' + safeUrl(link) + '">Read More <i class="fa-solid fa-arrow-right"></i></a>' +
               '</div>' +
             '</article>';
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSLayout.initLayout().then(function (data) {
      if (window.DSSeo && data.settings) {
        window.DSSeo.applyPageSeo({
          title: data.settings.seoDefaultTitle || 'Digital Suchna – Government Jobs, Results, Admit Cards & Education Updates',
          description: data.settings.seoDefaultDescription || 'Fast, verified updates on Indian Government Jobs, Results, Admit Cards, Answer Keys, Admissions, Syllabus & Schemes.',
          canonical: cfg.SITE_DOMAIN + '/'
        });
      }

      var jobs = data.jobs || [];
      var results = data.results || [];
      var admits = data.admitCards || [];
      var keys = data.answerKeys || [];
      var admissions = data.admissions || [];
      var articles = data.articles || [];
      var categories = data.categories || [];

      // Hero quick stat counters
      var sJobs = document.getElementById('stat-jobs');
      var sRes = document.getElementById('stat-results');
      var sAdm = document.getElementById('stat-admits');
      var sArt = document.getElementById('stat-articles');
      if (sJobs) sJobs.textContent = jobs.length;
      if (sRes) sRes.textContent = results.length;
      if (sAdm) sAdm.textContent = admits.length;
      if (sArt) sArt.textContent = articles.length;

      renderHighlights(jobs, articles, results, admits);
      renderCategories(categories, data);
      renderJobsTable(jobs);
      renderSimpleList('ds-results-list', results, 'results/', 'resultDate', 'fa-chevron-right');
      renderSimpleList('ds-admits-list', admits, 'admit-cards/', 'releaseDate', 'fa-chevron-right');
      renderSimpleList('ds-keys-list', keys, 'answer-keys/', 'releaseDate', 'fa-chevron-right');
      renderSimpleList('ds-admissions-list', admissions, 'admissions/', 'releaseDate', 'fa-chevron-right');

      // Important notifications / schemes column
      var importantArticles = articles.filter(function (a) {
        return a.isBreaking === true || String(a.isBreaking).toLowerCase() === 'true' ||
               a.categorySlug === 'important-notifications' || a.categorySlug === 'government-schemes';
      });
      var schemeListEl = document.getElementById('ds-schemes-list');
      if (schemeListEl) {
        var listData = importantArticles.length ? importantArticles : articles;
        if (!listData.length) {
          schemeListEl.innerHTML = '<li class="text-muted text-center" style="padding:22px 14px;">No important updates yet.</li>';
        } else {
          schemeListEl.innerHTML = listData.slice(0, 6).map(function (a) {
            return '<li><a class="update-item-link" href="' + safeUrl(cfg.articleUrl(a.slug, false)) + '">' +
                     '<span class="update-item-title"><i class="fa-solid fa-bell"></i><span>' + esc(a.title) + sampleBadge(a) + '</span></span>' +
                     '<span class="update-item-meta"><span><i class="fa-regular fa-calendar"></i> ' + fmtDate(a.publishedAt) + '</span></span>' +
                   '</a></li>';
          }).join('');
        }
      }

      renderUpdates(articles);
    });
  });
})();
