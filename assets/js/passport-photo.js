/**
 * Digital Suchna - Passport Size Photo Creator & Printable Sheet Maker
 * 100% Client-Side: Auto-crop (with optional FaceDetector API), interactive
 * drag/zoom/straighten, country/exam presets, background changer with
 * edge-connected flood-fill + touch-up brush, Name & Date (DOP) stamp,
 * target KB download, true 300 DPI JFIF JPEG header, and printable sheet
 * generator (4x6, A4, 5x7, 6x8, Letter, A5, Custom) as JPG/PNG/PDF.
 */
(function () {
  'use strict';

  var PHOTO_PRESETS = {
    '35x45': { w: 35, h: 45, label: '35 × 45 mm' },
    '25x35': { w: 25, h: 35, label: '25 × 35 mm (PAN)' },
    '51x51': { w: 50.8, h: 50.8, label: '51 × 51 mm (2×2")' },
    '20x25': { w: 20, h: 25, label: '20 × 25 mm (Stamp)' },
    '35x45-eu': { w: 35, h: 45, label: '35 × 45 mm (EU/UK)' },
    '30x40': { w: 30, h: 40, label: '30 × 40 mm' },
    '33x48': { w: 33, h: 48, label: '33 × 48 mm' }
  };

  var PAPER_PRESETS = {
    '4x6': { w: 101.6, h: 152.4, label: '4×6 in' },
    'a4': { w: 210, h: 297, label: 'A4' },
    '5x7': { w: 127, h: 177.8, label: '5×7 in' },
    '6x8': { w: 152.4, h: 203.2, label: '6×8 in' },
    'letter': { w: 215.9, h: 279.4, label: 'Letter' },
    'a5': { w: 148, h: 210, label: 'A5' }
  };

  var QUICK_QTY_OPTIONS = [1, 2, 4, 6, 8, 9, 10, 12, 16, 18, 20, 24, 30, 36];

  var state = {
    photos: [], // array of photo objects
    activeIdx: -1,
    photoWmm: 35,
    photoHmm: 45,
    showGuides: true,
    sheetOrient: 'auto',
    requestedCopies: 8,
    maxCopies: 8,
    mixPhotos: false,
    sheetDebounce: null,
    nextId: 1
  };

  var els = {};
  function $(id) { return document.getElementById(id); }

  var toastTimer = null;
  function showToast(msg, kind) {
    var el = els.toast;
    if (!el) return;
    var icon = kind === 'error' ? 'fa-circle-exclamation' : kind === 'info' ? 'fa-circle-info' : 'fa-circle-check';
    el.className = 'tool-toast show ' + (kind || 'success');
    el.innerHTML = '<i class="fa-solid ' + icon + '"></i> <span>' + window.DSSanitize.escapeHtml(msg) + '</span>';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3000);
  }

  function activePhoto() {
    if (state.activeIdx < 0 || state.activeIdx >= state.photos.length) return null;
    return state.photos[state.activeIdx];
  }

  function mmToPx(mm, dpi) {
    return Math.round((mm / 25.4) * (dpi || 300));
  }

  /* ---------- Embed 300 DPI JFIF Header into JPEG DataURL/Blob ---------- */
  function setJpegDpiBlob(blob, dpi) {
    return blob.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf);
      // Look for APP0 JFIF marker: FF E0 xx xx 4A 46 49 46 00
      for (var i = 0; i < Math.min(bytes.length - 18, 128); i++) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xe0 &&
            bytes[i + 4] === 0x4a && bytes[i + 5] === 0x46 &&
            bytes[i + 6] === 0x49 && bytes[i + 7] === 0x46 && bytes[i + 8] === 0x00) {
          bytes[i + 11] = 1; // units: dots per inch
          bytes[i + 12] = (dpi >> 8) & 0xff;
          bytes[i + 13] = dpi & 0xff;
          bytes[i + 14] = (dpi >> 8) & 0xff;
          bytes[i + 15] = dpi & 0xff;
          break;
        }
      }
      return new Blob([bytes], { type: 'image/jpeg' });
    }).catch(function () { return blob; });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise(function (resolve) {
      canvas.toBlob(function (b) { resolve(b); }, mime, quality);
    });
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------- Photo Loading & Auto Centering ---------- */
  function createDefaultPhotoObj(img, name, objectUrl) {
    return {
      id: state.nextId++,
      name: name || 'photo.jpg',
      imgEl: img,
      objectUrl: objectUrl,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      offsetX: 0, // normalized offset in output canvas px ratio
      offsetY: 0,
      zoom: 1,
      angle: 0,
      rotation90: 0,
      flipX: false,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      warmth: 0,
      bgMode: 'original', // 'original' or '#hex'
      bgTol: 32,
      bgSoft: 14,
      bgProcessedCanvas: null,
      bgProcessedKey: '',
      manualMaskCanvas: null, // white=keep, black=erase overlay (stored on 600px working copy)
      stampEnabled: false,
      stampName: '',
      stampDate: '',
      stampBg: '#ffffff',
      stampFg: '#000000',
      borderEnabled: true,
      borderColor: '#334155',
      borderWidth: 2
    };
  }

  async function autoCenterPhoto(photo) {
    if (!photo) return;
    photo.offsetX = 0;
    photo.offsetY = 0;
    photo.angle = 0;

    var ratioTarget = state.photoWmm / state.photoHmm;
    var swap = photo.rotation90 === 90 || photo.rotation90 === 270;
    var srcW = swap ? photo.height : photo.width;
    var srcH = swap ? photo.width : photo.height;
    var ratioSrc = srcW / srcH;

    // Default cover zoom slightly zoomed in for portraits that are wider
    photo.zoom = ratioSrc > ratioTarget ? 1.02 : 1.08;
    // Slight upward nudge for classic portrait head placement
    if (ratioSrc < ratioTarget * 0.85) {
      photo.offsetY = 0.08;
    }

    // Try native browser FaceDetector API when available (Chrome/Edge)
    if (typeof window.FaceDetector === 'function' && photo.rotation90 === 0) {
      try {
        var fd = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
        var faces = await fd.detect(photo.imgEl);
        if (faces && faces.length) {
          var box = faces[0].boundingBox;
          var faceCenterX = (box.x + box.width / 2) / photo.width;
          var faceCenterY = (box.y + box.height / 2) / photo.height;
          // Ideal passport face height is ~58% of frame height
          var targetFaceHeight = 0.56;
          var currentHeightNorm = box.height / photo.height;
          var coverScaleY = ratioSrc > ratioTarget ? 1 : (ratioTarget / ratioSrc);
          var desiredZoom = targetFaceHeight / (currentHeightNorm * coverScaleY);
          photo.zoom = Math.max(0.75, Math.min(2.6, desiredZoom));
          photo.offsetX = (0.5 - faceCenterX) * 1.1;
          photo.offsetY = (0.43 - faceCenterY) * 1.1;
          showToast('Face detected & auto-framed!', 'success');
        }
      } catch (e) {
        // Silently fall back to rule-of-thirds positioning
      }
    }
  }

  async function addPhotoFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var added = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name || '')) continue;
      try {
        var objUrl = URL.createObjectURL(f);
        var img = await new Promise(function (resolve, reject) {
          var el = new Image();
          el.onload = function () { resolve(el); };
          el.onerror = function () { URL.revokeObjectURL(objUrl); reject(); };
          el.src = objUrl;
        });
        var photo = createDefaultPhotoObj(img, f.name, objUrl);
        await autoCenterPhoto(photo);
        state.photos.push(photo);
        state.activeIdx = state.photos.length - 1;
        added++;
      } catch (err) {
        // ignore bad file
      }
    }
    if (added > 0) {
      els.uploadScreen.hidden = true;
      els.studio.hidden = false;
      els.multiModeWrap.hidden = state.photos.length < 2;
      syncControlsFromPhoto();
      renderTray();
      renderEditor();
      updateSheetLayout(true);
      if (added > 1) showToast('Added ' + added + ' photos', 'success');
    } else {
      showToast('Please select a valid image file (JPG, PNG, WebP).', 'error');
    }
  }

  /* ---------- Background Removal (Edge-Seeded Flood Fill + Soft Feather + Manual Brush) ---------- */
  function buildBgRemovedCanvas(photo) {
    var maxSide = 760;
    var scale = Math.min(1, maxSide / Math.max(photo.width, photo.height));
    var w = Math.max(40, Math.round(photo.width * scale));
    var h = Math.max(40, Math.round(photo.height * scale));

    var key = photo.bgTol + ':' + photo.bgSoft;
    if (photo.bgProcessedCanvas && photo.bgProcessedKey === key && !photo._maskDirty) {
      return photo.bgProcessedCanvas;
    }

    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');
    ctx.drawImage(photo.imgEl, 0, 0, w, h);

    var imgData = ctx.getImageData(0, 0, w, h);
    var d = imgData.data;

    // Sample corner/top edge pixels to estimate background reference color clusters
    var samples = [];
    var step = Math.max(1, Math.floor(w / 18));
    for (var x = 0; x < w; x += step) {
      samples.push([d[(x) * 4], d[(x) * 4 + 1], d[(x) * 4 + 2]]);
      samples.push([d[(Math.min(2, h - 1) * w + x) * 4], d[(Math.min(2, h - 1) * w + x) * 4 + 1], d[(Math.min(2, h - 1) * w + x) * 4 + 2]]);
    }
    var stepY = Math.max(1, Math.floor(h / 18));
    for (var y = 0; y < Math.floor(h * 0.65); y += stepY) {
      samples.push([d[(y * w) * 4], d[(y * w) * 4 + 1], d[(y * w) * 4 + 2]]);
      samples.push([d[(y * w + (w - 1)) * 4], d[(y * w + (w - 1)) * 4 + 1], d[(y * w + (w - 1)) * 4 + 2]]);
    }

    // Simple average reference + per-pixel min distance to sampled palette (handles uneven lighting!)
    var tol = Number(photo.bgTol) || 32;
    var tolSq = (tol * 2.15) * (tol * 2.15);
    var softDist = Math.max(1, (Number(photo.bgSoft) || 14) * 2.2);

    function minSampleDist(r, g, b) {
      var best = 1e9;
      for (var i = 0; i < samples.length; i++) {
        var s = samples[i];
        var dr = r - s[0], dg = g - s[1], db = b - s[2];
        var dist = dr * dr + dg * dg + db * db;
        if (dist < best) best = dist;
      }
      return best;
    }

    // Flood fill from top, left, and right borders
    var visited = new Uint8Array(w * h);
    var bgAlpha = new Uint8Array(w * h);
    bgAlpha.fill(255);
    var queue = new Int32Array(w * h);
    var qHead = 0, qTail = 0;

    function tryPush(px, py) {
      var idx = py * w + px;
      if (visited[idx]) return;
      var o = idx * 4;
      var distSq = minSampleDist(d[o], d[o + 1], d[o + 2]);
      if (distSq <= tolSq) {
        visited[idx] = 1;
        bgAlpha[idx] = 0;
        queue[qTail++] = idx;
      } else if (distSq <= (Math.sqrt(tolSq) + softDist) * (Math.sqrt(tolSq) + softDist)) {
        visited[idx] = 1;
        var alphaRatio = (Math.sqrt(distSq) - Math.sqrt(tolSq)) / softDist;
        bgAlpha[idx] = Math.min(255, Math.max(0, Math.round(alphaRatio * 255)));
      }
    }

    for (var bx = 0; bx < w; bx++) tryPush(bx, 0);
    for (var by = 0; by < Math.floor(h * 0.92); by++) {
      tryPush(0, by);
      tryPush(w - 1, by);
    }

    while (qHead < qTail) {
      var cur = queue[qHead++];
      var cx = cur % w;
      var cy = (cur - cx) / w;
      if (cx > 0) tryPush(cx - 1, cy);
      if (cx < w - 1) tryPush(cx + 1, cy);
      if (cy > 0) tryPush(cx, cy - 1);
      if (cy < h - 1) tryPush(cx, cy + 1);
    }

    // Apply flood-fill alpha
    for (var p = 0; p < w * h; p++) {
      d[p * 4 + 3] = Math.min(d[p * 4 + 3], bgAlpha[p]);
    }
    ctx.putImageData(imgData, 0, 0);

    // Apply manual touch-up brush canvas if user painted adjustments
    if (photo.manualMaskCanvas) {
      var mCtx = photo.manualMaskCanvas.getContext('2d');
      var mData = mCtx.getImageData(0, 0, w, h).data;
      var origC = document.createElement('canvas');
      origC.width = w; origC.height = h;
      var oCtx = origC.getContext('2d');
      oCtx.drawImage(photo.imgEl, 0, 0, w, h);
      var origData = oCtx.getImageData(0, 0, w, h).data;
      var outImg = ctx.getImageData(0, 0, w, h);
      var od = outImg.data;
      for (var k = 0; k < w * h; k++) {
        var mk = k * 4;
        if (mData[mk + 3] > 20) {
          if (mData[mk] < 128) {
            // Erase stroke (black)
            od[mk + 3] = 0;
          } else {
            // Restore stroke (green/white)
            od[mk] = origData[mk];
            od[mk + 1] = origData[mk + 1];
            od[mk + 2] = origData[mk + 2];
            od[mk + 3] = 255;
          }
        }
      }
      ctx.putImageData(outImg, 0, 0);
    }

    photo.bgProcessedCanvas = c;
    photo.bgProcessedKey = key;
    photo._maskDirty = false;
    return c;
  }

  /* ---------- Render Single Passport Photo onto Target Canvas ---------- */
  function renderPhotoToCanvas(photo, targetCanvas, includeBorder) {
    var w = targetCanvas.width;
    var h = targetCanvas.height;
    var ctx = targetCanvas.getContext('2d');

    ctx.clearRect(0, 0, w, h);

    // Background fill
    var bgFill = (photo.bgMode && photo.bgMode !== 'original') ? photo.bgMode : '#ffffff';
    ctx.fillStyle = bgFill;
    ctx.fillRect(0, 0, w, h);

    // Reserve height for Name & Date stamp if enabled
    var stampH = photo.stampEnabled ? Math.round(h * 0.145) : 0;
    var imgAreaH = h - stampH;

    // Choose source drawable (raw image or bg-removed canvas)
    var source = (photo.bgMode && photo.bgMode !== 'original')
      ? buildBgRemovedCanvas(photo)
      : photo.imgEl;

    var srcW = source.naturalWidth || source.width;
    var srcH = source.naturalHeight || source.height;
    var swap = photo.rotation90 === 90 || photo.rotation90 === 270;
    var effW = swap ? srcH : srcW;
    var effH = swap ? srcW : srcH;

    var baseScale = Math.max(w / effW, imgAreaH / effH);
    var scale = baseScale * photo.zoom;
    var drawW = srcW * scale;
    var drawH = srcH * scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, imgAreaH);
    ctx.clip();

    // Filter string (brightness, contrast, saturation, subtle warmth via sepia)
    var filterParts = [
      'brightness(' + photo.brightness + '%)',
      'contrast(' + photo.contrast + '%)',
      'saturate(' + photo.saturation + '%)'
    ];
    if (photo.warmth > 0) filterParts.push('sepia(' + (photo.warmth * 0.85) + '%)');
    if (photo.warmth < 0) filterParts.push('hue-rotate(' + (photo.warmth * 0.5) + 'deg)');
    if ('filter' in ctx) ctx.filter = filterParts.join(' ');

    ctx.translate(w / 2 + photo.offsetX * w, imgAreaH / 2 + photo.offsetY * imgAreaH);
    ctx.rotate(((photo.rotation90 + photo.angle) * Math.PI) / 180);
    if (photo.flipX) ctx.scale(-1, 1);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Name & Date of Photo (DOP) Strip
    if (photo.stampEnabled) {
      ctx.fillStyle = photo.stampBg || '#ffffff';
      ctx.fillRect(0, imgAreaH, w, stampH);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = Math.max(1, Math.round(w * 0.003));
      ctx.beginPath();
      ctx.moveTo(0, imgAreaH);
      ctx.lineTo(w, imgAreaH);
      ctx.stroke();

      ctx.fillStyle = photo.stampFg || '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var nameTxt = (photo.stampName || '').trim().toUpperCase();
      var dateTxt = (photo.stampDate || '').trim();
      if (nameTxt && dateTxt) {
        ctx.font = 'bold ' + Math.round(stampH * 0.34) + 'px Inter, Arial, sans-serif';
        ctx.fillText(nameTxt, w / 2, imgAreaH + stampH * 0.33, w - 12);
        ctx.font = 'bold ' + Math.round(stampH * 0.29) + 'px Inter, Arial, sans-serif';
        ctx.fillText('DOP: ' + dateTxt, w / 2, imgAreaH + stampH * 0.72, w - 12);
      } else {
        var single = nameTxt || ('DOP: ' + (dateTxt || ''));
        ctx.font = 'bold ' + Math.round(stampH * 0.38) + 'px Inter, Arial, sans-serif';
        ctx.fillText(single, w / 2, imgAreaH + stampH * 0.52, w - 12);
      }
    }

    // Cutting border
    if (includeBorder && photo.borderEnabled) {
      var bw = Math.max(1, Math.round((photo.borderWidth || 2) * (w / 420)));
      ctx.strokeStyle = photo.borderColor || '#334155';
      ctx.lineWidth = bw;
      ctx.strokeRect(bw / 2, bw / 2, w - bw, h - bw);
    }
  }

  function renderEditor() {
    var photo = activePhoto();
    if (!photo) return;
    var ratio = state.photoWmm / state.photoHmm;
    var baseH = 480;
    var baseW = Math.round(baseH * ratio);
    if (baseW > 460) { baseW = 460; baseH = Math.round(baseW / ratio); }

    els.editorCanvas.width = baseW;
    els.editorCanvas.height = baseH;
    renderPhotoToCanvas(photo, els.editorCanvas, true);
    els.guideSvg.style.display = state.showGuides ? 'block' : 'none';
    els.sizeBadge.textContent = round1(state.photoWmm) + ' × ' + round1(state.photoHmm) + ' mm';
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  /* ---------- Printable Sheet Math & Rendering ---------- */
  function getPaperDims() {
    var key = els.paperSize.value;
    var baseW, baseH, label;
    if (key === 'custom') {
      baseW = Math.max(50, Math.min(500, Number(els.paperW.value) || 102));
      baseH = Math.max(50, Math.min(500, Number(els.paperH.value) || 152));
      label = round1(baseW) + '×' + round1(baseH) + ' mm';
    } else {
      var p = PAPER_PRESETS[key] || PAPER_PRESETS['4x6'];
      baseW = p.w; baseH = p.h; label = p.label;
    }

    var margin = Number(els.margin.value);
    if (isNaN(margin)) margin = 2;
    var gap = Number(els.gap.value);
    if (isNaN(gap)) gap = 2;

    function fitCount(pw, ph) {
      var cols = Math.floor((pw - margin * 2 + gap) / (state.photoWmm + gap));
      var rows = Math.floor((ph - margin * 2 + gap) / (state.photoHmm + gap));
      return { cols: Math.max(0, cols), rows: Math.max(0, rows), total: Math.max(0, cols * rows) };
    }

    var chosenW = baseW, chosenH = baseH, grid;
    if (state.sheetOrient === 'portrait') {
      chosenW = Math.min(baseW, baseH);
      chosenH = Math.max(baseW, baseH);
      grid = fitCount(chosenW, chosenH);
    } else if (state.sheetOrient === 'landscape') {
      chosenW = Math.max(baseW, baseH);
      chosenH = Math.min(baseW, baseH);
      grid = fitCount(chosenW, chosenH);
    } else {
      // Auto pick whichever orientation fits more photos!
      var gPort = fitCount(Math.min(baseW, baseH), Math.max(baseW, baseH));
      var gLand = fitCount(Math.max(baseW, baseH), Math.min(baseW, baseH));
      if (gLand.total > gPort.total) {
        chosenW = Math.max(baseW, baseH);
        chosenH = Math.min(baseW, baseH);
        grid = gLand;
      } else {
        chosenW = Math.min(baseW, baseH);
        chosenH = Math.max(baseW, baseH);
        grid = gPort;
      }
    }

    return {
      wMm: chosenW,
      hMm: chosenH,
      label: label,
      cols: Math.max(1, grid.cols),
      rows: Math.max(1, grid.rows),
      maxCopies: Math.max(1, grid.total),
      gapMm: gap,
      marginMm: margin
    };
  }

  function renderQtyChips(maxCopies) {
    var html = '';
    var valid = QUICK_QTY_OPTIONS.filter(function (n) { return n <= maxCopies; });
    if (valid.indexOf(maxCopies) === -1) valid.push(maxCopies);
    valid.forEach(function (n) {
      var active = n === state.requestedCopies ? ' active' : '';
      html += '<button type="button" class="opt-chip' + active + '" data-qty="' + n + '">' + n + (n === maxCopies ? ' (Max)' : '') + '</button>';
    });
    els.qtyChips.innerHTML = html;
    els.qtyChips.querySelectorAll('[data-qty]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.requestedCopies = Number(btn.getAttribute('data-qty'));
        els.qtyInput.value = String(state.requestedCopies);
        updateSheetLayout(false);
      });
    });
  }

  function renderSheetCanvas(targetCanvas, dpi) {
    var dims = getPaperDims();
    var sheetW = mmToPx(dims.wMm, dpi);
    var sheetH = mmToPx(dims.hMm, dpi);
    targetCanvas.width = sheetW;
    targetCanvas.height = sheetH;
    var ctx = targetCanvas.getContext('2d');

    ctx.fillStyle = els.sheetBg.value || '#ffffff';
    ctx.fillRect(0, 0, sheetW, sheetH);

    var photoW = mmToPx(state.photoWmm, dpi);
    var photoH = mmToPx(state.photoHmm, dpi);
    var gapPx = mmToPx(dims.gapMm, dpi);

    var copies = Math.max(1, Math.min(state.requestedCopies, dims.maxCopies));
    var usedCols = Math.min(dims.cols, copies);
    var usedRows = Math.ceil(copies / dims.cols);

    var blockW = usedCols * photoW + Math.max(0, usedCols - 1) * gapPx;
    var blockH = usedRows * photoH + Math.max(0, usedRows - 1) * gapPx;
    var startX = Math.round((sheetW - blockW) / 2);
    var startY = Math.round((sheetH - blockH) / 2);

    // Pre-render unique photo tiles once for fast sheet rendering
    var tiles = [];
    if (state.mixPhotos && state.photos.length > 1) {
      tiles = state.photos.map(function (p) {
        var tc = document.createElement('canvas');
        tc.width = photoW; tc.height = photoH;
        renderPhotoToCanvas(p, tc, true);
        return tc;
      });
    } else {
      var active = activePhoto();
      if (!active) return dims;
      var tcSingle = document.createElement('canvas');
      tcSingle.width = photoW; tcSingle.height = photoH;
      renderPhotoToCanvas(active, tcSingle, true);
      tiles = [tcSingle];
    }

    var cutMode = els.cutMarks.value;
    var cutLen = Math.round(mmToPx(2.2, dpi));
    var lineW = Math.max(1, Math.round(dpi / 260));

    for (var i = 0; i < copies; i++) {
      var col = i % dims.cols;
      var row = Math.floor(i / dims.cols);
      var x = startX + col * (photoW + gapPx);
      var y = startY + row * (photoH + gapPx);
      var tile = tiles[i % tiles.length];
      ctx.drawImage(tile, x, y, photoW, photoH);

      if (cutMode === 'dashed') {
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.72)';
        ctx.lineWidth = lineW;
        ctx.setLineDash([Math.round(dpi * 0.04), Math.round(dpi * 0.03)]);
        var pad = Math.max(1, Math.round(gapPx / 2));
        if (gapPx > 0) {
          ctx.strokeRect(x - pad, y - pad, photoW + pad * 2, photoH + pad * 2);
        }
        ctx.restore();
      } else if (cutMode === 'corners') {
        ctx.save();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.lineWidth = lineW;
        // 4 subtle outer corner ticks
        ctx.beginPath();
        // Top-left
        ctx.moveTo(x - cutLen, y); ctx.lineTo(x - 2, y);
        ctx.moveTo(x, y - cutLen); ctx.lineTo(x, y - 2);
        // Top-right
        ctx.moveTo(x + photoW + 2, y); ctx.lineTo(x + photoW + cutLen, y);
        ctx.moveTo(x + photoW, y - cutLen); ctx.lineTo(x + photoW, y - 2);
        // Bottom-left
        ctx.moveTo(x - cutLen, y + photoH); ctx.lineTo(x - 2, y + photoH);
        ctx.moveTo(x, y + photoH + 2); ctx.lineTo(x, y + photoH + cutLen);
        // Bottom-right
        ctx.moveTo(x + photoW + 2, y + photoH); ctx.lineTo(x + photoW + cutLen, y + photoH);
        ctx.moveTo(x + photoW, y + photoH + 2); ctx.lineTo(x + photoW, y + photoH + cutLen);
        ctx.stroke();
        ctx.restore();
      }
    }

    return dims;
  }

  function updateSheetLayout(resetToMax) {
    var dims = getPaperDims();
    state.maxCopies = dims.maxCopies;
    if (resetToMax) {
      state.requestedCopies = dims.maxCopies;
    } else if (state.requestedCopies > dims.maxCopies) {
      state.requestedCopies = dims.maxCopies;
    }
    if (state.requestedCopies < 1) state.requestedCopies = 1;

    els.qtyInput.max = String(dims.maxCopies);
    els.qtyInput.value = String(state.requestedCopies);
    els.maxLabel.textContent = 'Max: ' + dims.maxCopies;
    renderQtyChips(dims.maxCopies);

    els.statPaper.textContent = dims.label;
    els.statCopies.textContent = String(state.requestedCopies);
    els.statGrid.textContent = Math.min(dims.cols, state.requestedCopies) + ' × ' + Math.ceil(state.requestedCopies / dims.cols);
    els.statPhoto.textContent = round1(state.photoWmm) + '×' + round1(state.photoHmm) + ' mm';
    els.sheetFitBadge.textContent = state.requestedCopies + ' copies on ' + dims.label + ' • 300 DPI';

    clearTimeout(state.sheetDebounce);
    state.sheetDebounce = setTimeout(function () {
      // Preview at crisp 110 DPI for fast interaction
      renderSheetCanvas(els.sheetCanvas, 110);
    }, 30);
  }

  /* ---------- Downloads: Single Photo & Print Sheet ---------- */
  async function downloadSinglePhoto() {
    var photo = activePhoto();
    if (!photo) return;
    var c = document.createElement('canvas');
    c.width = mmToPx(state.photoWmm, 300);
    c.height = mmToPx(state.photoHmm, 300);
    renderPhotoToCanvas(photo, c, true);

    var fmt = els.singleFmt.value;
    var targetKb = Number(els.singleKb.value) || 0;
    var mime = fmt === 'png' ? 'image/png' : fmt === 'webp' ? 'image/webp' : 'image/jpeg';
    var ext = fmt === 'png' ? 'png' : fmt === 'webp' ? 'webp' : 'jpg';

    var blob;
    if (targetKb > 0 && mime !== 'image/png') {
      var targetBytes = targetKb * 1024;
      var q = 0.92;
      blob = await canvasToBlob(c, mime, q);
      while (blob.size > targetBytes && q > 0.16) {
        q -= 0.08;
        blob = await canvasToBlob(c, mime, q);
      }
      // If still bigger than target KB, gently scale down dimensions
      if (blob.size > targetBytes) {
        var scale = 0.85;
        while (blob.size > targetBytes && scale >= 0.4) {
          var sc = document.createElement('canvas');
          sc.width = Math.round(c.width * scale);
          sc.height = Math.round(c.height * scale);
          sc.getContext('2d').drawImage(c, 0, 0, sc.width, sc.height);
          blob = await canvasToBlob(sc, mime, 0.52);
          scale -= 0.1;
        }
      }
    } else {
      blob = await canvasToBlob(c, mime, 0.94);
    }

    if (mime === 'image/jpeg') blob = await setJpegDpiBlob(blob, 300);
    triggerDownload(blob, 'passport-photo-' + round1(state.photoWmm) + 'x' + round1(state.photoHmm) + 'mm.' + ext);
    showToast('Downloaded single photo (' + Math.round(blob.size / 1024) + ' KB)', 'success');
  }

  async function downloadSheet(format) {
    if (!activePhoto()) return;
    showToast('Preparing 300 DPI print sheet...', 'info');
    await new Promise(function (r) { setTimeout(r, 20); });

    var hiCanvas = document.createElement('canvas');
    var dims = renderSheetCanvas(hiCanvas, 300);
    var baseName = 'passport-sheet-' + dims.label.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase() + '-' + state.requestedCopies + 'pcs';

    if (format === 'jpg') {
      var jBlob = await canvasToBlob(hiCanvas, 'image/jpeg', 0.95);
      jBlob = await setJpegDpiBlob(jBlob, 300);
      triggerDownload(jBlob, baseName + '.jpg');
      showToast('300 DPI JPG sheet downloaded!', 'success');
    } else if (format === 'png') {
      var pBlob = await canvasToBlob(hiCanvas, 'image/png', 1);
      triggerDownload(pBlob, baseName + '.png');
      showToast('300 DPI PNG sheet downloaded!', 'success');
    } else if (format === 'pdf') {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast('PDF library not loaded — check internet connection.', 'error');
        return;
      }
      var JsPDF = window.jspdf.jsPDF;
      var orient = dims.wMm > dims.hMm ? 'landscape' : 'portrait';
      var doc = new JsPDF({ orientation: orient, unit: 'mm', format: [dims.wMm, dims.hMm], compress: true });
      doc.setProperties({ title: 'Passport Photo Sheet (' + state.requestedCopies + ' copies)' });
      var dataUrl = hiCanvas.toDataURL('image/jpeg', 0.94);
      doc.addImage(dataUrl, 'JPEG', 0, 0, dims.wMm, dims.hMm, undefined, 'FAST');
      doc.save(baseName + '.pdf');
      showToast('Print-ready PDF downloaded (exact 1:1 size)!', 'success');
    } else if (format === 'print') {
      var printUrl = hiCanvas.toDataURL('image/jpeg', 0.94);
      var printArea = els.printArea;
      printArea.innerHTML = '<img src="' + printUrl + '" alt="Passport photo sheet">';
      setTimeout(function () { window.print(); }, 120);
    }
  }

  /* ---------- Multi-Photo Tray & Control Sync ---------- */
  function renderTray() {
    var esc = window.DSSanitize.escapeHtml;
    els.photoCount.textContent = String(state.photos.length);
    els.multiModeWrap.hidden = state.photos.length < 2;
    els.photoTray.innerHTML = '';
    state.photos.forEach(function (p, i) {
      var div = document.createElement('div');
      div.className = 'tray-thumb' + (i === state.activeIdx ? ' active' : '');
      div.title = p.name;
      div.innerHTML = '<img src="' + p.objectUrl + '" alt="' + esc(p.name) + '">' +
        (state.photos.length > 1 ? '<button type="button" title="Remove">&times;</button>' : '');
      div.addEventListener('click', function () {
        state.activeIdx = i;
        syncControlsFromPhoto();
        renderTray();
        renderEditor();
        updateSheetLayout(false);
      });
      var delBtn = div.querySelector('button');
      if (delBtn) {
        delBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          URL.revokeObjectURL(p.objectUrl);
          state.photos.splice(i, 1);
          if (state.activeIdx >= state.photos.length) state.activeIdx = state.photos.length - 1;
          syncControlsFromPhoto();
          renderTray();
          renderEditor();
          updateSheetLayout(false);
        });
      }
      els.photoTray.appendChild(div);
    });
  }

  function syncControlsFromPhoto() {
    var p = activePhoto();
    if (!p) return;
    els.zoom.value = String(Math.round(p.zoom * 100));
    els.zoomVal.textContent = Math.round(p.zoom * 100) + '%';
    els.angle.value = String(p.angle);
    els.angleVal.textContent = p.angle + '°';
    els.bri.value = String(p.brightness);
    els.briVal.textContent = p.brightness + '%';
    els.con.value = String(p.contrast);
    els.conVal.textContent = p.contrast + '%';
    els.sat.value = String(p.saturation);
    els.satVal.textContent = p.saturation + '%';
    els.warm.value = String(p.warmth);
    els.warmVal.textContent = String(p.warmth);
    els.bgTol.value = String(p.bgTol);
    els.bgTolVal.textContent = String(p.bgTol);
    els.bgSoft.value = String(p.bgSoft);
    els.bgSoftVal.textContent = String(p.bgSoft);
    els.bgControls.hidden = p.bgMode === 'original';

    els.bgSwatches.querySelectorAll('.color-swatch').forEach(function (sw) {
      sw.classList.toggle('active', sw.getAttribute('data-bg') === p.bgMode);
    });

    els.stampEnabled.checked = p.stampEnabled;
    els.stampFields.hidden = !p.stampEnabled;
    els.stampName.value = p.stampName;
    els.stampDate.value = p.stampDate;
    els.stampBg.value = p.stampBg;
    els.stampFg.value = p.stampFg;

    els.borderEnabled.checked = p.borderEnabled;
    els.borderFields.hidden = !p.borderEnabled;
    els.borderColor.value = p.borderColor;
    els.borderWidth.value = String(p.borderWidth);
  }

  /* ---------- Touch-Up Brush Modal ---------- */
  var brushState = { mode: 'erase', drawing: false, size: 24, canvas: null, ctx: null, previewBg: '#d8ecff' };

  function openTouchupModal() {
    var photo = activePhoto();
    if (!photo) return;
    var processed = buildBgRemovedCanvas(photo);
    if (!photo.manualMaskCanvas) {
      photo.manualMaskCanvas = document.createElement('canvas');
      photo.manualMaskCanvas.width = processed.width;
      photo.manualMaskCanvas.height = processed.height;
    }
    var c = els.touchupCanvas;
    c.width = processed.width;
    c.height = processed.height;
    brushState.canvas = c;
    brushState.ctx = c.getContext('2d');
    brushState.previewBg = photo.bgMode !== 'original' ? photo.bgMode : '#d8ecff';
    redrawTouchup();
    els.touchupModal.hidden = false;
  }

  function redrawTouchup() {
    var photo = activePhoto();
    if (!photo || !brushState.ctx) return;
    var c = brushState.canvas;
    var ctx = brushState.ctx;
    photo._maskDirty = true;
    var processed = buildBgRemovedCanvas(photo);
    ctx.fillStyle = brushState.previewBg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(processed, 0, 0);
  }

  function paintBrushStroke(e) {
    var photo = activePhoto();
    if (!photo || !photo.manualMaskCanvas) return;
    var c = brushState.canvas;
    var rect = c.getBoundingClientRect();
    var clientX = e.touches ? e.touches[0].clientX : e.clientX;
    var clientY = e.touches ? e.touches[0].clientY : e.clientY;
    var x = (clientX - rect.left) * (c.width / rect.width);
    var y = (clientY - rect.top) * (c.height / rect.height);
    var mCtx = photo.manualMaskCanvas.getContext('2d');
    mCtx.fillStyle = brushState.mode === 'erase' ? '#000000' : '#ffffff';
    mCtx.beginPath();
    mCtx.arc(x, y, Number(els.brushSize.value) || 24, 0, Math.PI * 2);
    mCtx.fill();
    redrawTouchup();
  }

  function refreshAll() {
    renderEditor();
    updateSheetLayout(false);
  }

  function init() {
    window.DSLayout.initLayout();

    els = {
      fileInput: $('pp-file-input'),
      cameraInput: $('pp-camera-input'),
      uploadScreen: $('pp-upload-screen'),
      studio: $('pp-studio'),
      editorCanvas: $('pp-editor-canvas'),
      canvasBox: $('pp-canvas-box'),
      guideSvg: $('pp-guide-svg'),
      sizeBadge: $('pp-size-badge'),
      photoCount: $('pp-photo-count'),
      photoTray: $('pp-photo-tray'),
      preset: $('pp-preset'),
      customSizeWrap: $('pp-custom-size-wrap'),
      customW: $('pp-custom-w'),
      customH: $('pp-custom-h'),
      customUnit: $('pp-custom-unit'),
      zoom: $('pp-zoom'), zoomVal: $('pp-zoom-val'),
      angle: $('pp-angle'), angleVal: $('pp-angle-val'),
      singleFmt: $('pp-single-fmt'),
      singleKb: $('pp-single-kb'),
      bri: $('pp-bri'), briVal: $('pp-bri-val'),
      con: $('pp-con'), conVal: $('pp-con-val'),
      sat: $('pp-sat'), satVal: $('pp-sat-val'),
      warm: $('pp-warm'), warmVal: $('pp-warm-val'),
      bgSwatches: $('pp-bg-swatches'),
      bgCustom: $('pp-bg-custom'),
      bgControls: $('pp-bg-controls'),
      bgTol: $('pp-bg-tol'), bgTolVal: $('pp-bg-tol-val'),
      bgSoft: $('pp-bg-soft'), bgSoftVal: $('pp-bg-soft-val'),
      stampEnabled: $('pp-stamp-enabled'),
      stampFields: $('pp-stamp-fields'),
      stampName: $('pp-stamp-name'),
      stampDate: $('pp-stamp-date'),
      stampBg: $('pp-stamp-bg'),
      stampFg: $('pp-stamp-fg'),
      borderEnabled: $('pp-border-enabled'),
      borderFields: $('pp-border-fields'),
      borderColor: $('pp-border-color'),
      borderWidth: $('pp-border-width'),
      paperSize: $('pp-paper-size'),
      customPaperWrap: $('pp-custom-paper-wrap'),
      paperW: $('pp-paper-w'),
      paperH: $('pp-paper-h'),
      sheetOrient: $('pp-sheet-orient'),
      qtyInput: $('pp-qty-input'),
      maxLabel: $('pp-max-label'),
      qtyChips: $('pp-qty-chips'),
      gap: $('pp-gap'), gapVal: $('pp-gap-val'),
      margin: $('pp-margin'), marginVal: $('pp-margin-val'),
      cutMarks: $('pp-cut-marks'),
      sheetBg: $('pp-sheet-bg'),
      multiModeWrap: $('pp-multi-mode-wrap'),
      mixPhotos: $('pp-mix-photos'),
      sheetFitBadge: $('pp-sheet-fit-badge'),
      statPaper: $('pp-stat-paper'),
      statCopies: $('pp-stat-copies'),
      statGrid: $('pp-stat-grid'),
      statPhoto: $('pp-stat-photo'),
      sheetCanvas: $('pp-sheet-canvas'),
      touchupModal: $('pp-touchup-modal'),
      touchupCanvas: $('pp-touchup-canvas'),
      brushSize: $('pp-brush-size'),
      printArea: $('passport-print-area'),
      toast: $('pp-toast')
    };

    // Upload triggers
    $('pp-select-btn').addEventListener('click', function (e) { e.stopPropagation(); els.fileInput.click(); });
    $('pp-camera-btn').addEventListener('click', function (e) { e.stopPropagation(); els.cameraInput.click(); });
    $('pp-add-photo-btn').addEventListener('click', function () { els.fileInput.click(); });
    els.uploadScreen.addEventListener('click', function () { els.fileInput.click(); });
    els.uploadScreen.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
    });
    els.fileInput.addEventListener('change', function () { addPhotoFiles(els.fileInput.files); els.fileInput.value = ''; });
    els.cameraInput.addEventListener('change', function () { addPhotoFiles(els.cameraInput.files); els.cameraInput.value = ''; });

    ['dragenter', 'dragover'].forEach(function (ev) {
      els.uploadScreen.addEventListener(ev, function (e) { e.preventDefault(); els.uploadScreen.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      els.uploadScreen.addEventListener(ev, function (e) { e.preventDefault(); els.uploadScreen.classList.remove('dragover'); });
    });
    els.uploadScreen.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) addPhotoFiles(e.dataTransfer.files);
    });

    // Clipboard paste (Ctrl+V)
    document.addEventListener('paste', function (e) {
      var items = (e.clipboardData && e.clipboardData.items) || [];
      var files = [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image/') === 0) {
          var f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) addPhotoFiles(files);
    });

    // Tabs
    document.querySelectorAll('[data-pp-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-pp-tab');
        document.querySelectorAll('[data-pp-tab]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        document.querySelectorAll('[id^="pp-tab-"]').forEach(function (p) { p.classList.toggle('active', p.id === 'pp-tab-' + tab); });
      });
    });

    // Canvas drag-to-position & wheel zoom
    var dragging = null;
    function startDrag(e) {
      var p = activePhoto();
      if (!p) return;
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      dragging = { sx: cx, sy: cy, ox: p.offsetX, oy: p.offsetY };
      e.preventDefault();
    }
    function moveDrag(e) {
      if (!dragging) return;
      var p = activePhoto();
      if (!p) return;
      e.preventDefault();
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      var rect = els.editorCanvas.getBoundingClientRect();
      p.offsetX = Math.max(-0.9, Math.min(0.9, dragging.ox + (cx - dragging.sx) / rect.width));
      p.offsetY = Math.max(-0.9, Math.min(0.9, dragging.oy + (cy - dragging.sy) / rect.height));
      renderEditor();
    }
    function endDrag() {
      if (dragging) { dragging = null; updateSheetLayout(false); }
    }
    els.canvasBox.addEventListener('mousedown', startDrag);
    window.addEventListener('mousemove', moveDrag);
    window.addEventListener('mouseup', endDrag);
    els.canvasBox.addEventListener('touchstart', startDrag, { passive: false });
    window.addEventListener('touchmove', moveDrag, { passive: false });
    window.addEventListener('touchend', endDrag);
    els.canvasBox.addEventListener('wheel', function (e) {
      var p = activePhoto();
      if (!p) return;
      e.preventDefault();
      p.zoom = Math.max(0.4, Math.min(3, p.zoom + (e.deltaY < 0 ? 0.06 : -0.06)));
      els.zoom.value = String(Math.round(p.zoom * 100));
      els.zoomVal.textContent = Math.round(p.zoom * 100) + '%';
      refreshAll();
    }, { passive: false });
    els.canvasBox.addEventListener('dblclick', async function () {
      var p = activePhoto();
      if (!p) return;
      await autoCenterPhoto(p);
      syncControlsFromPhoto();
      refreshAll();
    });

    // Quick stage buttons
    $('pp-toggle-guides').addEventListener('click', function () {
      state.showGuides = !state.showGuides;
      this.innerHTML = '<i class="fa-solid fa-face-smile"></i> Guides: ' + (state.showGuides ? 'On' : 'Off');
      renderEditor();
    });
    $('pp-auto-center-btn').addEventListener('click', async function () {
      var p = activePhoto();
      if (!p) return;
      await autoCenterPhoto(p);
      syncControlsFromPhoto();
      refreshAll();
    });
    $('pp-rot-left-btn').addEventListener('click', function () {
      var p = activePhoto(); if (!p) return;
      p.rotation90 = (p.rotation90 + 270) % 360; refreshAll();
    });
    $('pp-rot-right-btn').addEventListener('click', function () {
      var p = activePhoto(); if (!p) return;
      p.rotation90 = (p.rotation90 + 90) % 360; refreshAll();
    });
    $('pp-flip-btn').addEventListener('click', function () {
      var p = activePhoto(); if (!p) return;
      p.flipX = !p.flipX; refreshAll();
    });
    $('pp-dl-single-btn').addEventListener('click', downloadSinglePhoto);
    $('pp-reset-all-btn').addEventListener('click', async function () {
      var p = activePhoto(); if (!p) return;
      p.brightness = 100; p.contrast = 100; p.saturation = 100; p.warmth = 0;
      p.bgMode = 'original'; p.angle = 0; p.rotation90 = 0; p.flipX = false;
      p.manualMaskCanvas = null;
      await autoCenterPhoto(p);
      syncControlsFromPhoto();
      refreshAll();
      showToast('Photo reset to defaults', 'info');
    });

    // Preset / custom photo size
    function applyCustomSize() {
      var w = Math.max(10, Number(els.customW.value) || 35);
      var h = Math.max(10, Number(els.customH.value) || 45);
      var unit = els.customUnit.value;
      var mult = unit === 'cm' ? 10 : unit === 'in' ? 25.4 : 1;
      state.photoWmm = Math.min(180, w * mult);
      state.photoHmm = Math.min(240, h * mult);
      renderEditor();
      updateSheetLayout(true);
    }
    els.preset.addEventListener('change', function () {
      var v = els.preset.value;
      els.customSizeWrap.hidden = v !== 'custom';
      if (v === 'custom') return applyCustomSize();
      var pre = PHOTO_PRESETS[v] || PHOTO_PRESETS['35x45'];
      state.photoWmm = pre.w;
      state.photoHmm = pre.h;
      renderEditor();
      updateSheetLayout(true);
    });
    [els.customW, els.customH, els.customUnit].forEach(function (el) { el.addEventListener('input', applyCustomSize); });

    // Zoom & angle sliders
    els.zoom.addEventListener('input', function () {
      var p = activePhoto(); if (!p) return;
      p.zoom = Number(els.zoom.value) / 100;
      els.zoomVal.textContent = els.zoom.value + '%';
      refreshAll();
    });
    els.angle.addEventListener('input', function () {
      var p = activePhoto(); if (!p) return;
      p.angle = Number(els.angle.value);
      els.angleVal.textContent = p.angle + '°';
      refreshAll();
    });

    // Looks & adjustments
    $('pp-looks').querySelectorAll('.opt-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = activePhoto(); if (!p) return;
        $('pp-looks').querySelectorAll('.opt-chip').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var lk = btn.getAttribute('data-look');
        if (lk === 'normal') { p.brightness = 100; p.contrast = 100; p.saturation = 100; p.warmth = 0; }
        if (lk === 'bright') { p.brightness = 114; p.contrast = 108; p.saturation = 104; p.warmth = 4; }
        if (lk === 'warm') { p.brightness = 108; p.contrast = 105; p.saturation = 108; p.warmth = 16; }
        if (lk === 'bw') { p.brightness = 106; p.contrast = 122; p.saturation = 0; p.warmth = 0; }
        syncControlsFromPhoto();
        refreshAll();
      });
    });

    [['bri', 'brightness', '%'], ['con', 'contrast', '%'], ['sat', 'saturation', '%'], ['warm', 'warmth', '']].forEach(function (cfg) {
      els[cfg[0]].addEventListener('input', function () {
        var p = activePhoto(); if (!p) return;
        p[cfg[1]] = Number(els[cfg[0]].value);
        els[cfg[0] + 'Val'].textContent = p[cfg[1]] + cfg[2];
        refreshAll();
      });
    });

    // Background swatches & removal controls
    els.bgSwatches.querySelectorAll('.color-swatch').forEach(function (sw) {
      sw.addEventListener('click', function () {
        var p = activePhoto(); if (!p) return;
        p.bgMode = sw.getAttribute('data-bg');
        els.bgSwatches.querySelectorAll('.color-swatch').forEach(function (s) { s.classList.toggle('active', s === sw); });
        els.bgControls.hidden = p.bgMode === 'original';
        refreshAll();
      });
    });
    els.bgCustom.addEventListener('input', function () {
      var p = activePhoto(); if (!p) return;
      p.bgMode = els.bgCustom.value;
      els.bgSwatches.querySelectorAll('.color-swatch').forEach(function (s) { s.classList.remove('active'); });
      els.bgControls.hidden = false;
      refreshAll();
    });
    els.bgTol.addEventListener('input', function () {
      var p = activePhoto(); if (!p) return;
      p.bgTol = Number(els.bgTol.value);
      els.bgTolVal.textContent = String(p.bgTol);
      refreshAll();
    });
    els.bgSoft.addEventListener('input', function () {
      var p = activePhoto(); if (!p) return;
      p.bgSoft = Number(els.bgSoft.value);
      els.bgSoftVal.textContent = String(p.bgSoft);
      refreshAll();
    });

    // Touch-up modal
    $('pp-touchup-btn').addEventListener('click', openTouchupModal);
    $('pp-brush-erase').addEventListener('click', function () {
      brushState.mode = 'erase';
      this.classList.add('active');
      $('pp-brush-restore').classList.remove('active');
    });
    $('pp-brush-restore').addEventListener('click', function () {
      brushState.mode = 'restore';
      this.classList.add('active');
      $('pp-brush-erase').classList.remove('active');
    });
    els.touchupCanvas.addEventListener('mousedown', function (e) { brushState.drawing = true; paintBrushStroke(e); });
    window.addEventListener('mousemove', function (e) { if (brushState.drawing) paintBrushStroke(e); });
    window.addEventListener('mouseup', function () { brushState.drawing = false; });
    els.touchupCanvas.addEventListener('touchstart', function (e) { e.preventDefault(); brushState.drawing = true; paintBrushStroke(e); }, { passive: false });
    els.touchupCanvas.addEventListener('touchmove', function (e) { if (brushState.drawing) { e.preventDefault(); paintBrushStroke(e); } }, { passive: false });
    els.touchupCanvas.addEventListener('touchend', function () { brushState.drawing = false; });
    $('pp-touchup-clear').addEventListener('click', function () {
      var p = activePhoto(); if (!p) return;
      p.manualMaskCanvas = null;
      p._maskDirty = true;
      redrawTouchup();
    });
    function closeTouchup() { els.touchupModal.hidden = true; refreshAll(); }
    $('pp-touchup-close').addEventListener('click', closeTouchup);
    $('pp-touchup-done').addEventListener('click', closeTouchup);

    // Stamp & border
    els.stampEnabled.addEventListener('change', function () {
      var p = activePhoto(); if (!p) return;
      p.stampEnabled = els.stampEnabled.checked;
      els.stampFields.hidden = !p.stampEnabled;
      refreshAll();
    });
    els.stampName.addEventListener('input', function () { var p = activePhoto(); if (p) { p.stampName = els.stampName.value; refreshAll(); } });
    els.stampDate.addEventListener('input', function () { var p = activePhoto(); if (p) { p.stampDate = els.stampDate.value; refreshAll(); } });
    els.stampBg.addEventListener('input', function () { var p = activePhoto(); if (p) { p.stampBg = els.stampBg.value; refreshAll(); } });
    els.stampFg.addEventListener('input', function () { var p = activePhoto(); if (p) { p.stampFg = els.stampFg.value; refreshAll(); } });
    $('pp-today-btn').addEventListener('click', function () {
      var p = activePhoto(); if (!p) return;
      var d = new Date();
      var txt = String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
      els.stampDate.value = txt;
      p.stampDate = txt;
      refreshAll();
    });
    els.borderEnabled.addEventListener('change', function () {
      var p = activePhoto(); if (!p) return;
      p.borderEnabled = els.borderEnabled.checked;
      els.borderFields.hidden = !p.borderEnabled;
      refreshAll();
    });
    els.borderColor.addEventListener('input', function () { var p = activePhoto(); if (p) { p.borderColor = els.borderColor.value; refreshAll(); } });
    els.borderWidth.addEventListener('input', function () { var p = activePhoto(); if (p) { p.borderWidth = Number(els.borderWidth.value) || 2; refreshAll(); } });

    // Sheet settings
    els.paperSize.addEventListener('change', function () {
      els.customPaperWrap.hidden = els.paperSize.value !== 'custom';
      updateSheetLayout(true);
    });
    [els.paperW, els.paperH].forEach(function (el) { el.addEventListener('input', function () { updateSheetLayout(true); }); });

    els.sheetOrient.querySelectorAll('.opt-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        els.sheetOrient.querySelectorAll('.opt-chip').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        state.sheetOrient = btn.getAttribute('data-val');
        updateSheetLayout(true);
      });
    });

    $('pp-max-fill-btn').addEventListener('click', function () { updateSheetLayout(true); });
    $('pp-qty-minus').addEventListener('click', function () {
      state.requestedCopies = Math.max(1, state.requestedCopies - 1);
      updateSheetLayout(false);
    });
    $('pp-qty-plus').addEventListener('click', function () {
      state.requestedCopies = Math.min(state.maxCopies, state.requestedCopies + 1);
      updateSheetLayout(false);
    });
    els.qtyInput.addEventListener('input', function () {
      var v = Number(els.qtyInput.value);
      if (!isNaN(v) && v >= 1) {
        state.requestedCopies = Math.min(state.maxCopies, Math.round(v));
        updateSheetLayout(false);
      }
    });

    els.gap.addEventListener('input', function () { els.gapVal.textContent = els.gap.value; updateSheetLayout(false); });
    els.margin.addEventListener('input', function () { els.marginVal.textContent = els.margin.value; updateSheetLayout(false); });
    els.cutMarks.addEventListener('change', function () { updateSheetLayout(false); });
    els.sheetBg.addEventListener('input', function () { updateSheetLayout(false); });
    els.mixPhotos.addEventListener('change', function () { state.mixPhotos = els.mixPhotos.checked; updateSheetLayout(false); });

    // Sheet export buttons
    $('pp-dl-sheet-pdf').addEventListener('click', function () { downloadSheet('pdf'); });
    $('pp-dl-sheet-jpg').addEventListener('click', function () { downloadSheet('jpg'); });
    $('pp-dl-sheet-png').addEventListener('click', function () { downloadSheet('png'); });
    $('pp-print-btn').addEventListener('click', function () { downloadSheet('print'); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') els.touchupModal.hidden = true;
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
