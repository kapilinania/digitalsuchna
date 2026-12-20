(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var fmtDate = window.DSSanitize.formatDate;
  var allArticles = [];
  var allCategories = [];

  function renderTable() {
    var q = (document.getElementById('art-search').value || '').trim().toLowerCase();
    var cat = document.getElementById('art-cat-filter').value || 'all';
    var st = document.getElementById('art-status-filter').value || 'all';
    var tbody = document.getElementById('articles-tbody');

    var filtered = allArticles.filter(function (a) {
      if (cat !== 'all' && String(a.categorySlug || '') !== cat) return false;
      if (st !== 'all' && String(a.status || '') !== st) return false;
      if (q) {
        return [a.title, a.slug, a.tags, a.keywords].join(' ').toLowerCase().indexOf(q) !== -1;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:24px;">No matching articles found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (a) {
      var stLow = String(a.status || 'Draft').toLowerCase();
      var badgeCls = stLow === 'published' ? 'badge-published' : (stLow === 'scheduled' ? 'badge-scheduled' : 'badge-draft');
      return '<tr>' +
        '<td><strong>' + esc(a.title) + '</strong><br><small style="color:#64748b;">/' + esc(a.slug) + '/</small></td>' +
        '<td><span class="badge badge-navy">' + esc(a.categorySlug) + '</span></td>' +
        '<td><span class="badge ' + badgeCls + '">' + esc(a.status) + '</span></td>' +
        '<td>' +
          ((String(a.isFeatured).toLowerCase() === 'true' || a.isFeatured === true) ? '<span class="badge badge-orange">Featured</span> ' : '') +
          ((String(a.isBreaking).toLowerCase() === 'true' || a.isBreaking === true) ? '<span class="badge badge-new">Breaking</span>' : '') +
        '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(a.updatedAt || a.publishedAt) + '</td>' +
        '<td style="white-space:nowrap;">' +
          '<a class="btn btn-navy btn-sm" href="add-article.html?id=' + encodeURIComponent(a.id) + '" title="Edit"><i class="fa-solid fa-pen"></i></a> ' +
          (stLow === 'published'
            ? '<button class="btn btn-outline btn-sm" data-act="status" data-id="' + esc(a.id) + '" data-next="Draft" title="Move to Draft"><i class="fa-solid fa-eye-slash"></i></button> '
            : '<button class="btn btn-success btn-sm" data-act="status" data-id="' + esc(a.id) + '" data-next="Published" title="Publish"><i class="fa-solid fa-check"></i></button> ') +
          '<button class="btn btn-outline btn-sm" data-act="export" data-id="' + esc(a.id) + '" title="Export Static SEO HTML"><i class="fa-solid fa-file-code"></i></button> ' +
          '<button class="btn btn-danger btn-sm" data-act="delete" data-id="' + esc(a.id) + '" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function loadAll() {
    Promise.all([
      window.DSAdminApi.call('listArticles', {}),
      window.DSAdminApi.call('listCategories', {})
    ]).then(function (res) {
      allArticles = res[0].articles || [];
      allCategories = res[1].categories || [];
      var sel = document.getElementById('art-cat-filter');
      sel.innerHTML = '<option value="all">All Categories</option>' + allCategories.map(function (c) {
        return '<option value="' + esc(c.slug) + '">' + esc(c.name) + '</option>';
      }).join('');
      renderTable();
    }).catch(function (err) {
      window.DSAdminUI.toast('Failed to load articles: ' + err.message, 'error');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('articles', 'Manage Articles');

    document.getElementById('art-search').addEventListener('input', renderTable);
    document.getElementById('art-cat-filter').addEventListener('change', renderTable);
    document.getElementById('art-status-filter').addEventListener('change', renderTable);

    document.getElementById('articles-tbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var id = btn.getAttribute('data-id');
      var article = allArticles.find(function (a) { return a.id === id; });

      if (act === 'status') {
        var nextStatus = btn.getAttribute('data-next');
        window.DSAdminApi.call('updateArticleStatus', { id: id, status: nextStatus })
          .then(function () {
            window.DSAdminUI.toast('Article set to ' + nextStatus + '.', 'success');
            loadAll();
          })
          .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      } else if (act === 'export' && article) {
        var html = window.DSAdminAuth.generateStaticArticleHtml(article);
        window.DSAdminAuth.downloadFile(article.slug + '-index.html', html, 'text/html;charset=utf-8');
        window.DSAdminUI.toast('Static SEO page downloaded! Place at /' + article.slug + '/index.html in GitHub.', 'success');
      } else if (act === 'delete' && article) {
        if (!window.confirm('Delete article "' + article.title + '"? This cannot be undone.')) return;
        window.DSAdminApi.call('deleteArticle', { id: id })
          .then(function () {
            window.DSAdminUI.toast('Article deleted.', 'success');
            loadAll();
          })
          .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      }
    });

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (ctx.unconfigured) {
        document.getElementById('articles-tbody').innerHTML =
          '<tr><td colspan="6" style="text-align:center;color:#92400e;padding:22px;">Configure Google Apps Script URL in <code>assets/js/config.js</code> to manage articles.</td></tr>';
        return;
      }
      loadAll();
    });
  });
})();
