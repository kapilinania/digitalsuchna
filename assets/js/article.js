/**
 * Digital Suchna - Dynamic Article & Job Notification Reader
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var sanitizeHtml = window.DSSanitize.sanitizeHtml;
  var fmtDate = window.DSSanitize.formatDate;
  var cfg = window.DS_CONFIG;

  function nlToList(text) {
    if (!text) return '<p class="text-muted">Refer to official notification PDF.</p>';
    var lines = String(text).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length <= 1) return '<p style="margin:0;">' + esc(lines[0] || text) + '</p>';
    return '<ul style="margin:0;padding-left:1.2rem;">' + lines.map(function (l) {
      return '<li style="margin-bottom:4px;">' + esc(l.replace(/^\d+[\.)]\s*/, '')) + '</li>';
    }).join('') + '</ul>';
  }

  function renderSidebar(data) {
    var recentJobsEl = document.getElementById('ds-sidebar-jobs');
    var recentArtEl = document.getElementById('ds-sidebar-articles');
    if (recentJobsEl) {
      var jobs = (data.jobs || []).slice(0, 5);
      recentJobsEl.innerHTML = jobs.length
        ? jobs.map(function (j) {
            return '<li><a href="' + safeUrl(cfg.articleUrl(j.slug, true)) + '"><strong>' + esc(j.postName || j.recruitmentName) + '</strong></a><br><small class="text-muted">' + esc(j.organizationName) + '</small></li>';
          }).join('')
        : '<li class="text-muted">No recent jobs.</li>';
    }
    if (recentArtEl) {
      var arts = (data.articles || []).slice(0, 5);
      recentArtEl.innerHTML = arts.length
        ? arts.map(function (a) {
            return '<li><a href="' + safeUrl(cfg.articleUrl(a.slug, false)) + '">' + esc(a.title) + '</a></li>';
          }).join('')
        : '<li class="text-muted">No recent articles.</li>';
    }
  }

  function extractYouTubeId(url) {
    var m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  }

  function renderArticle(article, allAds) {
    var el = document.getElementById('ds-article-root');
    if (!article) {
      el.innerHTML = '<div class="state-box"><i class="fa-regular fa-file-lines"></i><h2>Article Not Found</h2><p>This article may have been moved, unpublished, or the link may be incorrect.</p><a class="btn btn-primary" href="' + cfg.url('') + '">Return Home</a></div>';
      return;
    }

    var canonical = cfg.canonicalArticleUrl(article.slug);
    window.DSSeo.applyPageSeo({
      title: article.seoTitle || (article.title + ' | Digital Suchna'),
      description: article.metaDescription || article.shortDescription || '',
      keywords: article.keywords || '',
      canonical: canonical,
      ogType: 'article',
      image: article.featuredImage || undefined
    });
    window.DSSeo.addArticleSchema(article);
    window.DSSeo.addBreadcrumbSchema([
      { name: 'Home', url: cfg.SITE_DOMAIN + '/' },
      { name: String(article.categorySlug || 'Updates').replace(/-/g, ' '), url: cfg.SITE_DOMAIN + '/news/' },
      { name: article.title, url: canonical }
    ]);

    var links = [];
    try {
      if (article.importantLinks) links = typeof article.importantLinks === 'string' ? JSON.parse(article.importantLinks) : article.importantLinks;
    } catch (e) { links = []; }

    var linksHtml = '';
    if (Array.isArray(links) && links.length) {
      linksHtml = '<h2>Important Links</h2><table class="links-table"><thead><tr><th>Link Description</th><th>Action</th></tr></thead><tbody>' +
        links.map(function (l) {
          var href = safeUrl(cfg.url(l.url));
          var isExt = /^https?:\/\//i.test(l.url);
          return '<tr><td>' + esc(l.label) + '</td><td><a class="btn btn-primary btn-sm" href="' + href + '"' + (isExt ? ' target="_blank" rel="noopener noreferrer"' : '') + '>Open Link <i class="fa-solid fa-arrow-right"></i></a></td></tr>';
        }).join('') +
        '</tbody></table>';
    }

    var tagsHtml = '';
    if (article.tags) {
      var tags = String(article.tags).split(',').map(function (t) { return t.trim(); }).filter(Boolean);
      if (tags.length) {
        tagsHtml = '<div class="tags-row">' + tags.map(function (t) {
          return '<a class="tag-chip" href="' + cfg.url('search.html?q=' + encodeURIComponent(t)) + '">#' + esc(t) + '</a>';
        }).join('') + '</div>';
      }
    }

    var bc = document.getElementById('ds-breadcrumb-current');
    if (bc) bc.textContent = article.title;

    var ytId = extractYouTubeId(article.youtubeUrl);
    var ytBlock = ytId
      ? '<div class="video-embed-wrap"><iframe src="https://www.youtube.com/embed/' + encodeURIComponent(ytId) + '?rel=0" title="' + esc(article.title) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>'
      : '';

    var shareUrlEnc = encodeURIComponent(canonical);
    var shareTitleEnc = encodeURIComponent(article.title);

    el.innerHTML =
      '<div class="d-flex align-center gap-2 flex-wrap">' +
        '<span class="badge badge-navy">' + esc(String(article.categorySlug || 'Update').replace(/-/g, ' ')) + '</span>' +
        (article.isBreaking === true || String(article.isBreaking).toLowerCase() === 'true' ? '<span class="badge badge-new">Breaking</span>' : '') +
        (article.isSample ? '<span class="badge badge-demo">Sample Template</span>' : '') +
      '</div>' +
      '<h1 class="article-title">' + esc(article.title) + '</h1>' +
      '<div class="article-meta-bar">' +
        '<span><i class="fa-regular fa-user"></i> ' + esc(article.author || 'Digital Suchna') + '</span>' +
        '<span><i class="fa-regular fa-calendar"></i> Published: ' + fmtDate(article.publishedAt) + '</span>' +
        '<span><i class="fa-solid fa-rotate"></i> Updated: ' + fmtDate(article.updatedAt || article.publishedAt) + '</span>' +
      '</div>' +
      '<div class="promo-ad-zone" id="ds-ad-blog-top" style="margin:0 0 18px;" hidden></div>' +
      (article.featuredImage ? '<img class="article-featured-img" src="' + safeUrl(article.featuredImage) + '" alt="' + esc(article.title) + '" loading="eager">' : '') +
      (article.shortDescription ? '<div class="article-summary-box"><strong>Quick Summary:</strong> ' + esc(article.shortDescription) + '</div>' : '') +
      ytBlock +
      '<div class="article-content">' + sanitizeHtml(article.contentHtml || '') +
        '<div class="promo-ad-zone" id="ds-ad-blog-mid" style="margin:18px 0;" hidden></div>' +
        linksHtml +
      '</div>' +
      '<div class="promo-ad-zone" id="ds-ad-blog-bottom" style="margin:18px 0;" hidden></div>' +
      '<div class="share-bar">' +
        '<strong><i class="fa-solid fa-share-nodes"></i> Share:</strong>' +
        '<a class="share-btn wa" href="https://wa.me/?text=' + shareTitleEnc + '%20-%20' + shareUrlEnc + '" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>' +
        '<a class="share-btn tg" href="https://t.me/share/url?url=' + shareUrlEnc + '&amp;text=' + shareTitleEnc + '" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-telegram"></i> Telegram</a>' +
        '<button type="button" class="share-btn" id="btn-dyn-copy-link"><i class="fa-regular fa-copy"></i> Copy Link</button>' +
      '</div>' +
      '<div class="author-box">' +
        '<img src="' + cfg.url('assets/logo/logo.webp') + '" alt="Digital Suchna">' +
        '<div><h4>' + esc(article.author || 'Digital Suchna Editorial Team') + '</h4><p>Verified Rajasthan &amp; Central jobs, Yojanas, admissions, and student guides.</p></div>' +
      '</div>' +
      '<div class="disclaimer-box"><i class="fa-solid fa-triangle-exclamation"></i> <strong>Official Source Note:</strong> Always verify information, dates, and instructions on the official government or institution website before taking action.</div>' +
      tagsHtml;

    var copyBtn = document.getElementById('btn-dyn-copy-link');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        navigator.clipboard.writeText(window.location.href).then(function () {
          copyBtn.innerHTML = '<i class="fa-solid fa-check"></i> Copied!';
          setTimeout(function () { copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy Link'; }, 2000);
        }).catch(function () {});
      });
    }

    if (window.DSLayout && window.DSLayout.renderPromoAds) {
      var ads = allAds || [];
      window.DSLayout.renderPromoAds(ads, document.getElementById('ds-ad-blog-top'), 'Blog - Top (After Title)', article.categorySlug);
      window.DSLayout.renderPromoAds(ads, document.getElementById('ds-ad-blog-mid'), 'Blog - Middle (Inside Content)', article.categorySlug);
      window.DSLayout.renderPromoAds(ads, document.getElementById('ds-ad-blog-bottom'), 'Blog - Bottom (After Content)', article.categorySlug);
      document.querySelectorAll('[data-promo-placement="Blog - Sidebar"]').forEach(function (sb) {
        window.DSLayout.renderPromoAds(ads, sb, 'Blog - Sidebar', article.categorySlug);
      });
    }
  }

  function renderJob(job) {
    var el = document.getElementById('ds-article-root');
    if (!job) {
      el.innerHTML = '<div class="state-box"><i class="fa-regular fa-file-lines"></i><h2>Job Notification Not Found</h2><p>This recruitment notice may have been removed or unpublished.</p><a class="btn btn-primary" href="' + cfg.url('jobs/') + '">Browse Latest Jobs</a></div>';
      return;
    }

    var canonical = cfg.canonicalArticleUrl(job.slug);
    window.DSSeo.applyPageSeo({
      title: (job.recruitmentName || job.postName) + ' | Digital Suchna',
      description: job.organizationName + ' – ' + (job.postName || '') + '. Total Vacancies: ' + (job.totalVacancies || 'Refer Notice') + '. Last Date: ' + (job.applicationLastDate || 'Refer Notice'),
      canonical: canonical,
      ogType: 'article'
    });
    window.DSSeo.addJobPostingSchema(job);
    window.DSSeo.addBreadcrumbSchema([
      { name: 'Home', url: cfg.SITE_DOMAIN + '/' },
      { name: 'Latest Jobs', url: cfg.SITE_DOMAIN + '/jobs/' },
      { name: job.recruitmentName || job.postName, url: canonical }
    ]);

    var bc = document.getElementById('ds-breadcrumb-current');
    if (bc) bc.textContent = job.recruitmentName || job.postName;

    var ctaButtons = [];
    if (job.applyOnlineUrl) {
      ctaButtons.push('<a class="btn btn-primary" href="' + safeUrl(job.applyOnlineUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-paper-plane"></i> Apply Online</a>');
    }
    if (job.notificationPdfUrl) {
      ctaButtons.push('<a class="btn btn-navy" href="' + safeUrl(job.notificationPdfUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-file-pdf"></i> Download Notification PDF</a>');
    }
    if (job.officialWebsiteUrl) {
      ctaButtons.push('<a class="btn btn-outline" href="' + safeUrl(job.officialWebsiteUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-globe"></i> Official Website</a>');
    }

    el.innerHTML =
      '<div class="d-flex align-center gap-2 flex-wrap">' +
        '<span class="badge badge-orange">Recruitment Notification</span>' +
        (job.categorySlug ? '<span class="badge badge-navy">' + esc(String(job.categorySlug).replace(/-/g, ' ')) + '</span>' : '') +
        (job.isSample ? '<span class="badge badge-demo">Sample Template</span>' : '') +
      '</div>' +
      '<h1 class="article-title">' + esc(job.recruitmentName || job.postName) + '</h1>' +
      '<div class="article-meta-bar">' +
        '<span><i class="fa-solid fa-building-columns"></i> ' + esc(job.organizationName) + '</span>' +
        '<span><i class="fa-regular fa-calendar"></i> Published: ' + fmtDate(job.publishedAt) + '</span>' +
        '<span><i class="fa-solid fa-rotate"></i> Updated: ' + fmtDate(job.updatedAt || job.publishedAt) + '</span>' +
      '</div>' +
      (ctaButtons.length ? '<div class="job-cta-bar">' + ctaButtons.join('') + '</div>' : '') +
      '<div class="table-responsive mb-3"><table class="ds-table" style="border:1px solid var(--ds-border-strong);">' +
        '<tbody>' +
          '<tr><th style="width:32%;">Organization Name</th><td class="org-cell">' + esc(job.organizationName) + '</td></tr>' +
          '<tr><th>Post Name</th><td>' + esc(job.postName || '—') + '</td></tr>' +
          '<tr><th>Total Vacancies</th><td><span class="vacancy-pill">' + esc(job.totalVacancies || 'Refer Official Notice') + '</span></td></tr>' +
          '<tr><th>Application Start Date</th><td>' + fmtDate(job.applicationStartDate) + '</td></tr>' +
          '<tr><th>Application Last Date</th><td class="date-cell">' + fmtDate(job.applicationLastDate) + '</td></tr>' +
          '<tr><th>Educational Qualification</th><td>' + esc(job.qualification || 'Refer Official Notice') + '</td></tr>' +
          '<tr><th>Salary / Pay Scale</th><td>' + esc(job.salary || 'As per official department rules') + '</td></tr>' +
        '</tbody>' +
      '</table></div>' +
      '<div class="job-quick-grid">' +
        '<div class="job-info-card"><h3><i class="fa-regular fa-calendar-days"></i> Important Dates</h3><div class="job-info-body">' + nlToList(job.importantDates) + '</div></div>' +
        '<div class="job-info-card"><h3><i class="fa-solid fa-indian-rupee-sign"></i> Application Fee</h3><div class="job-info-body">' + nlToList(job.applicationFee) + '</div></div>' +
        '<div class="job-info-card"><h3><i class="fa-solid fa-user-clock"></i> Age Limit</h3><div class="job-info-body">' + nlToList(job.ageLimit) + '</div></div>' +
        '<div class="job-info-card"><h3><i class="fa-solid fa-list-check"></i> Selection Process</h3><div class="job-info-body">' + nlToList(job.selectionProcess) + '</div></div>' +
      '</div>' +
      '<div class="article-content">' +
        '<h2>Vacancy Details</h2><p>' + esc(job.vacancyDetails || 'Check official PDF notification for category-wise vacancy details.') + '</p>' +
        '<h2>Required Documents</h2>' + nlToList(job.requiredDocuments) +
        '<h2>How to Apply Online</h2>' + nlToList(job.howToApply) +
        '<h2>Important Links</h2>' +
        '<table class="links-table"><thead><tr><th>Link Name</th><th>Click Here</th></tr></thead><tbody>' +
          '<tr><td>Apply Online</td><td>' + (job.applyOnlineUrl ? '<a class="btn btn-primary btn-sm" href="' + safeUrl(job.applyOnlineUrl) + '" target="_blank" rel="noopener noreferrer">Apply Now</a>' : '<span class="text-muted">Update in Admin</span>') + '</td></tr>' +
          '<tr><td>Official Notification PDF</td><td>' + (job.notificationPdfUrl ? '<a class="btn btn-navy btn-sm" href="' + safeUrl(job.notificationPdfUrl) + '" target="_blank" rel="noopener noreferrer">Download PDF</a>' : '<span class="text-muted">Update in Admin</span>') + '</td></tr>' +
          '<tr><td>Official Website</td><td>' + (job.officialWebsiteUrl ? '<a class="btn btn-outline btn-sm" href="' + safeUrl(job.officialWebsiteUrl) + '" target="_blank" rel="noopener noreferrer">Visit Portal</a>' : '<span class="text-muted">Update in Admin</span>') + '</td></tr>' +
        '</tbody></table>' +
      '</div>' +
      (job.importantInstructions ? '<div class="info-box"><strong><i class="fa-solid fa-circle-info"></i> Important Instructions:</strong> ' + esc(job.importantInstructions) + '</div>' : '') +
      '<div class="disclaimer-box"><i class="fa-solid fa-triangle-exclamation"></i> <strong>Source Verification:</strong> Digital Suchna does not guarantee completeness of third-party notices. Verify eligibility, fee, and deadline directly from the official notification PDF linked above.</div>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var mode = document.body.getAttribute('data-reader-type') || 'article';
    var params = new URLSearchParams(window.location.search);
    var slug = (params.get('slug') || '').trim();

    window.DSLayout.initLayout().then(function (data) {
      renderSidebar(data);
      if (!slug) {
        if (mode === 'job') renderJob(null); else renderArticle(null);
        return;
      }
      if (mode === 'job') {
        var localJob = (data.jobs || []).find(function (j) { return j.slug === slug; });
        if (localJob) { renderJob(localJob); return; }
        window.DSApi.fetchJobBySlug(slug).then(function (r) { renderJob(r.job); });
      } else {
        var localArt = (data.articles || []).find(function (a) { return a.slug === slug; });
        if (localArt) { renderArticle(localArt, data.advertisements); return; }
        window.DSApi.fetchArticleBySlug(slug).then(function (r) { renderArticle(r.article, data.advertisements); });
      }
    });
  });
})();
