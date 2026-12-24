/**
 * Digital Suchna - Fast Image to PDF Converter (100% Client-Side)
 * Supports JPG, PNG, WebP, GIF, BMP, SVG, AVIF, drag-reorder, crop, rotate,
 * flip, document scan B&W filter, target KB compression, watermarks,
 * page numbers, headers, and optional password protection.
 */
(function () {
  'use strict';

  var PAGE_SIZES = {
    a4: [210, 297],
    letter: [215.9, 279.4],
    legal: [215.9, 355.6],
    a5: [148, 210],
    a3: [297, 420]
  };

  var FILTER_LABELS = {
    none: '',
    scan: 'B&W Scan',
    gray: 'Grayscale',
    bright: 'Bright',
    contrast: 'Contrast'
  };

  var FILTER_CSS = {
    none: 'none',
    scan: 'grayscale(1) contrast(1.85) brightness(1.12)',
    gray: 'grayscale(1)',
    bright: 'brightness(1.22) contrast(1.06)',
    contrast: 'contrast(1.38) brightness(1.04)'
  };

  var state = {
    images: [], // { id, name, size, type, width, height, imgEl, objectUrl, rotation, flipX, filter, crop: null|{x,y,w,h} }
    orientation: 'auto',
    dragIndex: null,
    lastPdfBlob: null,
    lastPdfName: 'digital-suchna-document.pdf',
    nextId: 1
  };

  var els = {};

  function $(id) { return document.getElementById(id); }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function sanitizeFilename(name) {
    var clean = String(name || 'digital-suchna-document')
      .replace(/\.pdf$/i, '')
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
      .trim();
    return (clean || 'digital-suchna-document') + '.pdf';
  }

  var toastTimer = null;
  function showToast(msg, kind) {
    var el = els.toast;
    if (!el) return;
    var icon = kind === 'error' ? 'fa-circle-exclamation' : kind === 'info' ? 'fa-circle-info' : 'fa-circle-check';
    el.className = 'tool-toast show ' + (kind || 'success');
    el.innerHTML = '<i class="fa-solid ' + icon + '"></i> <span>' + window.DSSanitize.escapeHtml(msg) + '</span>';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var nameLower = (file.name || '').toLowerCase();
      if (/\.(heic|heif)$/i.test(nameLower)) {
        // Still try decoding (Safari supports HEIC natively), otherwise fail nicely
      }
      var objectUrl = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({
          id: state.nextId++,
          name: file.name || ('image-' + state.nextId + '.png'),
          size: file.size || 0,
          type: file.type || 'image/jpeg',
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          imgEl: img,
          objectUrl: objectUrl,
          rotation: 0,
          flipX: false,
          filter: 'none',
          crop: null
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Unsupported format: ' + (file.name || 'file')));
      };
      img.src = objectUrl;
    });
  }

  async function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var added = 0;
    var failed = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|svg|avif|ico|tiff?|heic|heif)$/i.test(f.name || '')) {
        failed.push(f.name || 'unknown');
        continue;
      }
      try {
        var item = await loadImageFromFile(f);
        state.images.push(item);
        added++;
      } catch (err) {
        failed.push(f.name || 'image');
      }
    }
    if (added > 0) {
      state.lastPdfBlob = null;
      els.resultBox.hidden = true;
      renderGrid();
      updateEstimate();
      showToast('Added ' + added + ' image' + (added > 1 ? 's' : ''), 'success');
    }
    if (failed.length) {
      var isHeic = failed.some(function (n) { return /\.(heic|heif)$/i.test(n); });
      showToast(
        isHeic
          ? 'Could not decode HEIC in this browser. Try JPG/PNG/WebP.'
          : 'Skipped ' + failed.length + ' unsupported file(s).',
        'error'
      );
    }
  }

  function updateEstimate() {
    var count = state.images.length;
    els.count.textContent = String(count);
    els.estPages.textContent = String(count);
    els.gallerySection.hidden = count === 0;
    els.dropzone.classList.toggle('compact', count > 0);
    els.convertBtn.disabled = count === 0;
    els.previewPdfBtn.disabled = count === 0;
    els.sharePdfBtn.disabled = count === 0;

    if (!count) {
      els.totalInputSize.textContent = '0 KB';
      els.estSize.textContent = '—';
      return;
    }

    var totalIn = state.images.reduce(function (sum, it) { return sum + (it.size || 0); }, 0);
    els.totalInputSize.textContent = formatBytes(totalIn);

    var targetKb = getTargetKb();
    if (targetKb > 0) {
      els.estSize.textContent = '≤ ' + formatBytes(targetKb * 1024);
      return;
    }

    var q = Number(els.quality.value) / 100;
    var maxDim = Number(els.maxDim.value) || 0;
    var estBytes = 0;
    state.images.forEach(function (it) {
      var w = it.crop ? it.crop.w : it.width;
      var h = it.crop ? it.crop.h : it.height;
      if (maxDim > 0 && Math.max(w, h) > maxDim) {
        var scale = maxDim / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      // Heuristic bytes-per-pixel for JPEG
      var bpp = it.filter === 'scan' ? (0.08 + q * 0.14) : (0.06 + q * q * 0.42);
      estBytes += Math.max(8192, w * h * bpp);
    });
    estBytes += 12000 + count * 1800; // PDF overhead
    els.estSize.textContent = '~' + formatBytes(Math.round(estBytes));
  }

  function getTargetKb() {
    var val = els.targetKb.value;
    if (val === 'custom') {
      var c = Number(els.customKb.value);
      return c >= 20 ? c : 0;
    }
    return Number(val) || 0;
  }

  function renderGrid() {
    var esc = window.DSSanitize.escapeHtml;
    els.grid.innerHTML = '';
    state.images.forEach(function (item, idx) {
      var card = document.createElement('div');
      card.className = 'pdf-page-card';
      card.draggable = true;
      card.dataset.index = String(idx);

      var filterLabel = FILTER_LABELS[item.filter] || '';
      var cropTag = item.crop ? ' • Cropped' : '';
      var w = item.crop ? Math.round(item.crop.w) : item.width;
      var h = item.crop ? Math.round(item.crop.h) : item.height;
      var rotTransform = 'rotate(' + item.rotation + 'deg)' + (item.flipX ? ' scaleX(-1)' : '');

      card.innerHTML =
        '<div class="pdf-thumb-stage">' +
          '<span class="pdf-page-badge">#' + (idx + 1) + '</span>' +
          (filterLabel ? '<span class="pdf-filter-badge">' + esc(filterLabel) + '</span>' : '') +
          '<button type="button" class="pdf-remove-btn" data-act="remove" title="Remove"><i class="fa-solid fa-xmark"></i></button>' +
          '<img src="' + item.objectUrl + '" alt="' + esc(item.name) + '" style="transform:' + rotTransform + ';filter:' + (FILTER_CSS[item.filter] || 'none') + ';">' +
        '</div>' +
        '<div class="pdf-page-meta">' +
          '<div class="pdf-page-name" title="' + esc(item.name) + '">' + esc(item.name) + '</div>' +
          '<div class="pdf-page-info">' + w + '×' + h + ' • ' + formatBytes(item.size) + cropTag + '</div>' +
        '</div>' +
        '<div class="pdf-page-actions">' +
          '<button type="button" class="mini-icon-btn" data-act="left" title="Move Left"' + (idx === 0 ? ' disabled' : '') + '><i class="fa-solid fa-arrow-left"></i></button>' +
          '<button type="button" class="mini-icon-btn" data-act="right" title="Move Right"' + (idx === state.images.length - 1 ? ' disabled' : '') + '><i class="fa-solid fa-arrow-right"></i></button>' +
          '<button type="button" class="mini-icon-btn" data-act="rotate" title="Rotate 90°"><i class="fa-solid fa-rotate-right"></i></button>' +
          '<button type="button" class="mini-icon-btn" data-act="flip" title="Flip Horizontal"><i class="fa-solid fa-left-right"></i></button>' +
          '<button type="button" class="mini-icon-btn" data-act="crop" title="Crop"><i class="fa-solid fa-crop-simple"></i></button>' +
          '<button type="button" class="mini-icon-btn" data-act="filter" title="Cycle Filter (Original / B&W Scan / Gray / Bright)"><i class="fa-solid fa-wand-magic-sparkles"></i></button>' +
          '<button type="button" class="mini-icon-btn" data-act="dup" title="Duplicate"><i class="fa-solid fa-copy"></i></button>' +
        '</div>';

      // Click thumbnail to zoom
      card.querySelector('.pdf-thumb-stage img').addEventListener('click', function () {
        openZoom(item);
      });

      // Card action buttons
      card.querySelectorAll('[data-act]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          handleCardAction(idx, btn.getAttribute('data-act'));
        });
      });

      // Drag and drop reorder
      card.addEventListener('dragstart', function (e) {
        state.dragIndex = idx;
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
        }
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        els.grid.querySelectorAll('.drag-target').forEach(function (c) { c.classList.remove('drag-target'); });
        state.dragIndex = null;
      });
      card.addEventListener('dragover', function (e) {
        e.preventDefault();
        if (state.dragIndex !== null && state.dragIndex !== idx) {
          card.classList.add('drag-target');
        }
      });
      card.addEventListener('dragleave', function () {
        card.classList.remove('drag-target');
      });
      card.addEventListener('drop', function (e) {
        e.preventDefault();
        card.classList.remove('drag-target');
        var from = state.dragIndex;
        if (from === null || from === idx) return;
        var moved = state.images.splice(from, 1)[0];
        state.images.splice(idx, 0, moved);
        renderGrid();
      });

      els.grid.appendChild(card);
    });
  }

  function handleCardAction(idx, act) {
    var item = state.images[idx];
    if (!item) return;
    if (act === 'remove') {
      // Only revoke URL if no duplicate shares it
      var stillUsed = state.images.some(function (it, i) { return i !== idx && it.objectUrl === item.objectUrl; });
      if (!stillUsed) URL.revokeObjectURL(item.objectUrl);
      state.images.splice(idx, 1);
      renderGrid();
      updateEstimate();
    } else if (act === 'left' && idx > 0) {
      var tmpL = state.images[idx - 1];
      state.images[idx - 1] = item;
      state.images[idx] = tmpL;
      renderGrid();
    } else if (act === 'right' && idx < state.images.length - 1) {
      var tmpR = state.images[idx + 1];
      state.images[idx + 1] = item;
      state.images[idx] = tmpR;
      renderGrid();
    } else if (act === 'rotate') {
      item.rotation = (item.rotation + 90) % 360;
      renderGrid();
    } else if (act === 'flip') {
      item.flipX = !item.flipX;
      renderGrid();
    } else if (act === 'crop') {
      openCropModal(item);
    } else if (act === 'filter') {
      var order = ['none', 'scan', 'gray', 'bright', 'contrast'];
      var nextIdx = (order.indexOf(item.filter) + 1) % order.length;
      item.filter = order[nextIdx];
      renderGrid();
      updateEstimate();
      showToast('Filter: ' + (FILTER_LABELS[item.filter] || 'Original'), 'info');
    } else if (act === 'dup') {
      var clone = Object.assign({}, item, { id: state.nextId++ });
      if (item.crop) clone.crop = Object.assign({}, item.crop);
      state.images.splice(idx + 1, 0, clone);
      renderGrid();
      updateEstimate();
      showToast('Page duplicated', 'info');
    }
    state.lastPdfBlob = null;
  }

  /* ---------- Render Image to Canvas (with Crop, Rotate, Flip, Filter) ---------- */
  function renderItemToDataUrl(item, quality, maxDim, bgColor) {
    var sx = item.crop ? item.crop.x : 0;
    var sy = item.crop ? item.crop.y : 0;
    var sw = item.crop ? item.crop.w : item.width;
    var sh = item.crop ? item.crop.h : item.height;

    var swap = item.rotation === 90 || item.rotation === 270;
    var outW = swap ? sh : sw;
    var outH = swap ? sw : sh;

    if (maxDim > 0 && Math.max(outW, outH) > maxDim) {
      var scale = maxDim / Math.max(outW, outH);
      outW = Math.max(1, Math.round(outW * scale));
      outH = Math.max(1, Math.round(outH * scale));
    }

    var canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    var ctx = canvas.getContext('2d');

    // Fill background so transparent PNG/SVG look clean in JPEG
    ctx.fillStyle = bgColor || '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((item.rotation * Math.PI) / 180);
    if (item.flipX) ctx.scale(-1, 1);

    if (item.filter && item.filter !== 'none' && 'filter' in ctx) {
      ctx.filter = FILTER_CSS[item.filter] || 'none';
    }

    var drawW = swap ? outH : outW;
    var drawH = swap ? outW : outH;
    ctx.drawImage(item.imgEl, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Fallback pixel-level scan filter if ctx.filter unsupported (older Safari)
    if (item.filter === 'scan' && !('filter' in ctx)) {
      var imgData = ctx.getImageData(0, 0, outW, outH);
      var d = imgData.data;
      for (var i = 0; i < d.length; i += 4) {
        var lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        var v = lum > 152 ? 255 : lum < 92 ? 0 : Math.min(255, Math.max(0, (lum - 122) * 3.5 + 128));
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    var q = Math.min(1, Math.max(0.12, quality));
    var dataUrl = canvas.toDataURL('image/jpeg', q);
    return { dataUrl: dataUrl, width: outW, height: outH };
  }

  function hexToRgb(hex) {
    var clean = String(hex || '#ffffff').replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16);
    if (isNaN(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  async function buildPdfBlobWithSettings(quality, maxDim) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('PDF library failed to load. Please check your internet connection and reload.');
    }
    var JsPDF = window.jspdf.jsPDF;
    var pageSizeKey = els.pageSize.value;
    var margin = Number(els.margin.value) || 0;
    var fitMode = els.imageFit.value;
    var bgColor = els.bgColor.value || '#ffffff';
    var bgRgb = hexToRgb(bgColor);
    var pageNumMode = els.pageNumbers.value;
    var headerText = (els.headerText.value || '').trim();
    var watermark = (els.watermark.value || '').trim();
    var wmOpacity = (Number(els.wmOpacity.value) || 18) / 100;
    var password = (els.password.value || '').trim();
    var doc = null;

    var total = state.images.length;
    for (var i = 0; i < total; i++) {
      var item = state.images[i];
      var rendered = renderItemToDataUrl(item, quality, maxDim, bgColor);
      var imgW = rendered.width;
      var imgH = rendered.height;

      var pageW, pageH, orient;
      if (pageSizeKey === 'fit') {
        // Convert px to mm at 96 DPI (clamped reasonably)
        var pxToMm = 25.4 / 96;
        pageW = Math.max(40, imgW * pxToMm);
        pageH = Math.max(40, imgH * pxToMm);
        orient = pageW > pageH ? 'landscape' : 'portrait';
      } else {
        var dims = PAGE_SIZES[pageSizeKey] || PAGE_SIZES.a4;
        var baseW = dims[0];
        var baseH = dims[1];
        if (state.orientation === 'landscape') {
          orient = 'landscape';
          pageW = baseH; pageH = baseW;
        } else if (state.orientation === 'portrait') {
          orient = 'portrait';
          pageW = baseW; pageH = baseH;
        } else {
          orient = imgW > imgH ? 'landscape' : 'portrait';
          pageW = orient === 'landscape' ? baseH : baseW;
          pageH = orient === 'landscape' ? baseW : baseH;
        }
      }

      if (i === 0) {
        var docOpts = { orientation: orient, unit: 'mm', format: [pageW, pageH], compress: true };
        if (password) {
          docOpts.encryption = {
            userPassword: password,
            ownerPassword: password + '-owner',
            userPermissions: ['print', 'copy']
          };
        }
        doc = new JsPDF(docOpts);
        doc.setProperties({
          title: (els.filename.value || 'Digital Suchna Document').trim(),
          creator: 'Digital Suchna Image to PDF'
        });
      } else {
        doc.addPage([pageW, pageH], orient);
      }

      // Page background fill
      if (bgColor.toLowerCase() !== '#ffffff') {
        doc.setFillColor(bgRgb[0], bgRgb[1], bgRgb[2]);
        doc.rect(0, 0, pageW, pageH, 'F');
      }

      var effMargin = pageSizeKey === 'fit' ? 0 : margin;
      var topExtra = (headerText && pageSizeKey !== 'fit') ? 7 : 0;
      var botExtra = (pageNumMode !== 'none' && pageSizeKey !== 'fit') ? 7 : 0;

      var areaX = effMargin;
      var areaY = effMargin + topExtra;
      var areaW = Math.max(10, pageW - effMargin * 2);
      var areaH = Math.max(10, pageH - effMargin * 2 - topExtra - botExtra);

      var drawX = areaX, drawY = areaY, drawW = areaW, drawH = areaH;
      if (pageSizeKey === 'fit') {
        drawX = 0; drawY = 0; drawW = pageW; drawH = pageH;
      } else if (fitMode === 'contain') {
        var ratio = Math.min(areaW / imgW, areaH / imgH);
        drawW = imgW * ratio;
        drawH = imgH * ratio;
        drawX = areaX + (areaW - drawW) / 2;
        drawY = areaY + (areaH - drawH) / 2;
      } else if (fitMode === 'cover') {
        var ratioCov = Math.max(areaW / imgW, areaH / imgH);
        drawW = imgW * ratioCov;
        drawH = imgH * ratioCov;
        drawX = areaX + (areaW - drawW) / 2;
        drawY = areaY + (areaH - drawH) / 2;
      }

      doc.addImage(rendered.dataUrl, 'JPEG', drawX, drawY, drawW, drawH, undefined, 'FAST');

      // Optional Watermark
      if (watermark) {
        doc.saveGraphicsState();
        if (typeof doc.GState === 'function') {
          doc.setGState(new doc.GState({ opacity: wmOpacity }));
        }
        doc.setTextColor(120, 120, 120);
        doc.setFontSize(Math.max(16, Math.min(pageW, pageH) * 0.14));
        doc.text(watermark, pageW / 2, pageH / 2, { align: 'center', angle: 38 });
        doc.restoreGraphicsState();
      }

      // Optional Header
      if (headerText && pageSizeKey !== 'fit') {
        doc.setTextColor(80, 90, 110);
        doc.setFontSize(9.5);
        doc.text(headerText, pageW / 2, Math.max(6, effMargin + 2), { align: 'center' });
      }

      // Optional Page Numbers
      if (pageNumMode !== 'none' && pageSizeKey !== 'fit') {
        doc.setTextColor(90, 100, 120);
        doc.setFontSize(9);
        var label = pageNumMode === 'bottom-center'
          ? (i + 1) + ' / ' + total
          : 'Page ' + (i + 1);
        var px = pageNumMode === 'bottom-center' ? pageW / 2 : pageW - Math.max(8, effMargin);
        var align = pageNumMode === 'bottom-center' ? 'center' : 'right';
        doc.text(label, px, pageH - Math.max(5, effMargin / 2), { align: align });
      }

      var pct = Math.round(((i + 1) / total) * 100);
      els.progressFill.style.width = pct + '%';
      els.progressLabel.textContent = 'Processing page ' + (i + 1) + ' of ' + total + '...';
      // Yield to keep UI responsive
      await new Promise(function (r) { setTimeout(r, 8); });
    }

    return doc.output('blob');
  }

  async function generatePdf(mode) {
    if (!state.images.length) return;
    els.convertBtn.disabled = true;
    els.previewPdfBtn.disabled = true;
    els.sharePdfBtn.disabled = true;
    els.progressWrap.hidden = false;
    els.progressFill.style.width = '5%';
    els.progressLabel.textContent = 'Starting conversion...';
    els.resultBox.hidden = true;

    try {
      var quality = Number(els.quality.value) / 100;
      var maxDim = Number(els.maxDim.value) || 0;
      var targetKb = getTargetKb();
      var blob = await buildPdfBlobWithSettings(quality, maxDim);

      // Iteratively optimize to fit under target KB if requested
      if (targetKb > 0 && blob.size > targetKb * 1024) {
        var targetBytes = targetKb * 1024;
        var tries = [
          { q: 0.65, d: 1400 },
          { q: 0.50, d: 1200 },
          { q: 0.38, d: 1000 },
          { q: 0.28, d: 850 },
          { q: 0.20, d: 720 },
          { q: 0.14, d: 600 }
        ];
        for (var t = 0; t < tries.length && blob.size > targetBytes; t++) {
          els.progressLabel.textContent = 'Optimizing to fit under ' + targetKb + ' KB (pass ' + (t + 1) + ')...';
          blob = await buildPdfBlobWithSettings(tries[t].q, tries[t].d);
        }
      }

      var fileName = sanitizeFilename(els.filename.value);
      state.lastPdfBlob = blob;
      state.lastPdfName = fileName;

      if (mode === 'download') {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        showToast('PDF downloaded (' + formatBytes(blob.size) + ')', 'success');
      } else if (mode === 'preview') {
        var pUrl = URL.createObjectURL(blob);
        window.open(pUrl, '_blank', 'noopener');
        setTimeout(function () { URL.revokeObjectURL(pUrl); }, 60000);
        showToast('PDF preview opened in new tab', 'info');
      } else if (mode === 'share') {
        var pdfFile = new File([blob], fileName, { type: 'application/pdf' });
        if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
          await navigator.share({ files: [pdfFile], title: fileName });
        } else {
          var sUrl = URL.createObjectURL(blob);
          var sa = document.createElement('a');
          sa.href = sUrl;
          sa.download = fileName;
          document.body.appendChild(sa);
          sa.click();
          document.body.removeChild(sa);
          setTimeout(function () { URL.revokeObjectURL(sUrl); }, 4000);
          showToast('Sharing not supported on this browser — PDF downloaded instead.', 'info');
        }
      }

      var pwNote = els.password.value.trim() ? ' • Password protected' : '';
      var targetNote = (targetKb > 0 && blob.size > targetKb * 1024)
        ? '<br><span style="color:var(--ds-warning);">Note: Minimum readable size reached (' + formatBytes(blob.size) + '). Try fewer pages or B&amp;W Scan filter.</span>'
        : '';
      els.resultBox.hidden = false;
      els.resultBox.innerHTML =
        '<i class="fa-solid fa-circle-check"></i> <strong>PDF Ready!</strong> ' +
        state.images.length + ' page(s) • <strong>' + formatBytes(blob.size) + '</strong>' + pwNote + targetNote;
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Failed to create PDF', 'error');
    } finally {
      els.convertBtn.disabled = state.images.length === 0;
      els.previewPdfBtn.disabled = state.images.length === 0;
      els.sharePdfBtn.disabled = state.images.length === 0;
      setTimeout(function () { els.progressWrap.hidden = true; }, 700);
    }
  }

  /* ---------- Interactive Crop Modal ---------- */
  var cropState = { item: null, canvas: null, ctx: null, scale: 1, rect: null, ratio: null, drag: null };

  function openCropModal(item) {
    cropState.item = item;
    cropState.ratio = null;
    els.cropModal.hidden = false;
    var canvas = els.cropCanvas;
    var ctx = canvas.getContext('2d');
    cropState.canvas = canvas;
    cropState.ctx = ctx;

    var maxW = Math.min(680, window.innerWidth - 70);
    var maxH = Math.min(460, window.innerHeight - 260);
    var s = Math.min(1, maxW / item.width, maxH / item.height);
    cropState.scale = s;
    canvas.width = Math.max(120, Math.round(item.width * s));
    canvas.height = Math.max(120, Math.round(item.height * s));

    if (item.crop) {
      cropState.rect = {
        x: item.crop.x * s,
        y: item.crop.y * s,
        w: item.crop.w * s,
        h: item.crop.h * s
      };
    } else {
      cropState.rect = { x: canvas.width * 0.05, y: canvas.height * 0.05, w: canvas.width * 0.9, h: canvas.height * 0.9 };
    }
    els.cropRatios.querySelectorAll('.opt-chip').forEach(function (c) {
      c.classList.toggle('active', c.getAttribute('data-ratio') === 'free');
    });
    drawCrop();
  }

  function drawCrop() {
    var c = cropState.canvas;
    var ctx = cropState.ctx;
    var r = cropState.rect;
    if (!c || !r || !cropState.item) return;

    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(cropState.item.imgEl, 0, 0, c.width, c.height);

    // Dim outside area
    ctx.fillStyle = 'rgba(9, 26, 56, 0.52)';
    ctx.fillRect(0, 0, c.width, r.y);
    ctx.fillRect(0, r.y + r.h, c.width, c.height - (r.y + r.h));
    ctx.fillRect(0, r.y, r.x, r.h);
    ctx.fillRect(r.x + r.w, r.y, c.width - (r.x + r.w), r.h);

    // Crop box border + rule of thirds
    ctx.strokeStyle = '#ff5a1f';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (var g = 1; g <= 2; g++) {
      ctx.beginPath();
      ctx.moveTo(r.x + (r.w * g) / 3, r.y);
      ctx.lineTo(r.x + (r.w * g) / 3, r.y + r.h);
      ctx.moveTo(r.x, r.y + (r.h * g) / 3);
      ctx.lineTo(r.x + r.w, r.y + (r.h * g) / 3);
      ctx.stroke();
    }

    // Corner handles
    var hs = 10;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ff5a1f';
    ctx.lineWidth = 2;
    [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].forEach(function (pt) {
      ctx.fillRect(pt[0] - hs / 2, pt[1] - hs / 2, hs, hs);
      ctx.strokeRect(pt[0] - hs / 2, pt[1] - hs / 2, hs, hs);
    });
  }

  function getPointerPos(e, canvas) {
    var rect = canvas.getBoundingClientRect();
    var clientX = e.touches ? e.touches[0].clientX : e.clientX;
    var clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function bindCropEvents() {
    var canvas = els.cropCanvas;
    function onDown(e) {
      if (!cropState.rect) return;
      var p = getPointerPos(e, canvas);
      var r = cropState.rect;
      var tol = 18;
      var corners = [
        { k: 'tl', x: r.x, y: r.y },
        { k: 'tr', x: r.x + r.w, y: r.y },
        { k: 'bl', x: r.x, y: r.y + r.h },
        { k: 'br', x: r.x + r.w, y: r.y + r.h }
      ];
      for (var i = 0; i < corners.length; i++) {
        if (Math.abs(p.x - corners[i].x) < tol && Math.abs(p.y - corners[i].y) < tol) {
          cropState.drag = { mode: corners[i].k, startX: p.x, startY: p.y, orig: Object.assign({}, r) };
          e.preventDefault();
          return;
        }
      }
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
        cropState.drag = { mode: 'move', startX: p.x, startY: p.y, orig: Object.assign({}, r) };
        e.preventDefault();
      }
    }
    function onMove(e) {
      if (!cropState.drag) return;
      e.preventDefault();
      var p = getPointerPos(e, canvas);
      var d = cropState.drag;
      var o = d.orig;
      var dx = p.x - d.startX;
      var dy = p.y - d.startY;
      var minSize = 36;
      var cw = canvas.width;
      var ch = canvas.height;
      var r = Object.assign({}, o);

      if (d.mode === 'move') {
        r.x = Math.max(0, Math.min(cw - o.w, o.x + dx));
        r.y = Math.max(0, Math.min(ch - o.h, o.y + dy));
      } else {
        if (d.mode.indexOf('l') !== -1) {
          var nx = Math.max(0, Math.min(o.x + o.w - minSize, o.x + dx));
          r.w = o.w - (nx - o.x);
          r.x = nx;
        }
        if (d.mode.indexOf('r') !== -1) {
          r.w = Math.max(minSize, Math.min(cw - o.x, o.w + dx));
        }
        if (d.mode.indexOf('t') !== -1) {
          var ny = Math.max(0, Math.min(o.y + o.h - minSize, o.y + dy));
          r.h = o.h - (ny - o.y);
          r.y = ny;
        }
        if (d.mode.indexOf('b') !== -1) {
          r.h = Math.max(minSize, Math.min(ch - o.y, o.h + dy));
        }
        if (cropState.ratio) {
          var targetH = r.w / cropState.ratio;
          if (r.y + targetH <= ch) {
            r.h = Math.max(minSize, targetH);
          } else {
            r.h = ch - r.y;
            r.w = r.h * cropState.ratio;
          }
        }
      }
      cropState.rect = r;
      drawCrop();
    }
    function onUp() { cropState.drag = null; }

    canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('touchstart', onDown, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);

    els.cropRatios.querySelectorAll('.opt-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        els.cropRatios.querySelectorAll('.opt-chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        var val = chip.getAttribute('data-ratio');
        cropState.ratio = val === 'free' ? null : Number(val);
        if (cropState.ratio) {
          var cw = canvas.width;
          var ch = canvas.height;
          var w = cw * 0.86;
          var h = w / cropState.ratio;
          if (h > ch * 0.86) { h = ch * 0.86; w = h * cropState.ratio; }
          cropState.rect = { x: (cw - w) / 2, y: (ch - h) / 2, w: w, h: h };
          drawCrop();
        }
      });
    });

    $('i2p-crop-reset').addEventListener('click', function () {
      cropState.rect = { x: 0, y: 0, w: canvas.width, h: canvas.height };
      drawCrop();
    });
    function closeCrop() { els.cropModal.hidden = true; cropState.item = null; }
    $('i2p-crop-close').addEventListener('click', closeCrop);
    $('i2p-crop-cancel').addEventListener('click', closeCrop);
    $('i2p-crop-apply').addEventListener('click', function () {
      if (!cropState.item || !cropState.rect) return closeCrop();
      var r = cropState.rect;
      var s = cropState.scale;
      cropState.item.crop = {
        x: Math.max(0, Math.round(r.x / s)),
        y: Math.max(0, Math.round(r.y / s)),
        w: Math.max(20, Math.round(r.w / s)),
        h: Math.max(20, Math.round(r.h / s))
      };
      state.lastPdfBlob = null;
      closeCrop();
      renderGrid();
      updateEstimate();
      showToast('Crop applied', 'success');
    });
  }

  function openZoom(item) {
    els.zoomTitle.textContent = item.name;
    els.zoomImg.src = item.objectUrl;
    els.zoomImg.style.transform = 'rotate(' + item.rotation + 'deg)' + (item.flipX ? ' scaleX(-1)' : '');
    els.zoomImg.style.filter = FILTER_CSS[item.filter] || 'none';
    els.zoomModal.hidden = false;
  }

  function init() {
    window.DSLayout.initLayout();

    els = {
      fileInput: $('i2p-file-input'),
      cameraInput: $('i2p-camera-input'),
      dropzone: $('i2p-dropzone'),
      gallerySection: $('i2p-gallery-section'),
      grid: $('i2p-grid'),
      count: $('i2p-count'),
      totalInputSize: $('i2p-total-input-size'),
      pageSize: $('i2p-page-size'),
      margin: $('i2p-margin'),
      imageFit: $('i2p-image-fit'),
      bgColor: $('i2p-bg-color'),
      quality: $('i2p-quality'),
      qualityVal: $('i2p-quality-val'),
      maxDim: $('i2p-max-dim'),
      targetKb: $('i2p-target-kb'),
      customKbWrap: $('i2p-custom-kb-wrap'),
      customKb: $('i2p-custom-kb'),
      filename: $('i2p-filename'),
      pageNumbers: $('i2p-page-numbers'),
      headerText: $('i2p-header-text'),
      watermark: $('i2p-watermark'),
      wmOpacity: $('i2p-wm-opacity'),
      wmOpacityVal: $('i2p-wm-opacity-val'),
      password: $('i2p-password'),
      estSize: $('i2p-est-size'),
      estPages: $('i2p-est-pages'),
      convertBtn: $('i2p-convert-btn'),
      previewPdfBtn: $('i2p-preview-pdf-btn'),
      sharePdfBtn: $('i2p-share-pdf-btn'),
      progressWrap: $('i2p-progress-wrap'),
      progressFill: $('i2p-progress-fill'),
      progressLabel: $('i2p-progress-label'),
      resultBox: $('i2p-result-box'),
      cropModal: $('i2p-crop-modal'),
      cropCanvas: $('i2p-crop-canvas'),
      cropRatios: $('i2p-crop-ratios'),
      zoomModal: $('i2p-zoom-modal'),
      zoomTitle: $('i2p-zoom-title'),
      zoomImg: $('i2p-zoom-img'),
      toast: $('i2p-toast')
    };

    // Upload triggers
    $('i2p-select-btn').addEventListener('click', function (e) { e.stopPropagation(); els.fileInput.click(); });
    $('i2p-camera-btn').addEventListener('click', function (e) { e.stopPropagation(); els.cameraInput.click(); });
    $('i2p-add-more-btn').addEventListener('click', function () { els.fileInput.click(); });
    $('i2p-camera-more-btn').addEventListener('click', function () { els.cameraInput.click(); });
    els.dropzone.addEventListener('click', function () { els.fileInput.click(); });
    els.dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
    });

    els.fileInput.addEventListener('change', function () {
      addFiles(els.fileInput.files);
      els.fileInput.value = '';
    });
    els.cameraInput.addEventListener('change', function () {
      addFiles(els.cameraInput.files);
      els.cameraInput.value = '';
    });

    // Drag & drop files onto dropzone or whole page
    ['dragenter', 'dragover'].forEach(function (ev) {
      els.dropzone.addEventListener(ev, function (e) {
        e.preventDefault();
        els.dropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      els.dropzone.addEventListener(ev, function (e) {
        e.preventDefault();
        els.dropzone.classList.remove('dragover');
      });
    });
    els.dropzone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        addFiles(e.dataTransfer.files);
      }
    });

    // Paste images from clipboard (Ctrl+V)
    document.addEventListener('paste', function (e) {
      var items = (e.clipboardData && e.clipboardData.items) || [];
      var pasted = [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image/') === 0) {
          var f = items[i].getAsFile();
          if (f) pasted.push(f);
        }
      }
      if (pasted.length) {
        addFiles(pasted);
      }
    });

    // Toolbar actions
    $('i2p-sort-select').addEventListener('change', function (e) {
      var v = e.target.value;
      if (v === 'name-asc') state.images.sort(function (a, b) { return a.name.localeCompare(b.name); });
      if (v === 'name-desc') state.images.sort(function (a, b) { return b.name.localeCompare(a.name); });
      if (v === 'size-desc') state.images.sort(function (a, b) { return b.size - a.size; });
      if (v === 'size-asc') state.images.sort(function (a, b) { return a.size - b.size; });
      if (v === 'reverse') state.images.reverse();
      e.target.value = '';
      renderGrid();
    });

    $('i2p-rotate-all-btn').addEventListener('click', function () {
      state.images.forEach(function (it) { it.rotation = (it.rotation + 90) % 360; });
      renderGrid();
      showToast('Rotated all images 90°', 'info');
    });

    $('i2p-global-filter').addEventListener('change', function (e) {
      var f = e.target.value;
      if (!f) return;
      state.images.forEach(function (it) { it.filter = f; });
      e.target.value = '';
      renderGrid();
      updateEstimate();
      showToast('Applied filter: ' + (FILTER_LABELS[f] || 'Original'), 'info');
    });

    $('i2p-clear-btn').addEventListener('click', function () {
      if (!state.images.length) return;
      var urls = {};
      state.images.forEach(function (it) { urls[it.objectUrl] = true; });
      Object.keys(urls).forEach(function (u) { URL.revokeObjectURL(u); });
      state.images = [];
      state.lastPdfBlob = null;
      els.resultBox.hidden = true;
      renderGrid();
      updateEstimate();
      showToast('Cleared all images', 'info');
    });

    // Settings Tabs
    document.querySelectorAll('.tool-tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-tab');
        document.querySelectorAll('.tool-tab-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
        document.querySelectorAll('.tool-tab-pane').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + tab); });
      });
    });

    // Orientation chips
    $('i2p-orientation-group').querySelectorAll('.opt-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $('i2p-orientation-group').querySelectorAll('.opt-chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        state.orientation = chip.getAttribute('data-val');
      });
    });

    // Background quick chips
    document.querySelectorAll('[data-bg]').forEach(function (btn) {
      btn.addEventListener('click', function () { els.bgColor.value = btn.getAttribute('data-bg'); });
    });

    // Quality presets
    $('i2p-quality-presets').querySelectorAll('.opt-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $('i2p-quality-presets').querySelectorAll('.opt-chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        els.quality.value = chip.getAttribute('data-q');
        els.qualityVal.textContent = els.quality.value + '%';
        els.maxDim.value = chip.getAttribute('data-max');
        els.targetKb.value = '0';
        els.customKbWrap.hidden = true;
        updateEstimate();
      });
    });

    els.quality.addEventListener('input', function () {
      els.qualityVal.textContent = els.quality.value + '%';
      updateEstimate();
    });
    els.maxDim.addEventListener('change', updateEstimate);
    els.targetKb.addEventListener('change', function () {
      els.customKbWrap.hidden = els.targetKb.value !== 'custom';
      updateEstimate();
    });
    els.customKb.addEventListener('input', updateEstimate);

    els.wmOpacity.addEventListener('input', function () {
      els.wmOpacityVal.textContent = els.wmOpacity.value + '%';
    });

    $('i2p-toggle-pw').addEventListener('click', function () {
      var isPw = els.password.type === 'password';
      els.password.type = isPw ? 'text' : 'password';
      this.innerHTML = isPw ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
    });

    // Convert buttons
    els.convertBtn.addEventListener('click', function () { generatePdf('download'); });
    els.previewPdfBtn.addEventListener('click', function () { generatePdf('preview'); });
    els.sharePdfBtn.addEventListener('click', function () { generatePdf('share'); });

    // Modals
    bindCropEvents();
    $('i2p-zoom-close').addEventListener('click', function () { els.zoomModal.hidden = true; });
    els.zoomModal.addEventListener('click', function (e) { if (e.target === els.zoomModal) els.zoomModal.hidden = true; });
    els.cropModal.addEventListener('click', function (e) { if (e.target === els.cropModal) els.cropModal.hidden = true; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        els.zoomModal.hidden = true;
        els.cropModal.hidden = true;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
