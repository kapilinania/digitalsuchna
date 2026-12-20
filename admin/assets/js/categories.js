(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var cats = [];

  function resetForm() {
    document.getElementById('cat-id').value = '';
    document.getElementById('cat-form').reset();
    document.getElementById('cat-icon').value = 'fa-folder';
    document.getElementById('cat-order').value = '20';
    document.getElementById('cat-form-title').textContent = 'Add New Category';
  }

  function renderTable() {
    var tbody = document.getElementById('cats-tbody');
    if (!cats.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:22px;">No categories yet.</td></tr>';
      return;
    }
    tbody.innerHTML = cats.map(function (c) {
      return '<tr>' +
        '<td><i class="fa-solid ' + esc(c.icon || 'fa-folder') + '" style="color:var(--ad-orange);width:18px;"></i> <strong>' + esc(c.name) + '</strong><br><small style="color:#64748b;">' + esc(c.slug) + '</small></td>' +
        '<td>' + esc(c.pageUrl || 'news/?category=' + c.slug) + '</td>' +
        '<td>' +
          ((c.showInNav === true || String(c.showInNav).toLowerCase() === 'true') ? '<span class="badge badge-navy">Nav</span> ' : '') +
          ((c.showOnHome === true || String(c.showOnHome).toLowerCase() === 'true') ? '<span class="badge badge-orange">Home</span>' : '') +
        '</td>' +
        '<td>' + esc(c.sortOrder) + '</td>' +
        '<td style="white-space:nowrap;">' +
          '<button class="btn btn-navy btn-sm" data-act="edit" data-id="' + esc(c.id) + '"><i class="fa-solid fa-pen"></i></button> ' +
          '<button class="btn btn-danger btn-sm" data-act="delete" data-id="' + esc(c.id) + '"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function loadCats() {
    window.DSAdminApi.call('listCategories', {})
      .then(function (d) { cats = d.categories || []; renderTable(); })
      .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('categories', 'Category Management');

    document.getElementById('cat-name').addEventListener('input', function () {
      if (!document.getElementById('cat-id').value) {
        document.getElementById('cat-slug').value = window.DSSanitize.slugify(this.value);
      }
    });
    document.getElementById('cat-reset-btn').addEventListener('click', resetForm);

    document.getElementById('cat-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        id: document.getElementById('cat-id').value,
        name: document.getElementById('cat-name').value.trim(),
        slug: document.getElementById('cat-slug').value.trim(),
        pageUrl: document.getElementById('cat-page-url').value.trim(),
        icon: document.getElementById('cat-icon').value.trim() || 'fa-folder',
        description: document.getElementById('cat-desc').value.trim(),
        sortOrder: Number(document.getElementById('cat-order').value) || 20,
        showInNav: document.getElementById('cat-nav').checked,
        showOnHome: document.getElementById('cat-home').checked,
        status: 'Active'
      };
      window.DSAdminApi.call('saveCategory', payload)
        .then(function () {
          window.DSAdminUI.toast('Category saved!', 'success');
          resetForm();
          loadCats();
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
    });

    document.getElementById('cats-tbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var cat = cats.find(function (c) { return c.id === id; });
      if (!cat) return;

      if (btn.getAttribute('data-act') === 'edit') {
        document.getElementById('cat-id').value = cat.id;
        document.getElementById('cat-name').value = cat.name || '';
        document.getElementById('cat-slug').value = cat.slug || '';
        document.getElementById('cat-page-url').value = cat.pageUrl || '';
        document.getElementById('cat-icon').value = cat.icon || 'fa-folder';
        document.getElementById('cat-desc').value = cat.description || '';
        document.getElementById('cat-order').value = cat.sortOrder || 20;
        document.getElementById('cat-nav').checked = cat.showInNav === true || String(cat.showInNav).toLowerCase() === 'true';
        document.getElementById('cat-home').checked = cat.showOnHome === true || String(cat.showOnHome).toLowerCase() === 'true';
        document.getElementById('cat-form-title').textContent = 'Edit Category';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        if (!window.confirm('Delete category "' + cat.name + '"?')) return;
        window.DSAdminApi.call('deleteCategory', { id: id })
          .then(function () { window.DSAdminUI.toast('Category deleted.', 'success'); loadCats(); })
          .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      }
    });

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (!ctx.unconfigured) loadCats();
    });
  });
})();
