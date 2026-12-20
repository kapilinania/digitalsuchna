(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var fmtDate = window.DSSanitize.formatDate;
  var jobs = [];

  var FIELDS = [
    'id', 'slug', 'organizationName', 'recruitmentName', 'postName',
    'jobScope', 'state',
    'totalVacancies', 'qualification', 'applicationStartDate',
    'applicationLastDate', 'applicationFee', 'ageLimit', 'selectionProcess',
    'salary', 'importantDates', 'vacancyDetails', 'howToApply',
    'requiredDocuments', 'notificationPdfUrl', 'applyOnlineUrl',
    'officialWebsiteUrl', 'importantInstructions', 'categorySlug', 'status'
  ];

  function resetForm() {
    document.getElementById('job-form').reset();
    document.getElementById('job-id').value = '';
    document.getElementById('job-form-title').textContent = 'Add Government Job Notification';
  }

  function renderTable() {
    var tbody = document.getElementById('jobs-tbody');
    if (!jobs.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:22px;">No job notifications added yet.</td></tr>';
      return;
    }
    tbody.innerHTML = jobs.map(function (j) {
      var stLow = String(j.status || 'Published').toLowerCase();
      return '<tr>' +
        '<td><strong>' + esc(j.recruitmentName || j.postName) + '</strong><br><small style="color:#64748b;">' + esc(j.organizationName) + ' &bull; /' + esc(j.slug) + '/</small></td>' +
        '<td>' + esc(j.totalVacancies || '—') + '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(j.applicationLastDate) + '</td>' +
        '<td><span class="badge ' + (stLow === 'published' ? 'badge-published' : 'badge-draft') + '">' + esc(j.status) + '</span></td>' +
        '<td style="white-space:nowrap;">' +
          '<button class="btn btn-navy btn-sm" data-act="edit" data-id="' + esc(j.id) + '" title="Edit"><i class="fa-solid fa-pen"></i></button> ' +
          '<button class="btn btn-outline btn-sm" data-act="export" data-id="' + esc(j.id) + '" title="Export Static SEO HTML"><i class="fa-solid fa-file-code"></i></button> ' +
          '<button class="btn btn-danger btn-sm" data-act="delete" data-id="' + esc(j.id) + '" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function loadJobs() {
    window.DSAdminApi.call('listJobs', {})
      .then(function (d) { jobs = d.jobs || []; renderTable(); })
      .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('jobs', 'Government Job Notifications');

    // Populate Indian States & UTs dropdown
    var stateSel = document.getElementById('job-state');
    if (stateSel && window.DSStates) {
      stateSel.innerHTML = '<option value="All India">All India (Central)</option>' +
        window.DSStates.STATES.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (s) {
          return '<option value="' + esc(s.name) + '">' + esc(s.name) + ' (' + esc(s.type) + ')</option>';
        }).join('');
    }
    var scopeSel = document.getElementById('job-jobScope');
    if (scopeSel && stateSel) {
      scopeSel.addEventListener('change', function () {
        if (this.value === 'Central') stateSel.value = 'All India';
        else if (stateSel.value === 'All India') stateSel.value = 'Rajasthan';
      });
    }

    document.getElementById('job-recruitmentName').addEventListener('input', function () {
      if (!document.getElementById('job-id').value) {
        document.getElementById('job-slug').value = window.DSSanitize.slugify(this.value);
      }
    });

    document.getElementById('job-reset-btn').addEventListener('click', resetForm);

    document.getElementById('btn-upload-pdf').addEventListener('click', function () {
      window.DSAdminUI.uploadFileToDrive(
        document.getElementById('job-pdf-file'),
        document.getElementById('job-notificationPdfUrl'),
        this
      );
    });

    document.getElementById('job-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {};
      FIELDS.forEach(function (f) {
        var el = document.getElementById('job-' + f);
        if (el) payload[f] = el.value.trim();
      });
      payload.isFeatured = document.getElementById('job-isFeatured').checked;
      payload.isBreaking = document.getElementById('job-isBreaking').checked;

      window.DSAdminApi.call('saveJob', payload)
        .then(function () {
          window.DSAdminUI.toast('Job notification saved!', 'success');
          resetForm();
          loadJobs();
        })
        .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
    });

    document.getElementById('jobs-tbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var job = jobs.find(function (j) { return j.id === id; });
      if (!job) return;
      var act = btn.getAttribute('data-act');

      if (act === 'edit') {
        FIELDS.forEach(function (f) {
          var el = document.getElementById('job-' + f);
          if (el) el.value = job[f] || '';
        });
        document.getElementById('job-isFeatured').checked = job.isFeatured === true || String(job.isFeatured).toLowerCase() === 'true';
        document.getElementById('job-isBreaking').checked = job.isBreaking === true || String(job.isBreaking).toLowerCase() === 'true';
        document.getElementById('job-form-title').textContent = 'Edit Job Notification';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'export') {
        var html = window.DSAdminAuth.generateStaticJobHtml(job);
        window.DSAdminAuth.downloadFile(job.slug + '-index.html', html, 'text/html;charset=utf-8');
        window.DSAdminUI.toast('Static SEO job page downloaded! Place at /' + job.slug + '/index.html.', 'success');
      } else if (act === 'delete') {
        if (!window.confirm('Delete job "' + (job.recruitmentName || job.postName) + '"?')) return;
        window.DSAdminApi.call('deleteJob', { id: id })
          .then(function () { window.DSAdminUI.toast('Job deleted.', 'success'); loadJobs(); })
          .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      }
    });

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (!ctx.unconfigured) loadJobs();
    });
  });
})();
