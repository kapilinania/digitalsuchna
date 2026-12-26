(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var allForms = [];

  function parseDriveLinks(rawUrl) {
    var url = String(rawUrl || '').trim();
    if (!url) return { viewUrl: '#', downloadUrl: '#', isDrive: false, kind: '' };

    var docMatch = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/i);
    if (docMatch) {
      var kind = docMatch[1].toLowerCase();
      var docId = docMatch[2];
      return {
        isDrive: true,
        kind: kind,
        id: docId,
        viewUrl: 'https://docs.google.com/' + kind + '/d/' + docId + '/preview',
        downloadUrl: 'https://docs.google.com/' + kind + '/d/' + docId + '/export?format=pdf'
      };
    }

    var fileMatch = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([A-Za-z0-9_-]{10,})/i);
    if (fileMatch) {
      var fid = fileMatch[1];
      return {
        isDrive: true,
        kind: 'file',
        id: fid,
        viewUrl: 'https://drive.google.com/file/d/' + fid + '/view',
        downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fid
      };
    }

    return {
      isDrive: false,
      kind: 'direct',
      viewUrl: safeUrl(url),
      downloadUrl: safeUrl(url)
    };
  }

  function updateLinkPreview() {
    var box = document.getElementById('frm-drive-preview');
    var raw = (document.getElementById('frm-url').value || '').trim();
    if (!raw || safeUrl(raw) === '#') {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    var links = parseDriveLinks(raw);
    box.hidden = false;
    if (links.isDrive) {
      box.className = 'alert alert-success';
      box.innerHTML =
        '<strong><i class="fa-brands fa-google-drive"></i> Google Drive Link Detected!</strong><br>' +
        '<div style="margin-top:4px;word-break:break-all;">' +
          '<strong>View Link:</strong> <a href="' + esc(links.viewUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(links.viewUrl) + '</a><br>' +
          '<strong>Download Link:</strong> <a href="' + esc(links.downloadUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(links.downloadUrl) + '</a>' +
        '</div>';
    } else {
      box.className = 'alert alert-info';
      box.innerHTML =
        '<strong><i class="fa-solid fa-link"></i> Direct Public Link Detected.</strong> ' +
        'Both View &amp; Download buttons will use this URL.';
    }
  }

  function resetForm() {
    document.getElementById('frm-id').value = '';
    document.getElementById('offline-form-editor').reset();
    document.getElementById('frm-show-view').checked = true;
    document.getElementById('frm-show-download').checked = true;
    document.getElementById('frm-order').value = String((allForms.length || 0) + 1);
    document.getElementById('frm-status').value = 'Published';
    document.getElementById('form-editor-title').innerHTML = '<i class="fa-solid fa-file-circle-plus" style="color:var(--ad-orange);"></i> Add New Offline / E-Service Form';
    document.getElementById('frm-save-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Form';
    updateLinkPreview();
  }

  function isTruthy(val) {
    return val === true || String(val).toLowerCase() === 'true';
  }

  function renderTable() {
    var q = (document.getElementById('forms-search').value || '').trim().toLowerCase();
    var rows = allForms.filter(function (f) {
      if (!q) return true;
      return [f.formName, f.description, f.formUrl, f.status].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    document.getElementById('forms-count').textContent = String(allForms.length);

    var tbody = document.getElementById('forms-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:24px;">' +
        (allForms.length ? 'No forms match your search.' : 'No offline forms added yet. The public page will display "Offline Forms Coming Soon".') +
        '</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (f) {
      var showV = isTruthy(f.showView);
      var showD = isTruthy(f.showDownload);
      var links = parseDriveLinks(f.formUrl);
      var badges = [];
      if (showV) badges.push('<span class="badge badge-navy"><i class="fa-regular fa-eye"></i> View</span>');
      if (showD) badges.push('<span class="badge badge-orange"><i class="fa-solid fa-download"></i> Download</span>');
      var stBadge = String(f.status || 'Published').toLowerCase() === 'published'
        ? '<span class="badge badge-published">Published</span>'
        : '<span class="badge badge-draft">Draft</span>';

      return '<tr>' +
        '<td><strong>#' + esc(f.sortOrder || 1) + '</strong></td>' +
        '<td>' +
          '<strong>' + esc(f.formName) + '</strong>' +
          (f.description ? '<br><small style="color:#64748b;">' + esc(f.description.slice(0, 120)) + (f.description.length > 120 ? '...' : '') + '</small>' : '') +
          '<br><small style="color:#94a3b8;word-break:break-all;">' + (links.isDrive ? '<i class="fa-brands fa-google-drive" style="color:#047857;"></i> Google Drive ' : '<i class="fa-solid fa-link"></i> Direct ') + '</small>' +
        '</td>' +
        '<td style="white-space:nowrap;">' + (badges.length ? badges.join(' ') : '<span class="badge badge-draft">None</span>') + '</td>' +
        '<td>' + stBadge + '</td>' +
        '<td style="white-space:nowrap;">' +
          (showV ? '<a class="btn btn-outline btn-sm" href="' + esc(links.viewUrl) + '" target="_blank" rel="noopener noreferrer" title="Test View Link"><i class="fa-regular fa-eye"></i></a> ' : '') +
          (showD ? '<a class="btn btn-outline btn-sm" href="' + esc(links.downloadUrl) + '" target="_blank" rel="noopener noreferrer" title="Test Download Link"><i class="fa-solid fa-download"></i></a> ' : '') +
          '<button type="button" class="btn btn-navy btn-sm" data-act="edit" data-id="' + esc(f.id) + '" title="Edit"><i class="fa-solid fa-pen"></i></button> ' +
          '<button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="' + esc(f.id) + '" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function loadForms() {
    window.DSAdminApi.call('listForms', {})
      .then(function (d) {
        allForms = d.forms || [];
        renderTable();
        if (!document.getElementById('frm-id').value) {
          document.getElementById('frm-order').value = String((allForms.length || 0) + 1);
        }
      })
      .catch(function (err) {
        document.getElementById('forms-tbody').innerHTML =
          '<tr><td colspan="5" style="text-align:center;color:#b91c1c;padding:22px;">' + esc(err.message) +
          '<br><small>Make sure you updated &amp; redeployed Google Apps Script with the latest code.</small></td></tr>';
        window.DSAdminUI.toast('Failed to load forms: ' + err.message, 'error');
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('forms', 'E - Service Forms');

    document.getElementById('frm-url').addEventListener('input', updateLinkPreview);
    document.getElementById('frm-url').addEventListener('change', updateLinkPreview);
    document.getElementById('forms-search').addEventListener('input', renderTable);
    document.getElementById('frm-reset-btn').addEventListener('click', resetForm);

    document.getElementById('offline-form-editor').addEventListener('submit', function (e) {
      e.preventDefault();
      var formName = document.getElementById('frm-name').value.trim();
      var formUrl = document.getElementById('frm-url').value.trim();
      var showView = document.getElementById('frm-show-view').checked;
      var showDownload = document.getElementById('frm-show-download').checked;

      if (!formName) {
        window.DSAdminUI.toast('Please enter the Form Name.', 'error');
        return;
      }
      if (!formUrl || safeUrl(formUrl) === '#') {
        window.DSAdminUI.toast('Please enter a valid public https:// link (e.g. Google Drive link).', 'error');
        return;
      }
      if (!showView && !showDownload) {
        window.DSAdminUI.toast('Please enable at least one button: View Form or Download Form.', 'error');
        return;
      }
      if (!window.DSAdminApi.isConfigured()) {
        window.DSAdminUI.toast('Connect Google Apps Script URL in assets/js/config.js first.', 'error');
        return;
      }

      var saveBtn = document.getElementById('frm-save-btn');
      var origHtml = saveBtn.innerHTML;
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

      var payload = {
        id: document.getElementById('frm-id').value.trim(),
        formName: formName,
        description: document.getElementById('frm-desc').value.trim(),
        formUrl: formUrl,
        showView: showView,
        showDownload: showDownload,
        sortOrder: Number(document.getElementById('frm-order').value) || 1,
        status: document.getElementById('frm-status').value
      };

      window.DSAdminApi.call('saveForm', payload)
        .then(function () {
          window.DSAdminUI.toast(payload.id ? 'Form updated successfully!' : 'New form added successfully!', 'success');
          resetForm();
          loadForms();
        })
        .catch(function (err) {
          window.DSAdminUI.toast('Save failed: ' + err.message, 'error');
        })
        .finally(function () {
          saveBtn.disabled = false;
          saveBtn.innerHTML = origHtml;
        });
    });

    document.getElementById('forms-tbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var frm = allForms.find(function (x) { return x.id === id; });
      if (!frm) return;

      if (btn.getAttribute('data-act') === 'edit') {
        document.getElementById('frm-id').value = frm.id;
        document.getElementById('frm-name').value = frm.formName || '';
        document.getElementById('frm-desc').value = frm.description || '';
        document.getElementById('frm-url').value = frm.formUrl || '';
        document.getElementById('frm-show-view').checked = isTruthy(frm.showView);
        document.getElementById('frm-show-download').checked = isTruthy(frm.showDownload);
        document.getElementById('frm-order').value = frm.sortOrder || 1;
        document.getElementById('frm-status').value = frm.status || 'Published';
        document.getElementById('form-editor-title').innerHTML = '<i class="fa-solid fa-pen-to-square" style="color:var(--ad-orange);"></i> Edit Form: ' + esc(frm.formName);
        document.getElementById('frm-save-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Update Form';
        updateLinkPreview();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (btn.getAttribute('data-act') === 'delete') {
        if (!window.confirm('Delete form "' + frm.formName + '"? This cannot be undone.')) return;
        window.DSAdminApi.call('deleteForm', { id: id })
          .then(function () {
            window.DSAdminUI.toast('Form deleted.', 'success');
            if (document.getElementById('frm-id').value === id) resetForm();
            loadForms();
          })
          .catch(function (err) {
            window.DSAdminUI.toast('Delete failed: ' + err.message, 'error');
          });
      }
    });

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (ctx.unconfigured) {
        document.getElementById('forms-tbody').innerHTML =
          '<tr><td colspan="5" style="text-align:center;color:#92400e;padding:22px;">Connect your Google Apps Script URL in <code>assets/js/config.js</code> to manage offline forms.</td></tr>';
        return;
      }
      loadForms();
    });
  });
})();
