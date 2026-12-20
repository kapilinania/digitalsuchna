(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var fmtDate = window.DSSanitize.formatDate;

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('dashboard', 'Dashboard Overview');

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (ctx.unconfigured) {
        document.getElementById('recent-activity-body').innerHTML =
          '<tr><td colspan="4" style="text-align:center;color:#92400e;padding:22px;">Connect your Google Apps Script Web App URL in <code>assets/js/config.js</code> to view live statistics and activity logs.</td></tr>';
        return;
      }

      window.DSAdminApi.call('getDashboardStats', {})
        .then(function (data) {
          var s = data.stats || {};
          var ids = {
            'st-total-articles': s.totalArticles,
            'st-published': s.publishedArticles,
            'st-drafts': s.draftArticles,
            'st-jobs': s.latestJobs,
            'st-results': s.results,
            'st-admits': s.admitCards,
            'st-categories': s.totalCategories,
            'st-messages': s.unreadMessages
          };
          Object.keys(ids).forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.textContent = ids[id] !== undefined ? ids[id] : 0;
          });

          var tbody = document.getElementById('recent-activity-body');
          var logs = data.recentActivity || [];
          if (!logs.length) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:20px;">No recent activity logged yet.</td></tr>';
            return;
          }
          tbody.innerHTML = logs.map(function (l) {
            return '<tr>' +
              '<td><strong>' + esc(l.adminUsername) + '</strong></td>' +
              '<td><span class="badge badge-navy">' + esc(l.action) + '</span></td>' +
              '<td>' + esc(l.details) + '</td>' +
              '<td style="white-space:nowrap;">' + fmtDate(l.createdAt) + '</td>' +
            '</tr>';
          }).join('');
        })
        .catch(function (err) {
          window.DSAdminUI.toast('Failed to load dashboard stats: ' + err.message, 'error');
        });
    });

    var sitemapBtn = document.getElementById('btn-export-sitemap');
    if (sitemapBtn) {
      sitemapBtn.addEventListener('click', function () {
        if (!window.DSAdminApi.isConfigured()) {
          window.DSAdminUI.toast('Connect Google Sheets API first to generate live sitemap.xml.', 'error');
          return;
        }
        window.DSAdminApi.call('exportSitemapXml', {})
          .then(function (data) {
            window.DSAdminAuth.downloadFile('sitemap.xml', data.xml, 'application/xml;charset=utf-8');
            window.DSAdminUI.toast('sitemap.xml downloaded! Replace root sitemap.xml on GitHub.', 'success');
          })
          .catch(function (err) {
            window.DSAdminUI.toast(err.message, 'error');
          });
      });
    }
  });
})();
