/**
 * Digital Suchna - Central Frontend Configuration
 * ---------------------------------------------------------------------------
 * After deploying google-apps-script/ as a Web App, paste the Web App URL
 * into API_URL below (ends with /exec).
 *
 * SECURITY: Never put passwords, admin tokens, or secret keys in this file.
 */
(function (window) {
  'use strict';

  // Detect site root dynamically so links work on digitalsuchna.com,
  // nested directories (/jobs/, /admin/, /article-template/), and localhost.
  function detectBasePath() {
    if (window.DS_BASE_PATH) return window.DS_BASE_PATH;
    var path = window.location.pathname || '/';
    // Strip trailing filename
    var knownSubdirs = [
      '/jobs/', '/results/', '/admit-cards/', '/answer-keys/',
      '/admissions/', '/syllabus/', '/schemes/', '/news/',
      '/tools/', '/e-service-form/', '/article-template/', '/admin/'
    ];
    for (var i = 0; i < knownSubdirs.length; i++) {
      var idx = path.indexOf(knownSubdirs[i]);
      if (idx !== -1) {
        return path.substring(0, idx + 1);
      }
    }
    var lastSlash = path.lastIndexOf('/');
    return lastSlash >= 0 ? path.substring(0, lastSlash + 1) : '/';
  }

  var BASE_PATH = detectBasePath();

  window.DS_CONFIG = {
    SITE_NAME: 'Digital Suchna',
    SITE_DOMAIN: 'https://digitalsuchna.com',
    SITE_TAGLINE: 'Government Jobs, Results, Admit Cards & Education Updates',
    CONTACT_PHONE: '9772395237',
    CONTACT_EMAIL: 'Jmdemitra2022@gmail.com',
    LOGO_PATH: 'assets/logo/logo.webp',

    // PASTE YOUR DEPLOYED GOOGLE APPS SCRIPT WEB APP URL HERE:
    // Example: 'https://script.google.com/macros/s/AKfycb.../exec'
    API_URL: 'https://script.google.com/macros/s/AKfycbxFuWtpsqs0HCQ_az4g5qvh4AfBzryuQgcnlXqeZ1kNiHNfNEh3DnU2znGrLq4jQFf4/exec',

    // Allow administrators to preview/test the portal before connecting
    // Google Sheets. Automatically disabled as soon as API_URL is set.
    ENABLE_DEMO_PREVIEW_WHEN_UNCONFIGURED: true,

    // Client-side GET response cache TTL in milliseconds (2 minutes)
    CACHE_TTL_MS: 2 * 60 * 1000,

    // Base path helper for internal links
    BASE_PATH: BASE_PATH,

    url: function (relPath) {
      if (!relPath) return BASE_PATH;
      if (/^(https?:|mailto:|tel:|#)/i.test(relPath)) return relPath;
      var cleaned = String(relPath).replace(/^\/+/, '');
      return BASE_PATH + cleaned;
    },

    articleUrl: function (slug, isJob) {
      var safeSlug = encodeURIComponent(String(slug || '').trim());
      if (isJob) {
        return BASE_PATH + 'article-template/job-notification.html?slug=' + safeSlug;
      }
      return BASE_PATH + 'article-template/index.html?slug=' + safeSlug;
    },

    canonicalArticleUrl: function (slug) {
      var cleaned = String(slug || '').trim().replace(/^\/+|\/+$/g, '');
      return 'https://digitalsuchna.com/' + cleaned + '/';
    }
  };
})(window);
