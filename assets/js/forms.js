/**
 * Digital Suchna - Public E - Service Form (Offline Forms) Page
 * Fast viewport-first rendering:
 *  - Fetches ONLY OfflineForms (getForms) first instead of blocking on getBootstrap
 *  - Uses Stale-While-Revalidate cache for 0ms repeat opens
 *  - Renders only the visible batch for mobile (3), tablet (4), or laptop (6) first
 *  - Progressively appends remaining forms on scroll (IntersectionObserver) or button click
 */
(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var perf = window.DSPerf;
  var allForms = [];
  var lastSig = '';
  var listController = null;
  var searchDebounce = null;
  var ACCENTS = ['', 'accent-orange', 'accent-emerald'];
  var ICONS = ['fa-file-pdf', 'fa-file-lines', 'fa-file-signature'];

  function isTruthy(val) {
    return val === true || String(val).toLowerCase() === 'true';
  }

  function parseDriveLinks(rawUrl) {
    var url = String(rawUrl || '').trim();
    if (!url) return { viewUrl: '#', downloadUrl: '#', isDrive: false };

    var docMatch = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/i);
    if (docMatch) {
      var kind = docMatch[1].toLowerCase();
      var docId = docMatch[2];
      return {
        isDrive: true,
        viewUrl: 'https://docs.google.com/' + kind + '/d/' + docId + '/preview',
        downloadUrl: 'https://docs.google.com/' + kind + '/d/' + docId + '/export?format=pdf'
      };
    }

    var fileMatch = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([A-Za-z0-9_-]{10,})/i);
    if (fileMatch) {
      var fid = fileMatch[1];
      return {
        isDrive: true,
        viewUrl: 'https://drive.google.com/file/d/' + fid + '/view',
        downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fid
      };
    }

    var clean = safeUrl(url);
    return { isDrive: false, viewUrl: clean, downloadUrl: clean };
  }

  function normalizeForms(forms) {
    return (forms || []).filter(function (f) {
      var st = String(f.status || 'Published').toLowerCase();
      return st === 'published' && f.formName && f.formUrl && safeUrl(f.formUrl) !== '#';
    }).sort(function (a, b) {
      var oa = Number(a.sortOrder) || 999;
      var ob = Number(b.sortOrder) || 999;
      if (oa !== ob) return oa - ob;
      return (new Date(b.updatedAt || b.createdAt || 0).getTime() || 0) - (new Date(a.updatedAt || a.createdAt || 0).getTime() || 0);
    });
  }

  function renderFormCard(f, idx, isEager) {
    var showView = isTruthy(f.showView);
    var showDownload = isTruthy(f.showDownload);
    if (!showView && !showDownload) {
      showView = true;
      showDownload = true;
    }
    var links = parseDriveLinks(f.formUrl);
    var accentCls = ACCENTS[idx % ACCENTS.length];
    var iconCls = ICONS[idx % ICONS.length];
    var numStr = String(idx + 1).padStart(2, '0');
    var singleCls = (showView && showDownload) ? '' : ' single';
    var eagerCls = isEager ? ' is-eager' : '';

    var actionsHtml = '';
    if (showView) {
      actionsHtml += '<a class="esf-btn esf-btn-view" href="' + esc(links.viewUrl) + '" target="_blank" rel="noopener noreferrer">' +
        '<i class="fa-regular fa-eye"></i> View Form</a>';
    }
    if (showDownload) {
      actionsHtml += '<a class="esf-btn esf-btn-download" href="' + esc(links.downloadUrl) + '" target="_blank" rel="noopener noreferrer"' +
        (links.isDrive ? '' : ' download') + '>' +
        '<i class="fa-solid fa-download"></i> Download Form</a>';
    }

    return '<article class="esf-card ' + accentCls + eagerCls + '">' +
      '<div class="esf-card-top">' +
        '<span class="esf-card-icon"><i class="fa-solid ' + iconCls + '"></i></span>' +
        '<div class="esf-card-badges">' +
          '<span class="esf-num-badge">Form #' + numStr + '</span>' +
          (links.isDrive ? '<span class="esf-source-badge"><i class="fa-brands fa-google-drive"></i> Drive PDF</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="esf-card-body">' +
        '<h2 class="esf-card-title">' + esc(f.formName || 'Offline Form') + '</h2>' +
        (f.description
          ? '<p class="esf-card-desc">' + esc(f.description) + '</p>'
          : '<p class="esf-card-desc is-muted">Click below to view or download this official offline form.</p>') +
      '</div>' +
      '<div class="esf-card-actions' + singleCls + '">' + actionsHtml + '</div>' +
    '</article>';
  }

  function renderGrid() {
    var grid = document.getElementById('esf-grid');
    var noMatch = document.getElementById('esf-no-match');
    var countEl = document.getElementById('esf-result-count');
    var loadMoreEl = document.getElementById('esf-load-more');
    var searchEl = document.getElementById('esf-search-input');
    var q = searchEl ? (searchEl.value || '').trim().toLowerCase() : '';

    var filtered = allForms.filter(function (f) {
      if (!q) return true;
      return [f.formName, f.description].join(' ').toLowerCase().indexOf(q) !== -1;
    });

    if (listController) {
      listController.destroy();
      listController = null;
    }

    if (countEl) {
      countEl.textContent = q
        ? ('Showing ' + filtered.length + ' of ' + allForms.length + ' forms')
        : (allForms.length + (allForms.length === 1 ? ' Form Available' : ' Forms Available'));
    }

    if (!filtered.length) {
      grid.innerHTML = '';
      if (loadMoreEl) { loadMoreEl.innerHTML = ''; loadMoreEl.hidden = true; }
      noMatch.hidden = false;
      return;
    }

    noMatch.hidden = true;

    if (perf && perf.renderProgressiveList) {
      listController = perf.renderProgressiveList({
        container: grid,
        loadMoreContainer: loadMoreEl,
        items: filtered,
        kind: 'forms',
        itemLabel: 'forms',
        renderItem: renderFormCard
      });
    } else {
      grid.innerHTML = filtered.map(function (f, i) { return renderFormCard(f, i, i < 6); }).join('');
    }
  }

  function formsSignature(forms) {
    try { return JSON.stringify(forms); } catch (e) { return String(Date.now()); }
  }

  function showFormsState(forms) {
    var loadingEl = document.getElementById('esf-loading');
    var emptyEl = document.getElementById('esf-empty');
    var contentEl = document.getElementById('esf-content');

    var normalized = normalizeForms(forms);
    var sig = formsSignature(normalized);
    if (lastSig && sig === lastSig && loadingEl.hidden) {
      return; // No changes from background revalidation; avoid unnecessary repaint
    }
    lastSig = sig;
    allForms = normalized;
    loadingEl.hidden = true;

    if (!allForms.length) {
      if (listController) { listController.destroy(); listController = null; }
      emptyEl.hidden = false;
      contentEl.hidden = true;
      return;
    }

    emptyEl.hidden = true;
    contentEl.hidden = false;
    document.getElementById('esf-total-count').textContent = String(allForms.length);
    document.getElementById('esf-toolbar').hidden = allForms.length < 2;
    renderGrid();
  }

  function paintSkeleton() {
    var skelGrid = document.getElementById('esf-skel-grid');
    if (skelGrid && perf && perf.skeletonForms) {
      skelGrid.innerHTML = perf.skeletonForms();
    }
  }

  function startFastLoad() {
    paintSkeleton();

    // Paint clean header/footer immediately without waiting for any API call
    if (window.DSLayout && window.DSLayout.initShell) {
      window.DSLayout.initShell();
    }

    var searchInput = document.getElementById('esf-search-input');
    var clearBtn = document.getElementById('esf-clear-search');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        if (searchDebounce) window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(renderGrid, 100);
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        searchInput.value = '';
        renderGrid();
        searchInput.focus();
      });
    }

    var formsReady = false;
    var loadBootstrapLater = function () {
      var run = function () {
        window.DSLayout.initLayout({
          deferExtras: true,
          onUpdate: function (fresh) {
            if (fresh && Array.isArray(fresh.forms)) {
              showFormsState(fresh.forms);
            }
          }
        }).then(function (data) {
          if (!formsReady && data && Array.isArray(data.forms)) {
            formsReady = true;
            showFormsState(data.forms);
          }
        });
      };
      if (perf && perf.whenIdle) {
        perf.whenIdle(run, 1200);
      } else {
        window.setTimeout(run, 150);
      }
    };

    // Priority #1: Fetch ONLY OfflineForms first for fast mobile & laptop open
    if (window.DSApi && window.DSApi.fetchForms) {
      window.DSApi.fetchForms({
        onUpdate: function (freshForms) {
          formsReady = true;
          showFormsState(freshForms);
        }
      }).then(function (forms) {
        formsReady = true;
        showFormsState(forms);
        loadBootstrapLater();
      }).catch(function () {
        // Fallback: load forms via bootstrap if dedicated endpoint fails
        window.DSLayout.initLayout({ deferExtras: true }).then(function (data) {
          formsReady = true;
          showFormsState(data && data.forms ? data.forms : []);
        });
      });
    } else {
      window.DSLayout.initLayout({ deferExtras: true }).then(function (data) {
        formsReady = true;
        showFormsState(data && data.forms ? data.forms : []);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startFastLoad);
  } else {
    startFastLoad();
  }
})();
