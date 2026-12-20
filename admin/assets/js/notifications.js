(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var fmtDate = window.DSSanitize.formatDate;
  var currentSheet = 'Results';
  var items = [];

  var META = {
    Results: { label: 'Results', date1Label: 'Exam Date', date1Key: 'examDate', date2Label: 'Result Date', date2Key: 'resultDate' },
    AdmitCards: { label: 'Admit Cards', date1Label: 'Exam Date', date1Key: 'examDate', date2Label: 'Release Date', date2Key: 'releaseDate' },
    AnswerKeys: { label: 'Answer Keys', date1Label: 'Objection Last Date', date1Key: 'objectionLastDate', date2Label: 'Release Date', date2Key: 'releaseDate' },
    Admissions: { label: 'Admissions', date1Label: 'Last Date', date1Key: 'lastDate', date2Label: 'Release Date', date2Key: 'releaseDate' },
    Announcements: { label: 'Announcements Ticker', isAnnouncement: true },
    ContactMessages: { label: 'Contact Messages', isMessages: true }
  };

  function updateFormVisibility() {
    var m = META[currentSheet];
    var formCard = document.getElementById('simple-form-card');
    if (m.isMessages) {
      formCard.hidden = true;
      return;
    }
    formCard.hidden = false;
    document.getElementById('simple-form-title').textContent = 'Add / Edit ' + m.label;
    document.getElementById('org-fields-group').hidden = Boolean(m.isAnnouncement);
    document.getElementById('ann-fields-group').hidden = !m.isAnnouncement;
    if (!m.isAnnouncement) {
      document.getElementById('date1-label').textContent = m.date1Label;
      document.getElementById('date2-label').textContent = m.date2Label;
    }
    resetForm();
  }

  function resetForm() {
    document.getElementById('simple-form').reset();
    document.getElementById('item-id').value = '';
  }

  function loadCurrent() {
    var tbody = document.getElementById('simple-tbody');
    var thead = document.getElementById('simple-thead');
    var m = META[currentSheet];

    if (m.isMessages) {
      thead.innerHTML = '<tr><th>Sender</th><th>Subject &amp; Message</th><th>Status</th><th>Date</th><th>Actions</th></tr>';
      window.DSAdminApi.call('listContactMessages', {})
        .then(function (d) {
          items = d.messages || [];
          if (!items.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:22px;">No messages received yet.</td></tr>';
            return;
          }
          tbody.innerHTML = items.map(function (msg) {
            return '<tr>' +
              '<td><strong>' + esc(msg.name) + '</strong><br><small>' + esc(msg.email) + (msg.phone ? ' &bull; ' + esc(msg.phone) : '') + '</small></td>' +
              '<td><strong>' + esc(msg.subject) + '</strong><br><small style="color:#475569;">' + esc(msg.message) + '</small></td>' +
              '<td><span class="badge ' + (msg.status === 'New' ? 'badge-new' : 'badge-published') + '">' + esc(msg.status) + '</span></td>' +
              '<td style="white-space:nowrap;">' + fmtDate(msg.createdAt) + '</td>' +
              '<td style="white-space:nowrap;">' +
                '<button class="btn btn-success btn-sm" data-act="mark-read" data-id="' + esc(msg.id) + '">Mark Read</button> ' +
                '<button class="btn btn-danger btn-sm" data-act="delete-msg" data-id="' + esc(msg.id) + '"><i class="fa-solid fa-trash"></i></button>' +
              '</td>' +
            '</tr>';
          }).join('');
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      return;
    }

    if (m.isAnnouncement) {
      thead.innerHTML = '<tr><th>Announcement Text</th><th>Priority</th><th>Status</th><th>Actions</th></tr>';
    } else {
      thead.innerHTML = '<tr><th>Title &amp; Organization</th><th>' + m.date1Label + '</th><th>' + m.date2Label + '</th><th>Status</th><th>Actions</th></tr>';
    }

    window.DSAdminApi.call('listSimpleItems', { sheet: currentSheet })
      .then(function (d) {
        items = d.items || [];
        if (!items.length) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:22px;">No entries yet in ' + esc(m.label) + '.</td></tr>';
          return;
        }
        tbody.innerHTML = items.map(function (it) {
          var statusBadge = '<span class="badge ' + (String(it.status).toLowerCase() === 'published' ? 'badge-published' : 'badge-draft') + '">' + esc(it.status) + '</span>';
          var actions = '<button class="btn btn-navy btn-sm" data-act="edit" data-id="' + esc(it.id) + '"><i class="fa-solid fa-pen"></i></button> ' +
                        '<button class="btn btn-danger btn-sm" data-act="delete" data-id="' + esc(it.id) + '"><i class="fa-solid fa-trash"></i></button>';
          if (m.isAnnouncement) {
            return '<tr><td><strong>' + esc(it.title) + '</strong><br><small style="color:#64748b;">' + esc(it.linkUrl || 'No link') + '</small></td><td>' + esc(it.priority) + '</td><td>' + statusBadge + '</td><td style="white-space:nowrap;">' + actions + '</td></tr>';
          }
          return '<tr>' +
            '<td><strong>' + esc(it.title) + '</strong><br><small style="color:#64748b;">' + esc(it.organization) + '</small></td>' +
            '<td>' + esc(it[m.date1Key] || '—') + '</td>' +
            '<td>' + fmtDate(it[m.date2Key]) + '</td>' +
            '<td>' + statusBadge + '</td>' +
            '<td style="white-space:nowrap;">' + actions + '</td>' +
          '</tr>';
        }).join('');
      })
      .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('notifications', 'Results, Admit Cards, Alerts & Messages');

    document.querySelectorAll('.tab-btn[data-sheet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        currentSheet = btn.getAttribute('data-sheet');
        updateFormVisibility();
        if (window.DSAdminApi.isConfigured()) loadCurrent();
      });
    });

    document.getElementById('simple-reset-btn').addEventListener('click', resetForm);

    document.getElementById('simple-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = META[currentSheet];
      var payload = {
        sheet: currentSheet,
        id: document.getElementById('item-id').value,
        title: document.getElementById('item-title').value.trim(),
        status: document.getElementById('item-status').value
      };
      if (m.isAnnouncement) {
        payload.linkUrl = document.getElementById('item-linkUrl').value.trim();
        payload.priority = document.getElementById('item-priority').value;
      } else {
        payload.organization = document.getElementById('item-org').value.trim();
        payload.officialUrl = document.getElementById('item-officialUrl').value.trim();
        payload[m.date1Key] = document.getElementById('item-date1').value.trim();
        payload[m.date2Key] = document.getElementById('item-date2').value.trim();
        payload.notes = document.getElementById('item-notes').value.trim();
      }
      window.DSAdminApi.call('saveSimpleItem', payload)
        .then(function () {
          window.DSAdminUI.toast('Saved to ' + m.label + '!', 'success');
          resetForm();
          loadCurrent();
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
    });

    document.getElementById('simple-tbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var id = btn.getAttribute('data-id');
      var m = META[currentSheet];

      if (act === 'mark-read') {
        window.DSAdminApi.call('updateContactStatus', { id: id, status: 'Read' })
          .then(function () { window.DSAdminUI.toast('Marked as read.', 'success'); loadCurrent(); });
      } else if (act === 'delete-msg') {
        if (!window.confirm('Delete this contact message?')) return;
        window.DSAdminApi.call('deleteContactMessage', { id: id })
          .then(function () { window.DSAdminUI.toast('Message deleted.', 'success'); loadCurrent(); });
      } else if (act === 'edit') {
        var it = items.find(function (x) { return x.id === id; });
        if (!it) return;
        document.getElementById('item-id').value = it.id;
        document.getElementById('item-title').value = it.title || '';
        document.getElementById('item-status').value = it.status || 'Published';
        if (m.isAnnouncement) {
          document.getElementById('item-linkUrl').value = it.linkUrl || '';
          document.getElementById('item-priority').value = it.priority || 'Normal';
        } else {
          document.getElementById('item-org').value = it.organization || '';
          document.getElementById('item-officialUrl').value = it.officialUrl || '';
          document.getElementById('item-date1').value = it[m.date1Key] || '';
          document.getElementById('item-date2').value = it[m.date2Key] ? String(it[m.date2Key]).slice(0, 10) : '';
          document.getElementById('item-notes').value = it.notes || '';
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'delete') {
        if (!window.confirm('Delete this entry?')) return;
        window.DSAdminApi.call('deleteSimpleItem', { sheet: currentSheet, id: id })
          .then(function () { window.DSAdminUI.toast('Deleted.', 'success'); loadCurrent(); });
      }
    });

    updateFormVisibility();
    window.DSAdminAuth.requireAuth(function (ctx) {
      if (!ctx.unconfigured) loadCurrent();
    });
  });
})();
