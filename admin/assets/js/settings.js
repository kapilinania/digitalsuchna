(function () {
  'use strict';

  var KEYS = [
    'siteName', 'siteTagline', 'siteUrl', 'logoUrl', 'faviconUrl',
    'contactPhone', 'contactEmail', 'footerAbout', 'homepageAnnouncement',
    'seoDefaultTitle', 'seoDefaultDescription', 'whatsappUrl', 'telegramUrl',
    'youtubeUrl', 'facebookUrl', 'instagramUrl', 'adsEnabled',
    'adHeaderCode', 'adInArticleCode', 'driveFolderId', 'colorTheme',
    'metaPixelId', 'gaMeasurementId', 'headCustomCode'
  ];

  function renderPalettePicker(activeId) {
    var grid = document.getElementById('palette-grid');
    if (!grid || !window.DSThemes) return;
    var input = document.getElementById('set-colorTheme');
    var current = activeId || window.DSThemes.getSavedTheme();
    if (input) input.value = current;

    grid.innerHTML = window.DSThemes.PALETTES.map(function (p) {
      return '<button type="button" class="palette-card ' + (p.id === current ? 'active' : '') + '" data-theme-id="' + p.id + '">' +
        '<div class="palette-swatches">' +
          '<span style="background:' + p.primary + ';"></span>' +
          '<span style="background:' + p.accent + ';"></span>' +
          '<span style="background:' + p.bg + ';"></span>' +
        '</div>' +
        '<strong>' + p.name + (p.id === current ? ' &#10003;' : '') + '</strong>' +
        '<small>' + p.description + '</small>' +
      '</button>';
    }).join('');
  }

  function loadSettings() {
    window.DSAdminApi.call('getAdminSettings', {})
      .then(function (data) {
        var s = data.settings || {};
        KEYS.forEach(function (k) {
          var el = document.getElementById('set-' + k);
          if (el && s[k] !== undefined) el.value = s[k];
        });
        if (window.DSThemes) {
          var theme = s.colorTheme || window.DSThemes.getSavedTheme();
          window.DSThemes.applyTheme(theme, true);
          renderPalettePicker(theme);
        }
        if (window.__dsLogoValidator) window.__dsLogoValidator.revalidate();
        if (window.__dsFavValidator) window.__dsFavValidator.revalidate();
      })
      .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('settings', 'Website Settings & Security');

    if (window.DSImageOptimizer) {
      window.__dsLogoValidator = window.DSImageOptimizer.attachValidator({
        urlInput: document.getElementById('set-logoUrl'),
        previewBox: document.getElementById('set-logo-preview-box'),
        previewImg: document.getElementById('set-logo-preview-el'),
        specEl: document.getElementById('set-logo-spec'),
        statusEl: document.getElementById('set-logo-status'),
        preset: 'logo'
      });
      window.__dsFavValidator = window.DSImageOptimizer.attachValidator({
        urlInput: document.getElementById('set-faviconUrl'),
        previewBox: document.getElementById('set-favicon-preview-box'),
        previewImg: document.getElementById('set-favicon-preview-el'),
        specEl: document.getElementById('set-favicon-spec'),
        statusEl: document.getElementById('set-favicon-status'),
        preset: 'logo'
      });
    }

    renderPalettePicker(window.DSThemes ? window.DSThemes.getSavedTheme() : 'royal-saffron');
    var pGrid = document.getElementById('palette-grid');
    if (pGrid) {
      pGrid.addEventListener('click', function (e) {
        var card = e.target.closest('button[data-theme-id]');
        if (!card) return;
        var themeId = card.getAttribute('data-theme-id');
        window.DSThemes.applyTheme(themeId, true);
        renderPalettePicker(themeId);
        window.DSAdminUI.toast('Theme preview applied! Click "Save All Settings" to publish.', 'success');
      });
    }

    document.getElementById('settings-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var updates = {};
      KEYS.forEach(function (k) {
        var el = document.getElementById('set-' + k);
        if (el) updates[k] = el.value.trim();
      });
      window.DSAdminApi.call('saveSettings', { settings: updates })
        .then(function () {
          window.DSAdminUI.toast('Website settings saved successfully!', 'success');
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
    });

    document.getElementById('password-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var cur = document.getElementById('pw-current').value;
      var next = document.getElementById('pw-new').value;
      var conf = document.getElementById('pw-confirm').value;
      if (next !== conf) {
        window.DSAdminUI.toast('New passwords do not match.', 'error');
        return;
      }
      window.DSAdminApi.call('changePassword', { currentPassword: cur, newPassword: next })
        .then(function () {
          window.DSAdminUI.toast('Admin password updated securely!', 'success');
          e.target.reset();
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
    });

    document.getElementById('btn-gen-sitemap').addEventListener('click', function () {
      window.DSAdminApi.call('exportSitemapXml', {})
        .then(function (data) {
          window.DSAdminAuth.downloadFile('sitemap.xml', data.xml, 'application/xml;charset=utf-8');
          window.DSAdminUI.toast('sitemap.xml downloaded!', 'success');
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
    });

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (!ctx.unconfigured) loadSettings();
    });
  });
})();
