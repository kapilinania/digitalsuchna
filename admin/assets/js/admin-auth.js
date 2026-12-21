/**
 * Digital Suchna - Admin Auth Guard & Static SEO HTML Exporter
 */
(function (window) {
  'use strict';

  var api = window.DSAdminApi;
  var esc = window.DSSanitize.escapeHtml;
  var sanitizeHtml = window.DSSanitize.sanitizeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var fmtDate = window.DSSanitize.formatDate;

  function requireAuth(onReady) {
    if (!api.isConfigured()) {
      var banner = document.getElementById('admin-config-warning');
      if (banner) banner.hidden = false;
      onReady({ unconfigured: true, user: { displayName: 'Setup Required', username: 'setup' } });
      return;
    }

    var token = api.getToken();
    if (!token) {
      window.location.replace('index.html');
      return;
    }

    api.call('me', {})
      .then(function (data) {
        var chip = document.getElementById('admin-user-chip');
        if (chip && data.user) {
          chip.innerHTML = '<i class="fa-solid fa-user-shield"></i> ' + esc(data.user.displayName || data.user.username);
        }
        onReady({ unconfigured: false, user: data.user });
      })
      .catch(function () {
        api.clearSession();
        window.location.replace('index.html?expired=1');
      });
  }

  function logout() {
    if (!api.isConfigured() || !api.getToken()) {
      api.clearSession();
      window.location.href = 'index.html';
      return;
    }
    api.call('logout', {}, { skipAuthRedirect: true })
      .finally(function () {
        api.clearSession();
        window.location.href = 'index.html';
      });
  }

  function downloadFile(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType || 'text/html;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function generateStaticArticleHtml(article) {
    var canonical = 'https://digitalsuchna.com/' + article.slug + '/';
    var title = article.seoTitle || (article.title + ' | Digital Suchna');
    var desc = article.metaDescription || article.shortDescription || '';
    var jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title,
      description: desc,
      datePublished: article.publishedAt || '',
      dateModified: article.updatedAt || article.publishedAt || '',
      author: { '@type': 'Organization', name: article.author || 'Digital Suchna' },
      publisher: { '@type': 'Organization', name: 'Digital Suchna', logo: { '@type': 'ImageObject', url: 'https://digitalsuchna.com/assets/logo/logo.png', width: 512, height: 512 } },
      image: article.featuredImage || 'https://digitalsuchna.com/assets/images/og-image.png',
      mainEntityOfPage: canonical
    });

    var links = [];
    try { links = typeof article.importantLinks === 'string' ? JSON.parse(article.importantLinks || '[]') : (article.importantLinks || []); } catch (e) {}
    var linksBlock = links.length
      ? '<h2>Important Links</h2><table class="links-table"><thead><tr><th>Link Name</th><th>Action</th></tr></thead><tbody>' +
        links.map(function (l) {
          return '<tr><td>' + esc(l.label) + '</td><td><a class="btn btn-primary btn-sm" href="' + safeUrl(l.url) + '" target="_blank" rel="noopener noreferrer">Open Link</a></td></tr>';
        }).join('') + '</tbody></table>'
      : '';

    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n' +
      '  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
      '  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NHX3PFTJ"></script>\n' +
      '  <script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag("js", new Date());</script>\n' +
      '  <title>' + esc(title) + '</title>\n' +
      '  <meta name="description" content="' + esc(desc) + '">\n' +
      (article.keywords ? '  <meta name="keywords" content="' + esc(article.keywords) + '">\n' : '') +
      '  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">\n' +
      '  <link rel="canonical" href="' + esc(canonical) + '">\n' +
      '  <meta property="og:site_name" content="Digital Suchna">\n' +
      '  <meta property="og:locale" content="en_IN">\n' +
      '  <meta property="og:title" content="' + esc(title) + '">\n' +
      '  <meta property="og:description" content="' + esc(desc) + '">\n' +
      '  <meta property="og:type" content="article">\n' +
      '  <meta property="og:url" content="' + esc(canonical) + '">\n' +
      '  <meta property="og:image" content="' + esc(article.featuredImage || 'https://digitalsuchna.com/assets/images/og-image.png') + '">\n' +
      '  <meta name="twitter:card" content="summary_large_image">\n' +
      '  <meta name="twitter:title" content="' + esc(title) + '">\n' +
      '  <meta name="twitter:description" content="' + esc(desc) + '">\n' +
      '  <meta name="twitter:image" content="' + esc(article.featuredImage || 'https://digitalsuchna.com/assets/images/og-image.png') + '">\n' +
      '  <link rel="icon" type="image/png" sizes="48x48" href="../assets/logo/favicon-48x48.png">\n' +
      '  <link rel="icon" type="image/png" sizes="32x32" href="../assets/logo/favicon-32x32.png">\n' +
      '  <link rel="icon" type="image/png" sizes="192x192" href="../assets/logo/favicon.png">\n' +
      '  <link rel="apple-touch-icon" sizes="180x180" href="../assets/logo/apple-touch-icon.png">\n' +
      '  <link rel="shortcut icon" type="image/x-icon" href="../favicon.ico">\n' +
      '  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" crossorigin="anonymous">\n' +
      '  <link rel="stylesheet" href="../assets/css/style.css">\n  <link rel="stylesheet" href="../assets/css/responsive.css">\n' +
      '  <script type="application/ld+json">' + jsonLd + '</script>\n</head>\n<body>\n' +
      '  <div id="ds-header"></div>\n  <main><div class="container">\n' +
      '    <nav class="breadcrumb"><a href="../">Home</a><span class="sep">/</span><a href="../news/">Updates</a><span class="sep">/</span><span>' + esc(article.title) + '</span></nav>\n' +
      '    <article class="article-surface" style="margin-bottom:28px;">\n' +
      '      <span class="badge badge-navy">' + esc(String(article.categorySlug || 'Update').replace(/-/g, ' ')) + '</span>\n' +
      '      <h1 class="article-title">' + esc(article.title) + '</h1>\n' +
      '      <div class="article-meta-bar"><span>Published: ' + fmtDate(article.publishedAt) + '</span><span>Updated: ' + fmtDate(article.updatedAt || article.publishedAt) + '</span></div>\n' +
      (article.featuredImage ? '      <img class="article-featured-img" src="' + safeUrl(article.featuredImage) + '" alt="' + esc(article.title) + '">\n' : '') +
      (article.shortDescription ? '      <div class="article-summary-box"><strong>Quick Summary:</strong> ' + esc(article.shortDescription) + '</div>\n' : '') +
      '      <div class="article-content">' + sanitizeHtml(article.contentHtml || '') + linksBlock + '</div>\n' +
      '      <div class="disclaimer-box"><strong>Official Source Note:</strong> Always verify information directly on the official portal before applying.</div>\n' +
      '    </article>\n  </div></main>\n  <div id="ds-footer"></div>\n' +
      '  <script>window.DS_BASE_PATH = "../";</script>\n' +
      '  <script src="../assets/js/config.js"></script><script src="../assets/js/sanitize.js"></script><script src="../assets/js/demo-data.js"></script><script src="../assets/js/api.js"></script><script src="../assets/js/seo.js"></script><script src="../assets/js/layout.js"></script>\n' +
      '  <script>document.addEventListener("DOMContentLoaded", function(){ window.DSLayout.initLayout(); });</script>\n</body>\n</html>\n';
  }

  function generateStaticJobHtml(job) {
    var canonical = 'https://digitalsuchna.com/' + job.slug + '/';
    var title = (job.recruitmentName || job.postName) + ' | Digital Suchna';
    var desc = job.organizationName + ' – ' + (job.postName || '') + '. Total Vacancies: ' + (job.totalVacancies || 'Refer Notice') + '. Last Date: ' + (job.applicationLastDate || 'Refer Notice');
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n' +
      '  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
      '  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NHX3PFTJ"></script>\n' +
      '  <script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag("js", new Date());</script>\n' +
      '  <title>' + esc(title) + '</title>\n' +
      '  <meta name="description" content="' + esc(desc) + '">\n' +
      '  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">\n' +
      '  <link rel="canonical" href="' + esc(canonical) + '">\n' +
      '  <meta property="og:site_name" content="Digital Suchna">\n' +
      '  <meta property="og:locale" content="en_IN">\n' +
      '  <meta property="og:title" content="' + esc(title) + '">\n' +
      '  <meta property="og:description" content="' + esc(desc) + '">\n' +
      '  <meta property="og:type" content="article">\n' +
      '  <meta property="og:url" content="' + esc(canonical) + '">\n' +
      '  <meta property="og:image" content="https://digitalsuchna.com/assets/images/og-image.png">\n' +
      '  <meta name="twitter:card" content="summary_large_image">\n' +
      '  <meta name="twitter:title" content="' + esc(title) + '">\n' +
      '  <meta name="twitter:description" content="' + esc(desc) + '">\n' +
      '  <meta name="twitter:image" content="https://digitalsuchna.com/assets/images/og-image.png">\n' +
      '  <link rel="icon" type="image/png" sizes="48x48" href="../assets/logo/favicon-48x48.png">\n' +
      '  <link rel="icon" type="image/png" sizes="32x32" href="../assets/logo/favicon-32x32.png">\n' +
      '  <link rel="icon" type="image/png" sizes="192x192" href="../assets/logo/favicon.png">\n' +
      '  <link rel="apple-touch-icon" sizes="180x180" href="../assets/logo/apple-touch-icon.png">\n' +
      '  <link rel="shortcut icon" type="image/x-icon" href="../favicon.ico">\n' +
      '  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" crossorigin="anonymous">\n' +
      '  <link rel="stylesheet" href="../assets/css/style.css">\n  <link rel="stylesheet" href="../assets/css/responsive.css">\n</head>\n<body>\n' +
      '  <div id="ds-header"></div>\n  <main><div class="container">\n' +
      '    <nav class="breadcrumb"><a href="../">Home</a><span class="sep">/</span><a href="../jobs/">Latest Jobs</a><span class="sep">/</span><span>' + esc(job.recruitmentName || job.postName) + '</span></nav>\n' +
      '    <article class="article-surface" style="margin-bottom:28px;">\n' +
      '      <h1 class="article-title">' + esc(job.recruitmentName || job.postName) + '</h1>\n' +
      '      <div class="article-meta-bar"><span>Organization: ' + esc(job.organizationName) + '</span><span>Last Date: ' + fmtDate(job.applicationLastDate) + '</span></div>\n' +
      '      <table class="ds-table" style="border:1px solid #dce3ee;margin-bottom:18px;"><tbody>' +
        '<tr><th>Organization</th><td>' + esc(job.organizationName) + '</td></tr>' +
        '<tr><th>Post Name</th><td>' + esc(job.postName) + '</td></tr>' +
        '<tr><th>Total Vacancies</th><td>' + esc(job.totalVacancies) + '</td></tr>' +
        '<tr><th>Qualification</th><td>' + esc(job.qualification) + '</td></tr>' +
        '<tr><th>Application Fee</th><td>' + esc(job.applicationFee) + '</td></tr>' +
        '<tr><th>Age Limit</th><td>' + esc(job.ageLimit) + '</td></tr>' +
        '<tr><th>Selection Process</th><td>' + esc(job.selectionProcess) + '</td></tr>' +
        '<tr><th>Salary</th><td>' + esc(job.salary) + '</td></tr>' +
      '</tbody></table>\n' +
      '      <div class="article-content"><h2>Vacancy Details</h2><p>' + esc(job.vacancyDetails) + '</p>' +
      '      <h2>How to Apply</h2><p>' + esc(job.howToApply) + '</p>' +
      '      <h2>Required Documents</h2><p>' + esc(job.requiredDocuments) + '</p>' +
      '      <h2>Important Links</h2><table class="links-table"><tbody>' +
        (job.applyOnlineUrl ? '<tr><td>Apply Online</td><td><a class="btn btn-primary btn-sm" href="' + safeUrl(job.applyOnlineUrl) + '" target="_blank" rel="noopener noreferrer">Apply Now</a></td></tr>' : '') +
        (job.notificationPdfUrl ? '<tr><td>Official Notification PDF</td><td><a class="btn btn-navy btn-sm" href="' + safeUrl(job.notificationPdfUrl) + '" target="_blank" rel="noopener noreferrer">Download PDF</a></td></tr>' : '') +
        (job.officialWebsiteUrl ? '<tr><td>Official Website</td><td><a class="btn btn-outline btn-sm" href="' + safeUrl(job.officialWebsiteUrl) + '" target="_blank" rel="noopener noreferrer">Visit Portal</a></td></tr>' : '') +
      '</tbody></table></div>\n' +
      '    </article>\n  </div></main>\n  <div id="ds-footer"></div>\n' +
      '  <script>window.DS_BASE_PATH = "../";</script>\n' +
      '  <script src="../assets/js/config.js"></script><script src="../assets/js/sanitize.js"></script><script src="../assets/js/demo-data.js"></script><script src="../assets/js/api.js"></script><script src="../assets/js/seo.js"></script><script src="../assets/js/layout.js"></script>\n' +
      '  <script>document.addEventListener("DOMContentLoaded", function(){ window.DSLayout.initLayout(); });</script>\n</body>\n</html>\n';
  }

  window.DSAdminAuth = {
    requireAuth: requireAuth,
    logout: logout,
    downloadFile: downloadFile,
    generateStaticArticleHtml: generateStaticArticleHtml,
    generateStaticJobHtml: generateStaticJobHtml
  };
})(window);
