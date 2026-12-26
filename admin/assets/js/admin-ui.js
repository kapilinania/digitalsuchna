/**
 * Digital Suchna - Admin Shell UI (Sidebar, Topbar, Toasts, Drive Upload Helper)
 */
(function (window) {
  'use strict';

  var NAV = [
    { group: 'Overview' },
    { href: 'dashboard.html', icon: 'fa-gauge-high', label: 'Dashboard', key: 'dashboard' },
    { group: 'Content' },
    { href: 'articles.html', icon: 'fa-newspaper', label: 'All Articles', key: 'articles' },
    { href: 'add-article.html', icon: 'fa-pen-to-square', label: 'Add / Edit Article', key: 'add-article' },
    { href: 'jobs.html', icon: 'fa-briefcase', label: 'Job Notifications', key: 'jobs' },
    { href: 'forms.html', icon: 'fa-file-pdf', label: 'E - Service Forms', key: 'forms' },
    { href: 'categories.html', icon: 'fa-tags', label: 'Categories', key: 'categories' },
    { group: 'Portal Updates' },
    { href: 'notifications.html', icon: 'fa-bell', label: 'Results, Admit & Alerts', key: 'notifications' },
    { href: 'notifications.html?tab=Videos', icon: 'fa-brands fa-youtube', label: 'YouTube Videos', key: 'videos' },
    { href: 'notifications.html?tab=Advertisements', icon: 'fa-bullhorn', label: 'Advertisements', key: 'ads' },
    { group: 'System' },
    { href: 'settings.html', icon: 'fa-gear', label: 'Website Settings', key: 'settings' }
  ];

  function mountShell(activeKey, pageTitle) {
    if (window.DSThemes) window.DSThemes.applyTheme(window.DSThemes.getSavedTheme(), false);
    var sidebar = document.getElementById('ds-admin-sidebar');
    if (sidebar) {
      var navHtml = NAV.map(function (it) {
        if (it.group) return '<div class="sidebar-nav-label">' + it.group + '</div>';
        return '<a href="' + it.href + '" class="' + (it.key === activeKey ? 'active' : '') + '"><i class="fa-solid ' + it.icon + '"></i> ' + it.label + '</a>';
      }).join('');
      sidebar.innerHTML =
        '<a href="dashboard.html" class="sidebar-brand">' +
          '<img src="../assets/logo/logo.webp" alt="Digital Suchna">' +
          '<div><strong>Digital Suchna</strong><span>Admin Console</span></div>' +
        '</a>' +
        '<nav class="sidebar-nav">' + navHtml + '</nav>' +
        '<div class="sidebar-footer">' +
          '<a class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.08);color:#fff;border-color:rgba(255,255,255,0.2);" href="../" target="_blank"><i class="fa-solid fa-up-right-from-square"></i> View Live Site</a>' +
          '<button type="button" class="btn btn-danger btn-sm" id="admin-logout-btn"><i class="fa-solid fa-right-from-bracket"></i> Sign Out</button>' +
        '</div>';
    }

    var topbar = document.getElementById('ds-admin-topbar');
    if (topbar) {
      topbar.innerHTML =
        '<div class="topbar-left">' +
          '<button type="button" class="sidebar-toggle-btn" id="admin-sidebar-toggle" aria-label="Toggle sidebar"><i class="fa-solid fa-bars"></i></button>' +
          '<h1>' + pageTitle + '</h1>' +
        '</div>' +
        '<div class="topbar-right">' +
          '<span class="admin-user-chip" id="admin-user-chip"><i class="fa-solid fa-user-shield"></i> Admin</span>' +
          '<a href="add-article.html" class="btn btn-primary btn-sm"><i class="fa-solid fa-plus"></i> New Article</a>' +
        '</div>';
    }

    var toggle = document.getElementById('admin-sidebar-toggle');
    if (toggle && sidebar) {
      toggle.addEventListener('click', function () {
        sidebar.classList.toggle('open');
      });
    }

    var logoutBtn = document.getElementById('admin-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        window.DSAdminAuth.logout();
      });
    }

    if (!document.getElementById('ds-toast-container')) {
      var tc = document.createElement('div');
      tc.id = 'ds-toast-container';
      tc.className = 'toast-container';
      document.body.appendChild(tc);
    }
  }

  function toast(message, type) {
    var tc = document.getElementById('ds-toast-container');
    if (!tc) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    tc.appendChild(el);
    setTimeout(function () { el.remove(); }, 4000);
  }

  function uploadFileToDrive(fileInput, targetUrlInput, btnEl, onSuccess) {
    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
      toast('Please choose a file first.', 'error');
      return;
    }
    var file = fileInput.files[0];
    if (file.size > 5 * 1024 * 1024) {
      toast('File must be smaller than 5 MB.', 'error');
      return;
    }
    var validator = fileInput.__dsImgValidator;
    if (validator && file.type && file.type.indexOf('image/') === 0 && !validator.isValid()) {
      var res = validator.getLastResult();
      var wantOpt = window.confirm(
        'Image size warning!\nYour image is ' + res.width + ' × ' + res.height + ' px.\n' +
        'Allowed range: ' + res.preset.minW + '–' + res.preset.maxW + ' × ' + res.preset.minH + '–' + res.preset.maxH + ' px.\n\n' +
        'Click OK to open the Resize & Optimize Tool first (recommended), or Cancel to upload anyway?'
      );
      if (wantOpt) {
        validator.openOptimizer();
        return;
      }
    }
    var reader = new FileReader();
    var origBtnHtml = btnEl ? btnEl.innerHTML : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Uploading...';
    }
    reader.onload = function () {
      var base64 = String(reader.result || '').split(',')[1] || '';
      window.DSAdminApi.call('uploadFile', {
        fileName: file.name,
        mimeType: file.type,
        base64Data: base64
      })
        .then(function (resp) {
          var finalUrl = resp.url || resp.viewUrl;
          if (targetUrlInput) {
            targetUrlInput.value = finalUrl;
            targetUrlInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (typeof onSuccess === 'function') onSuccess(resp, finalUrl);
          toast('Uploaded to Google Drive successfully!', 'success');
        })
        .catch(function (err) {
          toast('Upload failed: ' + err.message, 'error');
        })
        .finally(function () {
          if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerHTML = origBtnHtml || '<i class="fa-solid fa-cloud-arrow-up"></i> Upload to Drive';
          }
        });
    };
    reader.readAsDataURL(file);
  }

  window.DSAdminUI = {
    mountShell: mountShell,
    toast: toast,
    uploadFileToDrive: uploadFileToDrive
  };
})(window);
