/**
 * Digital Suchna - Universal Image Dimension Validator & In-Browser Optimizer
 * ---------------------------------------------------------------------------
 * Validates pixel dimensions across ALL admin image upload & URL sections
 * (Blog Featured Cover, Blog Body Images, Advertisements, Logo/Favicon),
 * shows live GREEN / RED borders, and includes a built-in client-side
 * Resize & Optimize modal tool (zero server uploads, no cropping by default).
 */
(function (window) {
  'use strict';

  var PRESETS = {
    'blog-featured': {
      id: 'blog-featured',
      label: 'Blog Featured Cover',
      minW: 800, maxW: 1920, minH: 400, maxH: 1200,
      idealW: 1200, idealH: 675,
      note: '16:9 recommended'
    },
    'blog-body': {
      id: 'blog-body',
      label: 'Blog Body Image',
      minW: 500, maxW: 1800, minH: 250, maxH: 1400,
      idealW: 1000, idealH: 600,
      note: 'Full image shown uncropped'
    },
    'ad-home-banner': {
      id: 'ad-home-banner',
      label: 'Homepage / Footer Ad Banner',
      minW: 728, maxW: 1600, minH: 120, maxH: 400,
      idealW: 1200, idealH: 250,
      note: 'Wide horizontal banner'
    },
    'ad-blog-banner': {
      id: 'ad-blog-banner',
      label: 'Blog Inline Ad Banner',
      minW: 600, maxW: 1400, minH: 120, maxH: 360,
      idealW: 970, idealH: 250,
      note: 'Article top / mid / bottom'
    },
    'ad-sidebar': {
      id: 'ad-sidebar',
      label: 'Blog Sidebar Ad',
      minW: 250, maxW: 600, minH: 200, maxH: 650,
      idealW: 350, idealH: 300,
      note: 'Square / portrait box'
    },
    'logo': {
      id: 'logo',
      label: 'Site Logo / Favicon',
      minW: 128, maxW: 1024, minH: 128, maxH: 1024,
      idealW: 512, idealH: 512,
      note: 'Square (1:1) recommended'
    }
  };

  function getPreset(idOrObj) {
    if (!idOrObj) return PRESETS['blog-body'];
    if (typeof idOrObj === 'object' && idOrObj.minW) return idOrObj;
    return PRESETS[idOrObj] || PRESETS['blog-body'];
  }

  function presetForAdPlacement(placement) {
    var p = String(placement || '').toLowerCase();
    if (p.indexOf('sidebar') !== -1) return PRESETS['ad-sidebar'];
    if (p.indexOf('blog -') !== -1) return PRESETS['ad-blog-banner'];
    return PRESETS['ad-home-banner'];
  }

  function fmtKb(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function checkDimensions(w, h, presetInput) {
    var p = getPreset(presetInput);
    var reasons = [];
    if (w < p.minW) reasons.push('width ' + w + 'px < min ' + p.minW + 'px');
    if (w > p.maxW) reasons.push('width ' + w + 'px > max ' + p.maxW + 'px');
    if (h < p.minH) reasons.push('height ' + h + 'px < min ' + p.minH + 'px');
    if (h > p.maxH) reasons.push('height ' + h + 'px > max ' + p.maxH + 'px');
    return { ok: reasons.length === 0, reasons: reasons, preset: p, width: w, height: h };
  }

  function esc(s) {
    return window.DSSanitize ? window.DSSanitize.escapeHtml(s) : String(s || '').replace(/[<>&"']/g, '');
  }

  function specText(presetInput) {
    var p = getPreset(presetInput);
    return '<i class="fa-solid fa-ruler-combined"></i> <span>Allowed: <strong>' +
      p.minW + '–' + p.maxW + ' × ' + p.minH + '–' + p.maxH + ' px</strong>' +
      ' &bull; Ideal: <strong>' + p.idealW + ' × ' + p.idealH + ' px</strong></span>';
  }

  function measureFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('No file'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve({ width: img.naturalWidth, height: img.naturalHeight, bytes: file.size, srcType: 'file', file: file });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read image dimensions.'));
      };
      img.src = url;
    });
  }

  function resolvePreviewUrl(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    var safe = window.DSSanitize ? window.DSSanitize.sanitizeUrl(trimmed) : trimmed;
    if (!safe || safe === '#') return '';
    // Resolve relative site-root paths like "assets/logo/logo.webp" cleanly when inside /admin/
    if (!/^(https?:\/\/|\/|\.\.\/|data:|blob:)/i.test(safe) && (window.location.pathname || '').indexOf('/admin/') !== -1) {
      return '../' + safe.replace(/^\.\//, '');
    }
    return safe;
  }

  function measureUrl(url) {
    return new Promise(function (resolve, reject) {
      var safe = resolvePreviewUrl(url);
      if (!safe) return reject(new Error('Invalid URL'));
      var img = new Image();
      img.onload = function () {
        resolve({ width: img.naturalWidth, height: img.naturalHeight, bytes: null, srcType: 'url', url: safe });
      };
      img.onerror = function () {
        reject(new Error('Could not load image from URL.'));
      };
      img.src = safe;
    });
  }

  function setBorderState(els, state) {
    (els || []).forEach(function (el) {
      if (!el) return;
      el.classList.remove('ds-img-border-valid', 'ds-img-border-invalid');
      if (state === 'valid') el.classList.add('ds-img-border-valid');
      else if (state === 'invalid') el.classList.add('ds-img-border-invalid');
    });
  }

  /* ==================== Built-In Resize & Optimize Modal Tool ==================== */
  var modalState = null;

  function ensureModal() {
    var existing = document.getElementById('ds-img-optimizer-modal');
    if (existing) return existing;

    var el = document.createElement('div');
    el.id = 'ds-img-optimizer-modal';
    el.className = 'modal-backdrop';
    el.hidden = true;
    el.innerHTML =
      '<div class="modal-dialog" style="max-width:780px;">' +
        '<div class="modal-header">' +
          '<h3><i class="fa-solid fa-wand-magic-sparkles"></i> Image Resize &amp; Optimize Tool</h3>' +
          '<button type="button" class="btn btn-outline btn-sm" id="ds-opt-close">Close</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<div class="ds-img-spec-bar" id="ds-opt-spec-bar" style="margin-top:0;margin-bottom:12px;"></div>' +
          '<div id="ds-opt-cors-warn" class="alert alert-warning" hidden></div>' +
          '<div class="ds-opt-grid">' +
            '<div>' +
              '<div class="ds-opt-canvas-wrap" id="ds-opt-canvas-wrap">' +
                '<canvas id="ds-opt-canvas"></canvas>' +
              '</div>' +
              '<div class="ds-opt-meta-row">' +
                '<span id="ds-opt-orig-info" style="color:#64748b;">Original: —</span>' +
                '<span id="ds-opt-new-info" style="color:var(--ad-navy);">Output: —</span>' +
              '</div>' +
              '<div id="ds-opt-status" class="ds-img-status-box" style="margin-top:8px;"></div>' +
            '</div>' +
            '<div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="ds-opt-mode">Resize Mode</label>' +
                '<select id="ds-opt-mode" class="form-control">' +
                  '<option value="contain-pad" selected>Fit Entire Image (No Cut &bull; Exact Size)</option>' +
                  '<option value="proportional">Proportional Resize (Keep Original Ratio)</option>' +
                  '<option value="cover">Fill &amp; Crop Center (Edge-to-Edge)</option>' +
                '</select>' +
                '<div class="form-hint"><strong>No Cut</strong> keeps 100% of your image text &amp; faces visible.</div>' +
              '</div>' +
              '<div class="form-grid-2">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ds-opt-w">Width (px)</label>' +
                  '<input id="ds-opt-w" type="number" min="100" max="2400" class="form-control">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ds-opt-h">Height (px)</label>' +
                  '<input id="ds-opt-h" type="number" min="80" max="2400" class="form-control">' +
                '</div>' +
              '</div>' +
              '<div style="margin-bottom:12px;">' +
                '<button type="button" class="btn btn-outline btn-sm btn-block" id="ds-opt-use-ideal"><i class="fa-solid fa-bullseye"></i> Set Recommended Size</button>' +
              '</div>' +
              '<div class="form-group" id="ds-opt-bg-group">' +
                '<label class="form-label" for="ds-opt-bg">Background Fill (for No-Cut padding)</label>' +
                '<div style="display:flex;gap:8px;align-items:center;">' +
                  '<input id="ds-opt-bg" type="color" value="#ffffff" style="width:40px;height:34px;border:1px solid #cbd5e1;border-radius:6px;padding:2px;cursor:pointer;">' +
                  '<button type="button" class="btn btn-outline btn-sm" data-opt-bg="#ffffff">White</button>' +
                  '<button type="button" class="btn btn-outline btn-sm" data-opt-bg="#f1f5f9">Light</button>' +
                  '<button type="button" class="btn btn-outline btn-sm" data-opt-bg="#0f2b5b">Navy</button>' +
                '</div>' +
              '</div>' +
              '<div class="form-grid-2">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ds-opt-format">Format</label>' +
                  '<select id="ds-opt-format" class="form-control">' +
                    '<option value="image/webp" selected>WebP (Best SEO)</option>' +
                    '<option value="image/jpeg">JPEG</option>' +
                    '<option value="image/png">PNG</option>' +
                  '</select>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label class="form-label" for="ds-opt-quality">Quality: <span id="ds-opt-q-val">88%</span></label>' +
                  '<input id="ds-opt-quality" type="range" min="50" max="95" value="88" style="width:100%;margin-top:8px;">' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-outline" id="ds-opt-download"><i class="fa-solid fa-download"></i> Download Copy</button>' +
          '<button type="button" class="btn btn-outline" id="ds-opt-cancel">Cancel</button>' +
          '<button type="button" class="btn btn-primary" id="ds-opt-apply"><i class="fa-solid fa-check"></i> Apply Optimized Image</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(el);

    function close() { el.hidden = true; modalState = null; }
    el.querySelector('#ds-opt-close').addEventListener('click', close);
    el.querySelector('#ds-opt-cancel').addEventListener('click', close);
    el.addEventListener('click', function (e) { if (e.target === el) close(); });

    ['ds-opt-mode', 'ds-opt-w', 'ds-opt-h', 'ds-opt-bg', 'ds-opt-format', 'ds-opt-quality'].forEach(function (id) {
      el.querySelector('#' + id).addEventListener('input', function () {
        if (id === 'ds-opt-quality') el.querySelector('#ds-opt-q-val').textContent = this.value + '%';
        if (id === 'ds-opt-mode') {
          el.querySelector('#ds-opt-bg-group').hidden = this.value !== 'contain-pad';
        }
        renderModalCanvas();
      });
    });

    el.querySelectorAll('[data-opt-bg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        el.querySelector('#ds-opt-bg').value = btn.getAttribute('data-opt-bg');
        renderModalCanvas();
      });
    });

    el.querySelector('#ds-opt-use-ideal').addEventListener('click', function () {
      if (!modalState) return;
      el.querySelector('#ds-opt-w').value = modalState.preset.idealW;
      el.querySelector('#ds-opt-h').value = modalState.preset.idealH;
      renderModalCanvas();
    });

    el.querySelector('#ds-opt-download').addEventListener('click', function () {
      if (!modalState || !modalState.lastBlob) return;
      var a = document.createElement('a');
      var u = URL.createObjectURL(modalState.lastBlob);
      a.href = u;
      a.download = modalState.lastFileName || 'optimized-image.webp';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
    });

    el.querySelector('#ds-opt-apply').addEventListener('click', function () {
      if (!modalState || !modalState.lastBlob) return;
      var p = modalState.preset;
      var chk = checkDimensions(modalState.outW, modalState.outH, p);
      if (!chk.ok) {
        window.DSAdminUI.toast('Please adjust Width / Height into the green range first.', 'error');
        return;
      }
      var file = new File([modalState.lastBlob], modalState.lastFileName, { type: modalState.lastBlob.type });
      var cb = modalState.onApply;
      close();
      if (typeof cb === 'function') cb(file, { width: modalState.outW, height: modalState.outH, bytes: file.size });
    });

    return el;
  }

  function renderModalCanvas() {
    if (!modalState || !modalState.img) return;
    var el = ensureModal();
    var img = modalState.img;
    var p = modalState.preset;
    var mode = el.querySelector('#ds-opt-mode').value;
    var targetW = Math.max(80, Math.min(2400, Number(el.querySelector('#ds-opt-w').value) || p.idealW));
    var targetH = Math.max(60, Math.min(2400, Number(el.querySelector('#ds-opt-h').value) || p.idealH));
    var bg = el.querySelector('#ds-opt-bg').value || '#ffffff';
    var fmt = el.querySelector('#ds-opt-format').value || 'image/webp';
    var quality = (Number(el.querySelector('#ds-opt-quality').value) || 88) / 100;

    var outW = targetW;
    var outH = targetH;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;

    if (mode === 'proportional') {
      var scale = Math.min(targetW / iw, targetH / ih);
      outW = Math.max(1, Math.round(iw * scale));
      outH = Math.max(1, Math.round(ih * scale));
    }

    var canvas = el.querySelector('#ds-opt-canvas');
    canvas.width = outW;
    canvas.height = outH;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (mode === 'contain-pad') {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, outW, outH);
      var fitScale = Math.min(outW / iw, outH / ih);
      var dw = iw * fitScale;
      var dh = ih * fitScale;
      ctx.drawImage(img, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
    } else if (mode === 'proportional') {
      ctx.clearRect(0, 0, outW, outH);
      if (fmt === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
      }
      ctx.drawImage(img, 0, 0, outW, outH);
    } else {
      var coverScale = Math.max(outW / iw, outH / ih);
      var cw = iw * coverScale;
      var ch = ih * coverScale;
      ctx.drawImage(img, (outW - cw) / 2, (outH - ch) / 2, cw, ch);
    }

    modalState.outW = outW;
    modalState.outH = outH;

    var chk = checkDimensions(outW, outH, p);
    var wrap = el.querySelector('#ds-opt-canvas-wrap');
    var statusEl = el.querySelector('#ds-opt-status');
    setBorderState([wrap], chk.ok ? 'valid' : 'invalid');
    if (chk.ok) {
      statusEl.className = 'ds-img-status-box is-valid';
      statusEl.innerHTML = '<div class="ds-img-status-copy"><i class="fa-solid fa-circle-check"></i><span><strong>Ready!</strong> Output is <strong>' + outW + ' × ' + outH + ' px</strong> — matches required range.</span></div>';
    } else {
      statusEl.className = 'ds-img-status-box is-invalid';
      statusEl.innerHTML = '<div class="ds-img-status-copy"><i class="fa-solid fa-triangle-exclamation"></i><span><strong>Still outside range:</strong> ' + esc(chk.reasons.join(', ')) + '. Try <em>Fit Entire Image</em> or adjust Width/Height.</span></div>';
    }

    var ext = fmt === 'image/jpeg' ? 'jpg' : (fmt === 'image/png' ? 'png' : 'webp');
    var baseName = String(modalState.baseName || 'image').replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '-');
    modalState.lastFileName = baseName + '-' + outW + 'x' + outH + '.' + ext;

    try {
      canvas.toBlob(function (blob) {
        if (!modalState || !blob) return;
        modalState.lastBlob = blob;
        el.querySelector('#ds-opt-new-info').textContent = 'Output: ' + outW + ' × ' + outH + ' px (' + fmtKb(blob.size) + ')';
        el.querySelector('#ds-opt-apply').disabled = !chk.ok;
        el.querySelector('#ds-opt-download').disabled = false;
      }, fmt, quality);
    } catch (e) {
      el.querySelector('#ds-opt-apply').disabled = true;
      el.querySelector('#ds-opt-download').disabled = true;
      var warn = el.querySelector('#ds-opt-cors-warn');
      warn.hidden = false;
      warn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> This external image URL blocks browser editing (CORS). Please download it to your device and select it with <strong>Choose File</strong> to resize &amp; optimize.';
    }
  }

  function openOptimizerModal(opts) {
    var preset = getPreset(opts && opts.preset);
    var el = ensureModal();
    var corsWarn = el.querySelector('#ds-opt-cors-warn');
    corsWarn.hidden = true;
    el.querySelector('#ds-opt-spec-bar').innerHTML = '<strong>' + esc(preset.label) + '</strong> &mdash; ' + specText(preset);
    el.querySelector('#ds-opt-w').value = preset.idealW;
    el.querySelector('#ds-opt-h').value = preset.idealH;
    el.querySelector('#ds-opt-mode').value = 'contain-pad';
    el.querySelector('#ds-opt-bg-group').hidden = false;
    el.querySelector('#ds-opt-use-ideal').innerHTML = '<i class="fa-solid fa-bullseye"></i> Set Recommended (' + preset.idealW + ' × ' + preset.idealH + ' px)';

    var img = new Image();
    if (!opts.file) img.crossOrigin = 'anonymous';

    var loadSrc = '';
    var origBytes = null;
    if (opts.file) {
      loadSrc = URL.createObjectURL(opts.file);
      origBytes = opts.file.size;
    } else if (opts.url) {
      loadSrc = opts.url;
    } else {
      window.DSAdminUI.toast('Choose an image file first to open the optimizer.', 'info');
      return;
    }

    el.hidden = false;
    modalState = {
      img: null,
      preset: preset,
      baseName: (opts.file && opts.file.name) || 'image',
      onApply: opts.onApply,
      lastBlob: null,
      lastFileName: '',
      outW: preset.idealW,
      outH: preset.idealH
    };

    img.onload = function () {
      if (opts.file) URL.revokeObjectURL(loadSrc);
      if (!modalState) return;
      modalState.img = img;
      el.querySelector('#ds-opt-orig-info').textContent =
        'Original: ' + img.naturalWidth + ' × ' + img.naturalHeight + ' px' + (origBytes ? ' (' + fmtKb(origBytes) + ')' : '');
      renderModalCanvas();
    };
    img.onerror = function () {
      if (opts.file) URL.revokeObjectURL(loadSrc);
      corsWarn.hidden = false;
      corsWarn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Could not load image for editing (likely remote host CORS restriction). Please download the image and select it using the file picker.';
      el.querySelector('#ds-opt-apply').disabled = true;
      el.querySelector('#ds-opt-download').disabled = true;
    };
    img.src = loadSrc;
  }

  /* ==================== Validator Attachment API ==================== */
  function attachValidator(opts) {
    var fileInput = opts.fileInput || null;
    var urlInput = opts.urlInput || null;
    var previewBox = opts.previewBox || null;
    var previewImg = opts.previewImg || null;
    var specEl = opts.specEl || null;
    var statusEl = opts.statusEl || null;
    var extraBorderEls = opts.extraBorderEls || [];
    var getPresetFn = typeof opts.getPreset === 'function' ? opts.getPreset : function () { return getPreset(opts.preset); };

    var lastResult = null;
    var lastSource = null; // { type: 'file', file } | { type: 'url', url }
    var reqSeq = 0;

    function borderEls() {
      return [previewBox, fileInput, urlInput].concat(extraBorderEls).filter(Boolean);
    }

    function updateSpecBar() {
      if (specEl) specEl.innerHTML = specText(getPresetFn());
    }

    function renderIdle() {
      lastResult = null;
      lastSource = null;
      setBorderState(borderEls(), 'idle');
      if (statusEl) { statusEl.hidden = true; statusEl.innerHTML = ''; }
    }

    function renderResult(res, meta, source) {
      lastResult = res;
      lastSource = source;
      setBorderState(borderEls(), res.ok ? 'valid' : 'invalid');
      if (!statusEl) return;
      statusEl.hidden = false;

      var sizeTxt = meta.bytes ? ' (' + fmtKb(meta.bytes) + ')' : '';
      if (res.ok) {
        statusEl.className = 'ds-img-status-box is-valid';
        statusEl.innerHTML =
          '<div class="ds-img-status-copy"><i class="fa-solid fa-circle-check"></i>' +
            '<span><strong>Size OK:</strong> ' + res.width + ' × ' + res.height + ' px' + sizeTxt + ' &mdash; Ready!</span>' +
          '</div>' +
          '<button type="button" class="btn btn-outline btn-sm" data-ds-open-opt="1"><i class="fa-solid fa-wand-magic-sparkles"></i> Optimize</button>';
      } else {
        statusEl.className = 'ds-img-status-box is-invalid';
        statusEl.innerHTML =
          '<div class="ds-img-status-copy"><i class="fa-solid fa-triangle-exclamation"></i>' +
            '<span><strong>Resize Required:</strong> Your image is <strong>' + res.width + ' × ' + res.height + ' px</strong>' + sizeTxt +
            ' (' + esc(res.reasons.join(', ')) + '). Allowed: <strong>' + res.preset.minW + '–' + res.preset.maxW + ' × ' + res.preset.minH + '–' + res.preset.maxH + ' px</strong>.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm" data-ds-open-opt="1"><i class="fa-solid fa-wand-magic-sparkles"></i> Resize &amp; Optimize</button>';
      }
    }

    function applyOptimizedFile(newFile) {
      if (fileInput) {
        try {
          var dt = new DataTransfer();
          dt.items.add(newFile);
          fileInput.files = dt.files;
        } catch (e) {}
      }
      if (previewImg && previewBox) {
        var objUrl = URL.createObjectURL(newFile);
        previewImg.onload = function () {
          previewImg.hidden = false;
          previewBox.classList.add('has-image');
          if (opts.onPreviewReady) opts.onPreviewReady(true);
        };
        previewImg.src = objUrl;
      }
      validateFile(newFile);
      window.DSAdminUI.toast('Image optimized & ready to upload!', 'success');
    }

    function openTool() {
      if (!lastSource) return;
      openOptimizerModal({
        file: lastSource.type === 'file' ? lastSource.file : null,
        url: lastSource.type === 'url' ? lastSource.url : null,
        preset: getPresetFn(),
        onApply: applyOptimizedFile
      });
    }

    if (statusEl) {
      statusEl.addEventListener('click', function (e) {
        if (e.target.closest('[data-ds-open-opt]')) openTool();
      });
    }

    function validateFile(file) {
      var seq = ++reqSeq;
      updateSpecBar();
      if (!file) {
        if (urlInput && urlInput.value.trim()) validateUrl(urlInput.value.trim());
        else renderIdle();
        return;
      }
      if (previewImg && previewBox) {
        var readerUrl = URL.createObjectURL(file);
        previewImg.onload = function () {
          previewImg.hidden = false;
          previewBox.classList.add('has-image');
          if (opts.onPreviewReady) opts.onPreviewReady(true);
        };
        previewImg.src = readerUrl;
      }
      measureFile(file).then(function (meta) {
        if (seq !== reqSeq) return;
        renderResult(checkDimensions(meta.width, meta.height, getPresetFn()), meta, { type: 'file', file: file });
      }).catch(function () {
        if (seq !== reqSeq) return;
        renderIdle();
      });
    }

    function validateUrl(raw) {
      var seq = ++reqSeq;
      updateSpecBar();
      var trimmed = String(raw || '').trim();
      if (!trimmed) {
        if (fileInput && fileInput.files && fileInput.files[0]) validateFile(fileInput.files[0]);
        else renderIdle();
        return;
      }
      if (previewImg && previewBox) {
        previewImg.onload = function () {
          previewImg.hidden = false;
          previewBox.classList.add('has-image');
          if (opts.onPreviewReady) opts.onPreviewReady(true);
        };
        previewImg.onerror = function () {
          previewImg.hidden = true;
          previewBox.classList.remove('has-image');
          if (opts.onPreviewReady) opts.onPreviewReady(false);
        };
        previewImg.src = resolvePreviewUrl(trimmed);
      }
      measureUrl(trimmed).then(function (meta) {
        if (seq !== reqSeq) return;
        renderResult(checkDimensions(meta.width, meta.height, getPresetFn()), meta, { type: 'url', url: meta.url });
      }).catch(function () {
        if (seq !== reqSeq) return;
        setBorderState(borderEls(), 'invalid');
        if (statusEl) {
          statusEl.hidden = false;
          statusEl.className = 'ds-img-status-box is-warn';
          statusEl.innerHTML = '<div class="ds-img-status-copy"><i class="fa-solid fa-triangle-exclamation"></i><span>Could not read image from this URL. Check that it is public and direct.</span></div>';
        }
      });
    }

    if (fileInput) {
      fileInput.addEventListener('change', function () {
        validateFile(fileInput.files && fileInput.files[0]);
      });
    }
    if (urlInput) {
      var urlTimer = null;
      urlInput.addEventListener('input', function () {
        clearTimeout(urlTimer);
        var val = urlInput.value;
        urlTimer = setTimeout(function () { validateUrl(val); }, 250);
      });
      urlInput.addEventListener('change', function () {
        validateUrl(urlInput.value);
      });
    }

    updateSpecBar();

    var api = {
      revalidate: function () {
        updateSpecBar();
        if (fileInput && fileInput.files && fileInput.files[0]) validateFile(fileInput.files[0]);
        else if (urlInput && urlInput.value.trim()) validateUrl(urlInput.value.trim());
        else renderIdle();
      },
      reset: renderIdle,
      getLastResult: function () { return lastResult; },
      isValid: function () { return lastResult ? lastResult.ok : true; },
      openOptimizer: openTool
    };

    if (fileInput) fileInput.__dsImgValidator = api;
    return api;
  }

  window.DSImageOptimizer = {
    PRESETS: PRESETS,
    getPreset: getPreset,
    presetForAdPlacement: presetForAdPlacement,
    checkDimensions: checkDimensions,
    attachValidator: attachValidator,
    openOptimizerModal: openOptimizerModal
  };
})(window);
