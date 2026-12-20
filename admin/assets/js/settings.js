(function () {
  'use strict';

  var KEYS = [
    'siteName', 'siteTagline', 'siteUrl', 'logoUrl', 'faviconUrl',
    'contactPhone', 'contactEmail', 'footerAbout', 'homepageAnnouncement',
    'seoDefaultTitle', 'seoDefaultDescription', 'whatsappUrl', 'telegramUrl',
    'youtubeUrl', 'facebookUrl', 'instagramUrl', 'adsEnabled',
    'adHeaderCode', 'adInArticleCode', 'driveFolderId'
  ];

  function loadSettings() {
    window.DSAdminApi.call('getAdminSettings', {})
      .then(function (data) {
        var s = data.settings || {};
        KEYS.forEach(function (k) {
          var el = document.getElementById('set-' + k);
          if (el && s[k] !== undefined) el.value = s[k];
        });
      })
      .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('settings', 'Website Settings & Security');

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
