(function () {
  'use strict';

  var quill;
  var editingId = '';
  var links = [];
  var slugTouched = false;
  var editorMode = 'quill'; // 'quill' | 'visual' | 'html'
  var lastFocusedCell = null;
  var lastQuillRange = null;
  var lastVisualRange = null;
  var lastHtmlRange = { start: 0, end: 0 };
  var swatchTarget = 'color'; // 'color' | 'background'
  var SAVED_COLORS_KEY = 'ds_editor_saved_colors_v1';
  var DEFAULT_SAVED_COLORS = ['#0B1F3A', '#EA580C', '#DC2626', '#047857', '#1D4ED8', '#7C3AED', '#FEF08A', '#DCFCE7'];

  function normalizeHex(input) {
    var s = String(input || '').trim().toUpperCase();
    if (!s) return '';
    if (s[0] !== '#') s = '#' + s;
    if (/^#[0-9A-F]{3}$/.test(s)) {
      return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    return /^#[0-9A-F]{6}$/.test(s) ? s : '';
  }

  function loadSavedColors() {
    try {
      var raw = window.localStorage.getItem(SAVED_COLORS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map(normalizeHex).filter(Boolean);
        }
      }
    } catch (e) {}
    return DEFAULT_SAVED_COLORS.slice();
  }

  var savedColors = loadSavedColors();

  function persistSavedColors() {
    try {
      window.localStorage.setItem(SAVED_COLORS_KEY, JSON.stringify(savedColors));
    } catch (e) {}
  }

  function saveColorForFuture(colorHex, silent) {
    var hex = normalizeHex(colorHex);
    if (!hex) return false;
    var exists = savedColors.indexOf(hex) !== -1;
    if (!exists) {
      savedColors.unshift(hex);
      if (savedColors.length > 30) savedColors = savedColors.slice(0, 30);
      persistSavedColors();
      renderSavedColors();
      if (!silent) window.DSAdminUI.toast('Color ' + hex + ' saved for future articles!', 'success');
    } else if (!silent) {
      window.DSAdminUI.toast('Color ' + hex + ' is already in Saved Colors.', 'info');
    }
    return true;
  }

  function removeSavedColor(hex) {
    savedColors = savedColors.filter(function (c) { return c !== hex; });
    persistSavedColors();
    renderSavedColors();
  }

  function renderSavedColors() {
    var box = document.getElementById('saved-colors-list');
    if (!box) return;
    if (!savedColors.length) {
      box.innerHTML = '<span class="form-hint" style="margin:0;">Pick any color and click Save Color.</span>';
      return;
    }
    var esc = window.DSSanitize.escapeHtml;
    box.innerHTML = savedColors.map(function (hex) {
      return '<span class="saved-color-chip">' +
        '<button type="button" class="saved-color-swatch" data-color="' + esc(hex) + '" style="background:' + esc(hex) + ';" title="Apply ' + esc(hex) + '"></button>' +
        '<button type="button" class="saved-color-remove" data-rm-color="' + esc(hex) + '" title="Remove ' + esc(hex) + '">&times;</button>' +
      '</span>';
    }).join('');
  }

  function captureActiveSelection() {
    if (editorMode === 'quill' && quill) {
      var qr = quill.getSelection();
      if (qr) lastQuillRange = { index: qr.index, length: qr.length };
    } else if (editorMode === 'visual') {
      var ve = document.getElementById('visual-table-editor');
      var sel = window.getSelection();
      if (ve && sel && sel.rangeCount > 0) {
        var r = sel.getRangeAt(0);
        if (ve.contains(r.commonAncestorContainer)) {
          lastVisualRange = r.cloneRange();
        }
      }
    } else if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      if (he) {
        lastHtmlRange = { start: he.selectionStart || 0, end: he.selectionEnd || 0 };
      }
    }
  }

  function applyColorToEditor(type, rawHex, autoSave) {
    var hex = normalizeHex(rawHex);
    if (!hex) {
      window.DSAdminUI.toast('Enter a valid hex color (e.g. #EA580C).', 'error');
      return;
    }
    var isBg = type === 'background';
    if (autoSave) saveColorForFuture(hex, true);

    if (editorMode === 'quill' && quill) {
      quill.focus();
      if (lastQuillRange) {
        quill.setSelection(lastQuillRange.index, lastQuillRange.length, 'silent');
      }
      quill.format(isBg ? 'background' : 'color', hex);
      var updated = quill.getSelection();
      if (updated) lastQuillRange = { index: updated.index, length: updated.length };
      return;
    }

    if (editorMode === 'visual') {
      var ve = document.getElementById('visual-table-editor');
      ve.focus();
      var sel = window.getSelection();
      if (lastVisualRange && ve.contains(lastVisualRange.commonAncestorContainer)) {
        sel.removeAllRanges();
        sel.addRange(lastVisualRange);
      }
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        window.DSAdminUI.toast('Select text inside the article body first to apply color.', 'info');
        return;
      }
      try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
      var ok = document.execCommand(isBg ? 'hiliteColor' : 'foreColor', false, hex);
      if (!ok) {
        var r = sel.getRangeAt(0);
        var span = document.createElement('span');
        span.style[isBg ? 'backgroundColor' : 'color'] = hex;
        span.appendChild(r.extractContents());
        r.insertNode(span);
        sel.removeAllRanges();
        var nr = document.createRange();
        nr.selectNodeContents(span);
        sel.addRange(nr);
      }
      if (sel.rangeCount > 0) lastVisualRange = sel.getRangeAt(0).cloneRange();
      return;
    }

    if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      var start = typeof he.selectionStart === 'number' ? he.selectionStart : lastHtmlRange.start;
      var end = typeof he.selectionEnd === 'number' ? he.selectionEnd : lastHtmlRange.end;
      var prop = isBg ? 'background-color' : 'color';
      var selected = he.value.slice(start, end);
      var wrapped = '<span style="' + prop + ': ' + hex + ';">' + (selected || 'Colored text') + '</span>';
      he.value = he.value.slice(0, start) + wrapped + he.value.slice(end);
      he.focus();
      he.setSelectionRange(start, start + wrapped.length);
      lastHtmlRange = { start: start, end: start + wrapped.length };
    }
  }

  function clearColorFromEditor() {
    if (editorMode === 'quill' && quill) {
      quill.focus();
      if (lastQuillRange) quill.setSelection(lastQuillRange.index, lastQuillRange.length, 'silent');
      quill.format('color', false);
      quill.format('background', false);
      return;
    }
    if (editorMode === 'visual') {
      var ve = document.getElementById('visual-table-editor');
      ve.focus();
      var sel = window.getSelection();
      if (lastVisualRange && ve.contains(lastVisualRange.commonAncestorContainer)) {
        sel.removeAllRanges();
        sel.addRange(lastVisualRange);
      }
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        window.DSAdminUI.toast('Select colored text first to clear color.', 'info');
        return;
      }
      try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
      document.execCommand('foreColor', false, 'inherit');
      document.execCommand('hiliteColor', false, 'transparent');
      return;
    }
    if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      var start = he.selectionStart || 0;
      var end = he.selectionEnd || 0;
      if (end > start) {
        var piece = he.value.slice(start, end)
          .replace(/<span[^>]*style="[^"]*(?:color|background-color)[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '$1');
        he.value = he.value.slice(0, start) + piece + he.value.slice(end);
      }
    }
  }

  function updateCoverPreview(url, boxId, imgId, placeholderId, clearBtnId) {
    var box = document.getElementById(boxId);
    var img = document.getElementById(imgId);
    var placeholder = document.getElementById(placeholderId);
    var clearBtn = clearBtnId ? document.getElementById(clearBtnId) : null;
    if (!box || !img || !placeholder) return;

    var trimmed = String(url || '').trim();
    if (!trimmed || window.DSSanitize.sanitizeUrl(trimmed) === '#') {
      box.classList.remove('has-image');
      img.hidden = true;
      img.removeAttribute('src');
      placeholder.hidden = false;
      placeholder.innerHTML = '<i class="fa-regular fa-image"></i><span>16:9 Cover Preview (auto-fits area)</span>';
      if (clearBtn) clearBtn.hidden = true;
      return;
    }

    img.onload = function () {
      box.classList.add('has-image');
      img.hidden = false;
      placeholder.hidden = true;
      if (clearBtn) clearBtn.hidden = false;
    };
    img.onerror = function () {
      box.classList.remove('has-image');
      img.hidden = true;
      placeholder.hidden = false;
      placeholder.innerHTML = '<i class="fa-solid fa-triangle-exclamation" style="color:#dc2626;"></i><span>Could not load image preview. Check URL or Drive sharing.</span>';
      if (clearBtn) clearBtn.hidden = false;
    };
    img.src = window.DSSanitize.sanitizeUrl(trimmed);
  }

  function fitModeToClass(fitMode) {
    if (fitMode === 'cover-top') return 'ds-img-pos-top';
    if (fitMode === 'cover-bottom') return 'ds-img-pos-bottom';
    if (fitMode === 'contain') return 'ds-img-fit-contain';
    return '';
  }

  function hasComplexHtml(html) {
    return /<(table|details|iframe)\b/i.test(String(html || ''));
  }

  function getBodyHtml() {
    if (editorMode === 'visual') {
      var ve = document.getElementById('visual-table-editor');
      return ve ? ve.innerHTML : '';
    }
    if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      return he ? he.value : '';
    }
    return quill ? quill.root.innerHTML : '';
  }

  function switchEditorMode(nextMode, skipSync) {
    if (nextMode === editorMode && !skipSync) return;
    var currentHtml = skipSync ? null : getBodyHtml();

    if (!skipSync && nextMode === 'quill' && hasComplexHtml(currentHtml)) {
      var ok = window.confirm('Simple (Quill) editor strips <table> tags. Switch anyway? (Tip: Stay on Table / Visual to keep tables intact.)');
      if (!ok) return;
    }

    editorMode = nextMode;
    document.getElementById('quill-wrap').hidden = nextMode !== 'quill';
    document.getElementById('visual-table-wrap').hidden = nextMode !== 'visual';
    document.getElementById('html-code-wrap').hidden = nextMode !== 'html';

    document.querySelectorAll('[data-editor-mode]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-editor-mode') === nextMode);
    });

    if (!skipSync && currentHtml !== null) {
      applyHtmlToActiveEditor(currentHtml);
    }
  }

  function applyHtmlToActiveEditor(html) {
    var safe = window.DSSanitize.sanitizeHtml(html || '');
    if (editorMode === 'visual') {
      document.getElementById('visual-table-editor').innerHTML = safe;
    } else if (editorMode === 'html') {
      document.getElementById('html-code-editor').value = safe;
    } else if (quill) {
      quill.setContents([]);
      if (safe) quill.clipboard.dangerouslyPasteHTML(safe);
    }
  }

  function setBodyHtmlSmart(html) {
    var safe = window.DSSanitize.sanitizeHtml(html || '');
    if (hasComplexHtml(safe)) {
      switchEditorMode('visual', true);
    }
    applyHtmlToActiveEditor(safe);
  }

  function renderLinksRows() {
    var box = document.getElementById('important-links-list');
    if (!links.length) {
      box.innerHTML = '<p class="form-hint">No important links added yet.</p>';
      return;
    }
    box.innerHTML = links.map(function (l, i) {
      return '<div class="form-grid-2" style="margin-bottom:8px;align-items:center;grid-template-columns:1fr 1.2fr auto;">' +
        '<input type="text" class="form-control" data-idx="' + i + '" data-k="label" value="' + window.DSSanitize.escapeHtml(l.label) + '" placeholder="Label (e.g. Official PDF)">' +
        '<input type="url" class="form-control" data-idx="' + i + '" data-k="url" value="' + window.DSSanitize.escapeHtml(l.url) + '" placeholder="https://...">' +
        '<button type="button" class="btn btn-danger btn-sm" data-rm="' + i + '"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
  }

  function collectFormPayload(overrideStatus) {
    var title = document.getElementById('art-title').value.trim();
    var slug = document.getElementById('art-slug').value.trim() || window.DSSanitize.slugify(title);
    var status = overrideStatus || document.getElementById('art-status').value;
    var cleanLinks = links.filter(function (l) { return l.label.trim() && l.url.trim(); });

    return {
      id: editingId,
      title: title,
      slug: slug,
      categorySlug: document.getElementById('art-category').value,
      shortDescription: document.getElementById('art-excerpt').value.trim(),
      contentHtml: window.DSSanitize.sanitizeHtml(getBodyHtml()),
      featuredImage: document.getElementById('art-image').value.trim(),
      youtubeUrl: (document.getElementById('art-youtube') || {}).value ? document.getElementById('art-youtube').value.trim() : '',
      seoTitle: document.getElementById('art-seo-title').value.trim(),
      metaDescription: document.getElementById('art-meta-desc').value.trim(),
      keywords: document.getElementById('art-keywords').value.trim(),
      tags: document.getElementById('art-tags').value.trim(),
      importantLinks: JSON.stringify(cleanLinks),
      isFeatured: document.getElementById('art-featured').checked,
      isBreaking: document.getElementById('art-breaking').checked,
      author: document.getElementById('art-author').value.trim() || 'Digital Suchna',
      status: status,
      scheduledAt: document.getElementById('art-scheduled').value
    };
  }

  function saveArticle(overrideStatus) {
    var payload = collectFormPayload(overrideStatus);
    if (!payload.title) {
      window.DSAdminUI.toast('Please enter an article title.', 'error');
      return;
    }
    if (!window.DSAdminApi.isConfigured()) {
      window.DSAdminUI.toast('Connect Google Apps Script URL in assets/js/config.js first.', 'error');
      return;
    }

    window.DSAdminApi.call('saveArticle', payload)
      .then(function (data) {
        editingId = data.article.id;
        document.getElementById('art-slug').value = data.article.slug;
        document.getElementById('art-status').value = data.article.status;
        window.DSAdminUI.toast('Article saved (' + data.article.status + ')!', 'success');
      })
      .catch(function (err) {
        window.DSAdminUI.toast('Save failed: ' + err.message, 'error');
      });
  }

  function populateEditor(a) {
    editingId = a.id || '';
    document.getElementById('art-title').value = a.title || '';
    document.getElementById('art-slug').value = a.slug || '';
    slugTouched = true;
    document.getElementById('art-category').value = a.categorySlug || 'education-news';
    document.getElementById('art-excerpt').value = a.shortDescription || '';
    setBodyHtmlSmart(a.contentHtml || '');
    document.getElementById('art-image').value = a.featuredImage || '';
    updateCoverPreview(a.featuredImage || '', 'featured-img-preview', 'featured-img-el', 'featured-img-placeholder', 'btn-clear-featured-img');
    var ytEl = document.getElementById('art-youtube');
    if (ytEl) ytEl.value = a.youtubeUrl || '';
    document.getElementById('art-seo-title').value = a.seoTitle || '';
    document.getElementById('art-meta-desc').value = a.metaDescription || '';
    document.getElementById('art-keywords').value = a.keywords || '';
    document.getElementById('art-tags').value = a.tags || '';
    document.getElementById('art-author').value = a.author || 'Digital Suchna';
    document.getElementById('art-status').value = a.status || 'Draft';
    document.getElementById('art-scheduled').value = a.scheduledAt ? String(a.scheduledAt).slice(0, 16) : '';
    document.getElementById('art-featured').checked = a.isFeatured === true || String(a.isFeatured).toLowerCase() === 'true';
    document.getElementById('art-breaking').checked = a.isBreaking === true || String(a.isBreaking).toLowerCase() === 'true';
    try { links = JSON.parse(a.importantLinks || '[]'); } catch (e) { links = []; }
    if (!Array.isArray(links)) links = [];
    renderLinksRows();
  }

  function insertSnippet(html) {
    if (editorMode === 'quill' && hasComplexHtml(html)) {
      // Automatically upgrade to Table / Visual mode so tables/FAQs/iframes aren't stripped by Quill 1.3.7!
      var prev = getBodyHtml();
      var cleanedPrev = prev === '<p><br></p>' ? '' : prev;
      switchEditorMode('visual', true);
      document.getElementById('visual-table-editor').innerHTML = window.DSSanitize.sanitizeHtml(cleanedPrev + html);
      window.DSAdminUI.toast('Switched to Table / Visual editor to keep formatting intact.', 'info');
      return;
    }
    if (editorMode === 'visual') {
      var ve = document.getElementById('visual-table-editor');
      ve.focus();
      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && ve.contains(sel.anchorNode)) {
        document.execCommand('insertHTML', false, html);
      } else {
        ve.insertAdjacentHTML('beforeend', html);
      }
      return;
    }
    if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      var start = he.selectionStart || he.value.length;
      var end = he.selectionEnd || he.value.length;
      he.value = he.value.slice(0, start) + '\n' + html + '\n' + he.value.slice(end);
      return;
    }
    if (!quill) return;
    var range = quill.getSelection(true) || { index: quill.getLength(), length: 0 };
    quill.clipboard.dangerouslyPasteHTML(range.index, html);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var params = new URLSearchParams(window.location.search);
    var idParam = params.get('id') || '';
    window.DSAdminUI.mountShell('add-article', idParam ? 'Edit Article' : 'Add New Article');

    if (window.Quill) {
      // Extend Quill Image blot so alt text and cover/position classes survive mode & save
      try {
        var BaseImage = window.Quill.import('formats/image');
        class DSImage extends BaseImage {
          static create(value) {
            var url = typeof value === 'string' ? value : (value && value.url) || '';
            var node = super.create(url);
            if (value && typeof value === 'object') {
              if (value.alt) node.setAttribute('alt', value.alt);
              if (value.className) node.setAttribute('class', value.className);
            }
            return node;
          }
          static value(node) {
            return node.getAttribute('src') || '';
          }
          static formats(node) {
            var fmts = {};
            if (node.hasAttribute('alt')) fmts.alt = node.getAttribute('alt');
            if (node.hasAttribute('class')) fmts.className = node.getAttribute('class');
            return fmts;
          }
          format(name, value) {
            if (name === 'alt' || name === 'className') {
              var attr = name === 'className' ? 'class' : 'alt';
              if (value) this.domNode.setAttribute(attr, value);
              else this.domNode.removeAttribute(attr);
            } else {
              super.format(name, value);
            }
          }
        }
        window.Quill.register(DSImage, true);
      } catch (e) {}

      quill = new window.Quill('#quill-editor', {
        theme: 'snow',
        placeholder: 'Write full article content in English or Hindi...',
        modules: {
          toolbar: {
            container: [
              [{ header: [1, 2, 3, false] }],
              ['bold', 'italic', 'underline', 'strike'],
              [{ color: [] }, { background: [] }],
              [{ list: 'ordered' }, { list: 'bullet' }],
              ['blockquote', 'link', 'image'],
              ['clean']
            ],
            handlers: {
              image: function () { openInsertImageModal(); }
            }
          }
        }
      });

      quill.on('selection-change', function (range) {
        if (range) lastQuillRange = { index: range.index, length: range.length };
      });
    }

    // Track selections in Visual Table & HTML editors so color picker never loses selection
    document.addEventListener('selectionchange', function () {
      if (editorMode === 'visual') captureActiveSelection();
    });
    var htmlEd = document.getElementById('html-code-editor');
    ['mouseup', 'keyup', 'select', 'blur'].forEach(function (ev) {
      htmlEd.addEventListener(ev, captureActiveSelection);
    });

    // Full Color Picker & Saved Colors Controls
    var textColorInput = document.getElementById('editor-text-color');
    var textHexInput = document.getElementById('editor-text-hex');
    var bgColorInput = document.getElementById('editor-bg-color');
    var bgHexInput = document.getElementById('editor-bg-hex');

    textColorInput.addEventListener('input', function () {
      textHexInput.value = this.value.toUpperCase();
    });
    textHexInput.addEventListener('change', function () {
      var h = normalizeHex(this.value);
      if (h) { textColorInput.value = h.toLowerCase(); this.value = h; }
    });
    bgColorInput.addEventListener('input', function () {
      bgHexInput.value = this.value.toUpperCase();
    });
    bgHexInput.addEventListener('change', function () {
      var h = normalizeHex(this.value);
      if (h) { bgColorInput.value = h.toLowerCase(); this.value = h; }
    });

    document.querySelectorAll('[data-swatch-target]').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        swatchTarget = btn.getAttribute('data-swatch-target');
        document.querySelectorAll('[data-swatch-target]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    ['btn-apply-text-color', 'btn-apply-bg-color', 'btn-save-color', 'btn-clear-color'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('mousedown', function (e) { e.preventDefault(); });
    });

    document.getElementById('btn-apply-text-color').addEventListener('click', function () {
      var hex = normalizeHex(textHexInput.value) || normalizeHex(textColorInput.value);
      if (hex) {
        textColorInput.value = hex.toLowerCase();
        textHexInput.value = hex;
      }
      applyColorToEditor('color', hex, true);
    });
    document.getElementById('btn-apply-bg-color').addEventListener('click', function () {
      var hex = normalizeHex(bgHexInput.value) || normalizeHex(bgColorInput.value);
      if (hex) {
        bgColorInput.value = hex.toLowerCase();
        bgHexInput.value = hex;
      }
      applyColorToEditor('background', hex, true);
    });
    document.getElementById('btn-save-color').addEventListener('click', function () {
      var activeHex = swatchTarget === 'background'
        ? (normalizeHex(bgHexInput.value) || normalizeHex(bgColorInput.value))
        : (normalizeHex(textHexInput.value) || normalizeHex(textColorInput.value));
      saveColorForFuture(activeHex, false);
    });
    document.getElementById('btn-clear-color').addEventListener('click', function () {
      clearColorFromEditor();
    });

    var savedListEl = document.getElementById('saved-colors-list');
    savedListEl.addEventListener('mousedown', function (e) {
      if (e.target.closest('button')) e.preventDefault();
    });
    savedListEl.addEventListener('click', function (e) {
      var rmBtn = e.target.closest('button[data-rm-color]');
      if (rmBtn) {
        removeSavedColor(rmBtn.getAttribute('data-rm-color'));
        return;
      }
      var swBtn = e.target.closest('button[data-color]');
      if (!swBtn) return;
      var hex = swBtn.getAttribute('data-color');
      if (swatchTarget === 'background') {
        bgColorInput.value = hex.toLowerCase();
        bgHexInput.value = hex;
      } else {
        textColorInput.value = hex.toLowerCase();
        textHexInput.value = hex;
      }
      applyColorToEditor(swatchTarget, hex, false);
    });
    renderSavedColors();

    // Insert Body Image Modal (Upload to Drive or URL with 16:9 cover preview)
    var imgModal = document.getElementById('img-insert-modal');
    var insImgUrl = document.getElementById('ins-img-url');
    var insImgFile = document.getElementById('ins-img-file');
    var insImgAlt = document.getElementById('ins-img-alt');
    var insImgFit = document.getElementById('ins-img-fit');
    var insImgPreviewEl = document.getElementById('ins-img-preview-el');

    function syncInsImgFitClass() {
      insImgPreviewEl.className = fitModeToClass(insImgFit.value);
    }

    function openInsertImageModal() {
      captureActiveSelection();
      insImgUrl.value = '';
      insImgFile.value = '';
      insImgAlt.value = '';
      insImgFit.value = 'cover-center';
      syncInsImgFitClass();
      updateCoverPreview('', 'ins-img-preview-box', 'ins-img-preview-el', 'ins-img-placeholder');
      imgModal.hidden = false;
    }

    function closeInsertImageModal() {
      imgModal.hidden = true;
    }

    document.getElementById('btn-ins-img').addEventListener('click', openInsertImageModal);
    document.getElementById('btn-close-img-modal').addEventListener('click', closeInsertImageModal);
    document.getElementById('btn-cancel-img-modal').addEventListener('click', closeInsertImageModal);
    imgModal.addEventListener('click', function (e) {
      if (e.target === imgModal) closeInsertImageModal();
    });

    insImgUrl.addEventListener('input', function () {
      updateCoverPreview(this.value, 'ins-img-preview-box', 'ins-img-preview-el', 'ins-img-placeholder');
    });
    insImgFit.addEventListener('change', syncInsImgFitClass);
    document.getElementById('btn-ins-img-upload').addEventListener('click', function () {
      window.DSAdminUI.uploadFileToDrive(insImgFile, insImgUrl, this);
    });
    document.getElementById('btn-confirm-insert-img').addEventListener('click', function () {
      var rawUrl = insImgUrl.value.trim();
      var safeSrc = window.DSSanitize.sanitizeUrl(rawUrl);
      if (!rawUrl || safeSrc === '#') {
        window.DSAdminUI.toast('Please upload an image or enter a valid https:// image URL.', 'error');
        return;
      }
      var alt = insImgAlt.value.trim() || 'Article image';
      var cls = fitModeToClass(insImgFit.value);

      if (editorMode === 'quill' && quill) {
        quill.focus();
        var idx = lastQuillRange ? lastQuillRange.index : quill.getLength();
        quill.insertEmbed(idx, 'image', { url: safeSrc, alt: alt, className: cls }, 'user');
        quill.setSelection(idx + 1, 0);
      } else {
        var imgHtml = '<p><img src="' + window.DSSanitize.escapeHtml(safeSrc) + '" alt="' + window.DSSanitize.escapeHtml(alt) + '"' + (cls ? ' class="' + cls + '"' : '') + ' loading="lazy"></p>';
        if (editorMode === 'visual') {
          var ve = document.getElementById('visual-table-editor');
          ve.focus();
          var sel = window.getSelection();
          if (lastVisualRange && ve.contains(lastVisualRange.commonAncestorContainer)) {
            sel.removeAllRanges();
            sel.addRange(lastVisualRange);
            document.execCommand('insertHTML', false, imgHtml);
          } else {
            ve.insertAdjacentHTML('beforeend', imgHtml);
          }
        } else {
          var he = document.getElementById('html-code-editor');
          var s = lastHtmlRange.start || he.value.length;
          var en = lastHtmlRange.end || s;
          he.value = he.value.slice(0, s) + '\n' + imgHtml + '\n' + he.value.slice(en);
        }
      }
      closeInsertImageModal();
      window.DSAdminUI.toast('Image inserted with responsive cover fit!', 'success');
    });

    document.getElementById('art-title').addEventListener('input', function () {
      if (!slugTouched) {
        document.getElementById('art-slug').value = window.DSSanitize.slugify(this.value);
      }
    });
    document.getElementById('art-slug').addEventListener('input', function () {
      slugTouched = Boolean(this.value.trim());
    });

    function extractYtId(url) {
      var m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      return m ? m[1] : '';
    }

    // Quick Rich Content Helpers (WordPress-style)
    document.getElementById('btn-ins-yt').addEventListener('click', function () {
      var u = window.prompt('Paste YouTube Video URL (youtube.com/watch?v=... or youtu.be/...):', 'https://');
      var id = extractYtId(u);
      if (!id) { if (u) window.DSAdminUI.toast('Please enter a valid YouTube link.', 'error'); return; }
      insertSnippet('<p><div class="video-embed-wrap"><iframe src="https://www.youtube.com/embed/' + id + '" allowfullscreen loading="lazy"></iframe></div></p><p><br></p>');
    });
    document.getElementById('btn-ins-faq').addEventListener('click', function () {
      var q = window.prompt('FAQ Question:', 'What is the last date to apply?');
      var a = window.prompt('FAQ Answer:', 'Please check the official notification PDF for verified dates.');
      if (q && a) {
        insertSnippet('<details class="faq-item"><summary>' + window.DSSanitize.escapeHtml(q) + '</summary><div class="faq-answer">' + window.DSSanitize.escapeHtml(a) + '</div></details><p><br></p>');
      }
    });
    document.getElementById('btn-ins-hindi').addEventListener('click', function () {
      insertSnippet('<div class="info-box" lang="hi"><strong>हिन्दी सारांश:</strong> यहाँ महत्वपूर्ण जानकारी हिन्दी में लिखें।</div><p><br></p>');
    });
    document.getElementById('btn-ins-table').addEventListener('click', function () {
      insertSnippet('<table class="ds-imported-table"><thead><tr><th>Detail</th><th>Information</th></tr></thead><tbody><tr><td>Organization</td><td>Enter Value</td></tr><tr><td>Last Date</td><td>Enter Value</td></tr></tbody></table><p><br></p>');
    });

    // Editor Mode Switcher (Simple Quill | Visual Table Editor | Raw HTML)
    document.querySelectorAll('[data-editor-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchEditorMode(btn.getAttribute('data-editor-mode'), false);
      });
    });

    // Track last focused table cell so "Add Row" works conveniently
    document.getElementById('visual-table-editor').addEventListener('click', function (e) {
      var cell = e.target.closest('td, th');
      if (cell) lastFocusedCell = cell;
    });
    document.getElementById('btn-visual-add-row').addEventListener('click', function () {
      var ve = document.getElementById('visual-table-editor');
      var targetTable = (lastFocusedCell && ve.contains(lastFocusedCell)) ? lastFocusedCell.closest('table') : ve.querySelector('table');
      if (!targetTable) {
        window.DSAdminUI.toast('Click Table button first to insert a table.', 'info');
        return;
      }
      var tbody = targetTable.querySelector('tbody') || targetTable;
      var lastRow = tbody.rows[tbody.rows.length - 1];
      var colCount = lastRow ? Array.prototype.reduce.call(lastRow.cells, function (sum, c) { return sum + (Number(c.getAttribute('colspan')) || 1); }, 0) : 2;
      var tr = document.createElement('tr');
      for (var c = 0; c < Math.max(1, colCount); c++) {
        var td = document.createElement('td');
        td.textContent = 'Enter value';
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });

    // Smart Document Importer (Word / PDF / HTML / MD / CSV / RTF / TXT) — ZERO Storage!
    var impInput = document.getElementById('doc-import-input');
    var impZone = document.getElementById('doc-import-zone');
    var impStatus = document.getElementById('doc-import-status');

    function setImportStatus(type, html) {
      impStatus.hidden = false;
      impStatus.className = 'alert alert-' + type;
      impStatus.innerHTML = html;
    }

    async function handleDocImport(file) {
      if (!file) return;
      if (!window.DSDocImporter) {
        setImportStatus('danger', 'Document importer script failed to load.');
        return;
      }
      var esc = window.DSSanitize.escapeHtml;
      setImportStatus('info', '<i class="fa-solid fa-spinner fa-spin"></i> Reading <strong>' + esc(file.name) + '</strong> in browser (not saved to storage)...');
      impZone.classList.add('is-loading');

      try {
        var data = await window.DSDocImporter.parseFile(file);
        var fillMeta = document.getElementById('imp-opt-meta').checked;
        var fillLinks = document.getElementById('imp-opt-links').checked;
        var appendBody = document.getElementById('imp-opt-append').checked;

        if (fillMeta) {
          if (data.title) {
            document.getElementById('art-title').value = data.title;
            document.getElementById('art-slug').value = data.slug || window.DSSanitize.slugify(data.title);
            slugTouched = true;
          }
          if (data.shortDescription) document.getElementById('art-excerpt').value = data.shortDescription;
          if (data.seoTitle) document.getElementById('art-seo-title').value = data.seoTitle;
          if (data.metaDescription) document.getElementById('art-meta-desc').value = data.metaDescription;
          if (data.keywords) document.getElementById('art-keywords').value = data.keywords;
          if (data.tags) document.getElementById('art-tags').value = data.tags;

          // Auto-select category if matching option exists
          var catSel = document.getElementById('art-category');
          if (data.categorySlug && Array.prototype.some.call(catSel.options, function (o) { return o.value === data.categorySlug; })) {
            catSel.value = data.categorySlug;
          }
        }

        // Fill body (automatically activates Table / Visual mode when tables exist!)
        var currentBody = getBodyHtml();
        var isBlank = !currentBody || currentBody === '<p><br></p>' || !currentBody.replace(/<[^>]+>/g, '').trim();
        var nextBody = (appendBody && !isBlank) ? (currentBody + '<hr>' + data.contentHtml) : data.contentHtml;
        setBodyHtmlSmart(nextBody);

        // Extract & populate Important Links
        if (fillLinks && data.importantLinks && data.importantLinks.length) {
          links = data.importantLinks.map(function (l) {
            return { label: l.label || '', url: l.url || '' };
          });
          renderLinksRows();
        }

        var st = data.stats || {};
        var missingUrls = (fillLinks && links.filter(function (l) { return !l.url; }).length) || 0;
        setImportStatus(
          'success',
          '<i class="fa-solid fa-circle-check"></i> <strong>Auto-filled from ' + esc(file.name) + '</strong> (' + esc(st.format || 'DOC') +
          (st.pageCount ? ', ' + st.pageCount + ' page(s)' : '') + '): ' +
          '<strong>' + (st.tableCount || 0) + '</strong> table(s) &bull; ' +
          '<strong>' + (st.linkCount || 0) + '</strong> link(s) &bull; ' +
          '<strong>' + (st.wordCount || 0) + '</strong> words. ' +
          '<span style="color:#065f46;">File was NOT saved to storage.</span>' +
          (missingUrls > 0 ? '<br><small><i class="fa-solid fa-triangle-exclamation"></i> ' + missingUrls + ' link row(s) had "Click Here" text without embedded URLs — please paste those URLs in <strong>Important Links</strong> below.</small>' : '')
        );
        window.DSAdminUI.toast('Post auto-filled from ' + file.name + '!', 'success');
      } catch (err) {
        console.error(err);
        setImportStatus('danger', '<i class="fa-solid fa-circle-exclamation"></i> ' + esc(err.message || 'Could not read this file.'));
        window.DSAdminUI.toast('Import failed: ' + err.message, 'error');
      } finally {
        impZone.classList.remove('is-loading');
        // Guarantee file input is immediately cleared so nothing persists
        impInput.value = '';
      }
    }

    document.getElementById('btn-doc-browse').addEventListener('click', function (e) {
      e.stopPropagation();
      impInput.click();
    });
    impZone.addEventListener('click', function () { impInput.click(); });
    impZone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); impInput.click(); }
    });
    impInput.addEventListener('change', function () {
      if (impInput.files && impInput.files[0]) handleDocImport(impInput.files[0]);
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      impZone.addEventListener(ev, function (e) { e.preventDefault(); impZone.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      impZone.addEventListener(ev, function (e) { e.preventDefault(); impZone.classList.remove('dragover'); });
    });
    impZone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleDocImport(e.dataTransfer.files[0]);
      }
    });
    document.getElementById('btn-ins-info').addEventListener('click', function () {
      insertSnippet('<div class="info-box"><strong>Important Information:</strong> Enter highlighted notice details here.</div><p><br></p>');
    });
    document.getElementById('btn-ins-btn').addEventListener('click', function () {
      var u = window.prompt('Enter official URL (https://...):', 'https://');
      var lbl = window.prompt('Enter button label:', 'Download Official PDF');
      if (u && lbl) {
        insertSnippet('<p><a class="btn btn-primary" href="' + window.DSSanitize.sanitizeUrl(u) + '" target="_blank" rel="noopener noreferrer">' + window.DSSanitize.escapeHtml(lbl) + '</a></p>');
      }
    });

    // Important Links Builder
    document.getElementById('btn-add-link').addEventListener('click', function () {
      links.push({ label: '', url: '' });
      renderLinksRows();
    });
    document.getElementById('important-links-list').addEventListener('input', function (e) {
      var i = e.target.getAttribute('data-idx');
      var k = e.target.getAttribute('data-k');
      if (i !== null && k) links[Number(i)][k] = e.target.value;
    });
    document.getElementById('important-links-list').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-rm]');
      if (!btn) return;
      links.splice(Number(btn.getAttribute('data-rm')), 1);
      renderLinksRows();
    });

    // Image Drive Upload & Live 16:9 Cover Preview
    var artImgInput = document.getElementById('art-image');
    var artImgFile = document.getElementById('art-image-file');
    artImgInput.addEventListener('input', function () {
      updateCoverPreview(this.value, 'featured-img-preview', 'featured-img-el', 'featured-img-placeholder', 'btn-clear-featured-img');
    });
    artImgInput.addEventListener('change', function () {
      updateCoverPreview(this.value, 'featured-img-preview', 'featured-img-el', 'featured-img-placeholder', 'btn-clear-featured-img');
    });
    document.getElementById('btn-clear-featured-img').addEventListener('click', function () {
      artImgInput.value = '';
      artImgFile.value = '';
      updateCoverPreview('', 'featured-img-preview', 'featured-img-el', 'featured-img-placeholder', 'btn-clear-featured-img');
    });
    document.getElementById('btn-upload-image').addEventListener('click', function () {
      window.DSAdminUI.uploadFileToDrive(artImgFile, artImgInput, this);
    });

    // Save / Publish / Preview / Static SEO Export
    document.getElementById('btn-save-draft').addEventListener('click', function () { saveArticle('Draft'); });
    document.getElementById('btn-publish').addEventListener('click', function () { saveArticle('Published'); });
    document.getElementById('btn-save-status').addEventListener('click', function () { saveArticle(); });

    document.getElementById('btn-preview').addEventListener('click', function () {
      var p = collectFormPayload();
      document.getElementById('preview-title').textContent = p.title || 'Untitled Article';
      var featSafe = window.DSSanitize.sanitizeUrl(p.featuredImage);
      var featHtml = (p.featuredImage && featSafe !== '#')
        ? '<img class="article-featured-img" src="' + window.DSSanitize.escapeHtml(featSafe) + '" alt="' + window.DSSanitize.escapeHtml(p.title || 'Featured image') + '">'
        : '';
      document.getElementById('preview-body').innerHTML =
        featHtml +
        (p.shortDescription ? '<p><em>' + window.DSSanitize.escapeHtml(p.shortDescription) + '</em></p>' : '') +
        window.DSSanitize.sanitizeHtml(p.contentHtml);
      document.getElementById('preview-modal').hidden = false;
    });
    document.getElementById('btn-close-preview').addEventListener('click', function () {
      document.getElementById('preview-modal').hidden = true;
    });

    document.getElementById('btn-export-html').addEventListener('click', function () {
      var p = collectFormPayload();
      if (!p.title || !p.slug) {
        window.DSAdminUI.toast('Enter a title and slug first.', 'error');
        return;
      }
      var html = window.DSAdminAuth.generateStaticArticleHtml(p);
      window.DSAdminAuth.downloadFile(p.slug + '-index.html', html, 'text/html;charset=utf-8');
      window.DSAdminUI.toast('Static SEO HTML downloaded! Commit as /' + p.slug + '/index.html.', 'success');
    });

    renderLinksRows();

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (ctx.unconfigured) return;
      window.DSAdminApi.call('listCategories', {}).then(function (cRes) {
        var cats = cRes.categories || [];
        var sel = document.getElementById('art-category');
        if (cats.length) {
          sel.innerHTML = cats.map(function (c) {
            return '<option value="' + window.DSSanitize.escapeHtml(c.slug) + '">' + window.DSSanitize.escapeHtml(c.name) + '</option>';
          }).join('');
        }
        if (idParam) {
          window.DSAdminApi.call('listArticles', {}).then(function (aRes) {
            var found = (aRes.articles || []).find(function (a) { return a.id === idParam; });
            if (found) populateEditor(found);
          });
        }
      });
    });
  });
})();
