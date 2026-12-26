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

  function olStyleToHtmlType(styleType) {
    if (styleType === 'lower-alpha') return 'a';
    if (styleType === 'upper-alpha') return 'A';
    if (styleType === 'lower-roman') return 'i';
    if (styleType === 'upper-roman') return 'I';
    return '1';
  }

  function applyListStyleToElement(listEl, styleType) {
    if (!listEl || !styleType) return;
    listEl.style.listStyleType = styleType;
    if (listEl.tagName === 'OL') {
      var ht = olStyleToHtmlType(styleType);
      if (ht === '1') listEl.removeAttribute('type');
      else listEl.setAttribute('type', ht);
    }
  }

  function getVisualBlockTargets(ve, range) {
    if (!ve || !range) return [];
    var blockSelector = 'p, h1, h2, h3, h4, li, blockquote, td, th';
    var targets = [];

    function pushUnique(el) {
      if (el && el !== ve && ve.contains(el) && targets.indexOf(el) === -1) {
        targets.push(el);
      }
    }

    if (range.collapsed) {
      var startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (!startEl) return [];
      var hit = startEl.closest ? startEl.closest(blockSelector) : null;
      if (hit && ve.contains(hit)) {
        pushUnique(hit);
      } else {
        var divHit = startEl.closest ? startEl.closest('div') : null;
        if (divHit && divHit !== ve && ve.contains(divHit)) pushUnique(divHit);
      }
      return targets;
    }

    var allBlocks = ve.querySelectorAll(blockSelector);
    for (var i = 0; i < allBlocks.length; i++) {
      var b = allBlocks[i];
      // Skip cells that wrap inner paragraphs which are themselves selected
      if ((b.tagName === 'TD' || b.tagName === 'TH') && b.querySelector('p, li, h1, h2, h3, h4')) {
        try {
          if (range.intersectsNode(b)) {
            var innerHit = false;
            var inners = b.querySelectorAll('p, li, h1, h2, h3, h4');
            for (var j = 0; j < inners.length; j++) {
              if (range.intersectsNode(inners[j])) { innerHit = true; break; }
            }
            if (innerHit) continue;
          }
        } catch (e) {}
      }
      try {
        if (range.intersectsNode(b)) pushUnique(b);
      } catch (e) {}
    }

    if (!targets.length) {
      var anc = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
      if (anc && anc !== ve && anc.closest) {
        var fallback = anc.closest(blockSelector);
        if (fallback && ve.contains(fallback)) pushUnique(fallback);
      }
    }
    return targets;
  }

  function getVisualActiveList(ve, range) {
    if (!ve || !range) return null;
    var node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    if (!node || !ve.contains(node)) return null;
    var li = node.closest ? node.closest('li') : null;
    if (li && ve.contains(li)) {
      var listEl = li.closest('ul, ol');
      if (listEl && ve.contains(listEl)) return listEl;
    }
    return null;
  }

  function unwrapVisualListSelection(ve, range) {
    var targets = getVisualBlockTargets(ve, range).filter(function (el) { return el.tagName === 'LI'; });
    if (!targets.length) {
      try { document.execCommand('outdent', false, null); } catch (e) {}
      return;
    }
    var listEl = targets[0].closest('ul, ol');
    if (!listEl) return;
    // Check if nested list -> outdent first
    if (listEl.parentElement && listEl.parentElement.closest('ul, ol')) {
      document.execCommand('outdent', false, null);
      return;
    }
    // Use native toggle to cleanly exit list back to paragraph
    var listTag = listEl.tagName;
    document.execCommand(listTag === 'OL' ? 'insertOrderedList' : 'insertUnorderedList', false, null);
  }

  function updateFormatToolbarState() {
    var activeAlign = '';
    var activeList = '';
    var activeListStyle = '';

    if (editorMode === 'quill' && quill) {
      var qr = quill.getSelection() || lastQuillRange;
      if (qr) {
        try {
          var fmts = quill.getFormat(qr);
          activeAlign = fmts.align || 'left';
          activeList = fmts.list || '';
          activeListStyle = fmts.listStyle || '';
        } catch (e) {}
      }
    } else if (editorMode === 'visual') {
      var ve = document.getElementById('visual-table-editor');
      var sel = window.getSelection();
      var r = null;
      if (ve && sel && sel.rangeCount > 0 && ve.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        r = sel.getRangeAt(0);
      } else if (ve && lastVisualRange && ve.contains(lastVisualRange.commonAncestorContainer)) {
        r = lastVisualRange;
      }
      if (ve && r) {
        var targets = getVisualBlockTargets(ve, r);
        if (targets.length) {
          var t = targets[0];
          var ta = t.style && t.style.textAlign ? t.style.textAlign : '';
          if (!ta && t.classList) {
            if (t.classList.contains('ql-align-center')) ta = 'center';
            else if (t.classList.contains('ql-align-right')) ta = 'right';
            else if (t.classList.contains('ql-align-justify')) ta = 'justify';
            else if (t.classList.contains('ql-align-left')) ta = 'left';
          }
          if (!ta) {
            try { ta = window.getComputedStyle(t).textAlign || 'left'; } catch (e) { ta = 'left'; }
          }
          if (ta === 'start') ta = 'left';
          if (ta === 'end') ta = 'right';
          activeAlign = ta;
        }
        var lst = getVisualActiveList(ve, r);
        if (lst) {
          activeList = lst.tagName === 'OL' ? 'ordered' : 'bullet';
          activeListStyle = lst.style && lst.style.listStyleType ? lst.style.listStyleType : '';
        }
      }
    }

    document.querySelectorAll('[data-align-cmd]').forEach(function (btn) {
      btn.classList.toggle('active', Boolean(activeAlign) && btn.getAttribute('data-align-cmd') === activeAlign);
    });
    document.querySelectorAll('[data-list-cmd="bullet"], [data-list-cmd="ordered"]').forEach(function (btn) {
      btn.classList.toggle('active', Boolean(activeList) && btn.getAttribute('data-list-cmd') === activeList);
    });

    if (activeList === 'bullet' && activeListStyle) {
      var ulSel = document.getElementById('editor-ul-style');
      if (ulSel && Array.prototype.some.call(ulSel.options, function (o) { return o.value === activeListStyle; })) {
        ulSel.value = activeListStyle;
      }
    }
    if (activeList === 'ordered' && activeListStyle) {
      var olSel = document.getElementById('editor-ol-style');
      if (olSel && Array.prototype.some.call(olSel.options, function (o) { return o.value === activeListStyle; })) {
        olSel.value = activeListStyle;
      }
    }
  }

  function applyAlignToEditor(align) {
    if (!/^(left|center|right|justify)$/.test(align)) return;

    if (editorMode === 'quill' && quill) {
      quill.focus();
      var targetRange = lastQuillRange || quill.getSelection(true) || { index: 0, length: 0 };
      quill.setSelection(targetRange.index, targetRange.length, 'silent');
      quill.format('align', align);
      // Guarantee visible inline style="text-align: ..." even for explicit Left in Quill 1.3.7
      try {
        var curLines = quill.getLines(targetRange.index, Math.max(1, targetRange.length));
        curLines.forEach(function (ln) {
          if (ln && ln.domNode) {
            ln.domNode.style.textAlign = align;
            ln.domNode.classList.remove('ql-align-left', 'ql-align-center', 'ql-align-right', 'ql-align-justify');
          }
        });
      } catch (e) {}
      var updated = quill.getSelection();
      if (updated) lastQuillRange = { index: updated.index, length: updated.length };
      updateFormatToolbarState();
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
      var targets = [];
      if (sel && sel.rangeCount > 0 && ve.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        targets = getVisualBlockTargets(ve, sel.getRangeAt(0));
      }
      if (!targets.length && sel && sel.rangeCount > 0 && ve.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        try {
          document.execCommand('formatBlock', false, 'P');
          if (sel.rangeCount > 0) targets = getVisualBlockTargets(ve, sel.getRangeAt(0));
        } catch (e) {}
      }
      if (!targets.length && lastFocusedCell && ve.contains(lastFocusedCell)) {
        targets = [lastFocusedCell];
      }
      if (!targets.length) {
        var firstBlock = ve.querySelector('p, h1, h2, h3, h4, li, blockquote, td, th');
        if (firstBlock) targets = [firstBlock];
      }
      if (!targets.length) {
        window.DSAdminUI.toast('Click inside a paragraph, heading, list item, or table cell first.', 'info');
        return;
      }
      targets.forEach(function (el) {
        el.style.textAlign = align;
        el.classList.remove('ql-align-left', 'ql-align-center', 'ql-align-right', 'ql-align-justify');
        // Keep table cell alignment consistent when aligning a single-paragraph cell
        var cell = el.closest && el.closest('td, th');
        if (cell && ve.contains(cell) && el !== cell) {
          var innerBlocks = cell.querySelectorAll('p, h1, h2, h3, h4');
          if (innerBlocks.length === 1) cell.style.textAlign = align;
        }
      });
      if (sel && sel.rangeCount > 0 && ve.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        lastVisualRange = sel.getRangeAt(0).cloneRange();
      }
      updateFormatToolbarState();
      return;
    }

    if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      var start = typeof he.selectionStart === 'number' ? he.selectionStart : lastHtmlRange.start;
      var end = typeof he.selectionEnd === 'number' ? he.selectionEnd : lastHtmlRange.end;
      var selected = he.value.slice(start, end);
      var setAlignOnTag = function (tagStr) {
        return tagStr.replace(/^(<(?:p|h[1-4]|div|li|blockquote|td|th)\b)([^>]*)(>)/i, function (_, tag, attrs, close) {
          if (/style="[^"]*text-align\s*:[^"]*"/i.test(attrs)) {
            attrs = attrs.replace(/text-align\s*:\s*[a-z]+/i, 'text-align: ' + align);
          } else if (/style="/i.test(attrs)) {
            attrs = attrs.replace(/style="/i, 'style="text-align: ' + align + '; ');
          } else {
            attrs += ' style="text-align: ' + align + ';"';
          }
          return tag + attrs + close;
        });
      };

      if (selected && /^\s*<(p|h[1-4]|div|li|blockquote|td|th)\b/i.test(selected)) {
        var leadWs = (selected.match(/^\s*/) || [''])[0];
        var wrapped = leadWs + setAlignOnTag(selected.slice(leadWs.length));
        he.value = he.value.slice(0, start) + wrapped + he.value.slice(end);
        he.focus();
        he.setSelectionRange(start, start + wrapped.length);
        lastHtmlRange = { start: start, end: start + wrapped.length };
        updateFormatToolbarState();
        return;
      }

      // If cursor is inside an existing block tag with no selection, update that opening tag
      if (start === end) {
        var before = he.value.slice(0, start);
        var openMatches = [];
        var re = /<(p|h[1-4]|div|li|blockquote|td|th)\b[^>]*>/gi;
        var m;
        while ((m = re.exec(before)) !== null) {
          openMatches.push({ idx: m.index, text: m[0] });
        }
        if (openMatches.length) {
          var lastOpen = openMatches[openMatches.length - 1];
          var updatedOpen = setAlignOnTag(lastOpen.text);
          he.value = he.value.slice(0, lastOpen.idx) + updatedOpen + he.value.slice(lastOpen.idx + lastOpen.text.length);
          var delta = updatedOpen.length - lastOpen.text.length;
          he.focus();
          he.setSelectionRange(start + delta, start + delta);
          lastHtmlRange = { start: start + delta, end: start + delta };
          updateFormatToolbarState();
          return;
        }
      }

      var wrappedNew = '<p style="text-align: ' + align + ';">' + (selected || 'Aligned text here') + '</p>';
      he.value = he.value.slice(0, start) + wrappedNew + he.value.slice(end);
      he.focus();
      he.setSelectionRange(start, start + wrappedNew.length);
      lastHtmlRange = { start: start, end: start + wrappedNew.length };
      updateFormatToolbarState();
    }
  }

  function applyQuillListContainerStyle(styleType) {
    if (!quill || !styleType) return;
    quill.format('listStyle', styleType);
    // Also mirror style onto the immediate parent <ol>/<ul> DOM node so export/preview match 100%
    try {
      var qr = quill.getSelection();
      if (qr) {
        var lineInfo = quill.getLine(qr.index);
        if (lineInfo && lineInfo[0] && lineInfo[0].domNode) {
          var parentList = lineInfo[0].domNode.closest('ol, ul');
          if (parentList) applyListStyleToElement(parentList, styleType);
        }
      }
    } catch (e) {}
  }

  function applyListToEditor(cmd, explicitStyle) {
    var ulStyle = (document.getElementById('editor-ul-style') || {}).value || 'disc';
    var olStyle = (document.getElementById('editor-ol-style') || {}).value || 'decimal';

    if (editorMode === 'quill' && quill) {
      quill.focus();
      if (lastQuillRange) {
        quill.setSelection(lastQuillRange.index, lastQuillRange.length, 'silent');
      }
      var cur = quill.getFormat(quill.getSelection() || undefined);
      if (cmd === 'bullet' || cmd === 'ordered') {
        var targetStyle = explicitStyle || (cmd === 'ordered' ? olStyle : ulStyle);
        if (cur.list === cmd && !explicitStyle) {
          quill.format('list', false);
          quill.format('listStyle', false);
        } else {
          quill.format('list', cmd);
          applyQuillListContainerStyle(targetStyle);
        }
      } else if (cmd === 'indent') {
        quill.format('indent', '+1');
      } else if (cmd === 'outdent') {
        quill.format('indent', '-1');
      } else if (cmd === 'none') {
        quill.format('list', false);
        quill.format('listStyle', false);
      }
      var qUpd = quill.getSelection();
      if (qUpd) lastQuillRange = { index: qUpd.index, length: qUpd.length };
      updateFormatToolbarState();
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
      if (!sel || sel.rangeCount === 0) {
        window.DSAdminUI.toast('Click inside the article body where you want the list.', 'info');
        return;
      }

      var curRange = sel.getRangeAt(0);
      var existingList = getVisualActiveList(ve, curRange);

      if (cmd === 'bullet') {
        if (explicitStyle && existingList && existingList.tagName === 'UL') {
          applyListStyleToElement(existingList, explicitStyle);
        } else {
          document.execCommand('insertUnorderedList', false, null);
          if (sel.rangeCount > 0) {
            var newUl = getVisualActiveList(ve, sel.getRangeAt(0));
            if (newUl && newUl.tagName === 'UL') {
              applyListStyleToElement(newUl, explicitStyle || ulStyle);
            }
          }
        }
      } else if (cmd === 'ordered') {
        if (explicitStyle && existingList && existingList.tagName === 'OL') {
          applyListStyleToElement(existingList, explicitStyle);
        } else {
          document.execCommand('insertOrderedList', false, null);
          if (sel.rangeCount > 0) {
            var newOl = getVisualActiveList(ve, sel.getRangeAt(0));
            if (newOl && newOl.tagName === 'OL') {
              applyListStyleToElement(newOl, explicitStyle || olStyle);
            }
          }
        }
      } else if (cmd === 'indent') {
        document.execCommand('indent', false, null);
      } else if (cmd === 'outdent') {
        document.execCommand('outdent', false, null);
      } else if (cmd === 'none') {
        unwrapVisualListSelection(ve, curRange);
      }

      if (sel.rangeCount > 0) lastVisualRange = sel.getRangeAt(0).cloneRange();
      updateFormatToolbarState();
      return;
    }

    if (editorMode === 'html') {
      var he = document.getElementById('html-code-editor');
      var start = typeof he.selectionStart === 'number' ? he.selectionStart : lastHtmlRange.start;
      var end = typeof he.selectionEnd === 'number' ? he.selectionEnd : lastHtmlRange.end;
      var selected = he.value.slice(start, end);
      var out = selected;

      if (cmd === 'bullet' || cmd === 'ordered') {
        var tag = cmd === 'ordered' ? 'ol' : 'ul';
        var st = explicitStyle || (cmd === 'ordered' ? olStyle : ulStyle);
        var defaultSt = cmd === 'ordered' ? 'decimal' : 'disc';
        var styleAttr = st && st !== defaultSt ? ' style="list-style-type: ' + st + ';"' : '';
        var typeAttr = (cmd === 'ordered' && st && st !== 'decimal') ? ' type="' + olStyleToHtmlType(st) + '"' : '';
        var lines = (selected || 'Item 1\nItem 2\nItem 3')
          .split(/\r?\n/)
          .map(function (l) { return l.replace(/^\s*(?:[-*•◦▪]|\d+[.)])\s+/, '').trim(); })
          .filter(Boolean);
        out = '<' + tag + typeAttr + styleAttr + '>\n' +
          lines.map(function (l) { return '  <li>' + l + '</li>'; }).join('\n') +
          '\n</' + tag + '>';
      } else if (cmd === 'none') {
        out = selected
          .replace(/<\/?(?:ul|ol)[^>]*>/gi, '')
          .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '<p>$1</p>');
      } else if (cmd === 'indent') {
        out = '<ul>\n  ' + (selected || '<li>Sub-item</li>') + '\n</ul>';
      } else if (cmd === 'outdent') {
        out = selected.replace(/^\s*<ul>\s*/i, '').replace(/\s*<\/ul>\s*$/i, '');
      }

      he.value = he.value.slice(0, start) + out + he.value.slice(end);
      he.focus();
      he.setSelectionRange(start, start + out.length);
      lastHtmlRange = { start: start, end: start + out.length };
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
    if (fitMode === 'cover-center') return 'ds-img-fit-cover';
    if (fitMode === 'cover-top') return 'ds-img-fit-cover ds-img-pos-top';
    if (fitMode === 'cover-bottom') return 'ds-img-fit-cover ds-img-pos-bottom';
    return 'ds-img-fit-contain';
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
    updateFormatToolbarState();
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
    updateFormatToolbarState();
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

      // Register inline style attributor for text-align so alignment works uniformly in Quill, Visual, Preview & Live Site
      try {
        var AlignStyle = window.Quill.import('attributors/style/align');
        AlignStyle.whitelist = ['left', 'center', 'right', 'justify'];
        window.Quill.register(AlignStyle, true);
      } catch (e) {}

      // Register inline list-style-type attributor so custom bullet/number styles survive Quill Delta updates
      try {
        var Parchment = window.Quill.import('parchment');
        var ListStyleAttr = new Parchment.Attributor.Style('listStyle', 'list-style-type', {
          scope: Parchment.Scope.BLOCK,
          whitelist: ['disc', 'circle', 'square', 'decimal', 'decimal-leading-zero', 'lower-alpha', 'upper-alpha', 'lower-roman', 'upper-roman']
        });
        window.Quill.register(ListStyleAttr, true);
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
              [{ align: '' }, { align: 'center' }, { align: 'right' }, { align: 'justify' }],
              [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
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
        updateFormatToolbarState();
      });

      // Preserve parent <ol>/<ul> list-style-type and type="a|A|i|I" when loading Word/HTML into Simple (Quill) mode
      try {
        quill.clipboard.addMatcher('LI', function (node, delta) {
          var parent = node.parentElement;
          var styleType = (node.style && node.style.listStyleType) || (parent && parent.style && parent.style.listStyleType) || '';
          if (!styleType && parent && parent.tagName === 'OL') {
            var t = parent.getAttribute('type');
            if (t === 'a') styleType = 'lower-alpha';
            else if (t === 'A') styleType = 'upper-alpha';
            else if (t === 'i') styleType = 'lower-roman';
            else if (t === 'I') styleType = 'upper-roman';
          }
          if (styleType) {
            delta.ops.forEach(function (op) {
              if (op.insert === '\n' || (typeof op.insert === 'string' && op.insert.indexOf('\n') !== -1)) {
                op.attributes = Object.assign({}, op.attributes, { listStyle: styleType });
              }
            });
          }
          return delta;
        });
      } catch (e) {}
    }

    // Track selections in Visual Table & HTML editors so color/alignment/list toolbars never lose selection
    document.addEventListener('selectionchange', function () {
      if (editorMode === 'visual') {
        captureActiveSelection();
        updateFormatToolbarState();
      }
    });
    var htmlEd = document.getElementById('html-code-editor');
    ['mouseup', 'keyup', 'select', 'blur'].forEach(function (ev) {
      htmlEd.addEventListener(ev, captureActiveSelection);
    });

    // Always-Visible Alignment & List Formatting Toolbar (Simple, Table/Visual & HTML modes)
    document.querySelectorAll('#editor-format-bar button[data-align-cmd], #editor-format-bar button[data-list-cmd]').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    });
    document.querySelectorAll('#editor-format-bar button[data-align-cmd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyAlignToEditor(btn.getAttribute('data-align-cmd'));
      });
    });
    document.querySelectorAll('#editor-format-bar button[data-list-cmd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyListToEditor(btn.getAttribute('data-list-cmd'));
      });
    });
    var ulStyleSel = document.getElementById('editor-ul-style');
    if (ulStyleSel) {
      ulStyleSel.addEventListener('change', function () {
        applyListToEditor('bullet', this.value);
      });
    }
    var olStyleSel = document.getElementById('editor-ol-style');
    if (olStyleSel) {
      olStyleSel.addEventListener('change', function () {
        applyListToEditor('ordered', this.value);
      });
    }

    // Microsoft Word-Style Hover Popup Tooltips ("SuperTips") for ALL editor toolbar controls
    var WORD_TIPS = {
      'align-left': {
        icon: 'fa-align-left',
        title: 'Align Left',
        kbd: 'Alt+Shift+L',
        desc: 'Align your text and headings with the left margin.',
        preview: 'align-left',
        foot: 'Works on paragraphs, lists & table cells'
      },
      'align-center': {
        icon: 'fa-align-center',
        title: 'Align Center',
        kbd: 'Alt+Shift+C',
        desc: 'Center your text on the page — ideal for headings and notices.',
        preview: 'align-center',
        foot: 'Works on paragraphs, lists & table cells'
      },
      'align-right': {
        icon: 'fa-align-right',
        title: 'Align Right',
        kbd: 'Alt+Shift+R',
        desc: 'Align your text with the right margin — great for dates and signatures.',
        preview: 'align-right',
        foot: 'Works on paragraphs, lists & table cells'
      },
      'align-justify': {
        icon: 'fa-align-justify',
        title: 'Justify',
        kbd: 'Alt+Shift+J',
        desc: 'Distribute your text evenly between the left and right margins for a clean newspaper look.',
        preview: 'align-justify',
        foot: 'Works on paragraphs, lists & table cells'
      },
      'list-bullet': {
        icon: 'fa-list-ul',
        title: 'Bullet List (Unordered)',
        kbd: 'Ctrl+Shift+8',
        desc: 'Create a bulleted list for key points, eligibility, or required documents.',
        preview: 'list-ul',
        foot: 'Pick Disc, Circle, or Square style next to it'
      },
      'list-ordered': {
        icon: 'fa-list-ol',
        title: 'Numbered List (Ordered)',
        kbd: 'Ctrl+Shift+7',
        desc: 'Create a numbered list for steps, selection process, or instructions.',
        preview: 'list-ol',
        foot: 'Pick 1-2-3, a-b-c, A-B-C, or Roman style'
      },
      'ul-style': {
        icon: 'fa-circle-dot',
        title: 'Bullet Marker Style',
        kbd: '',
        desc: 'Choose between Disc (•), Circle (◦), or Square (▪) bullet markers for your list.',
        foot: 'Updates current list immediately'
      },
      'ol-style': {
        icon: 'fa-arrow-down-1-9',
        title: 'Numbering Format Style',
        kbd: '',
        desc: 'Switch numbering between 1, 2, 3 • a, b, c • A, B, C • i, ii, iii • I, II, III.',
        foot: 'Updates current list immediately'
      },
      'list-indent': {
        icon: 'fa-indent',
        title: 'Increase Indent',
        kbd: 'Tab',
        desc: 'Move the selected line or list item further right to create a nested sub-list.',
        foot: 'Creates clean nested bullets or numbering'
      },
      'list-outdent': {
        icon: 'fa-outdent',
        title: 'Decrease Indent',
        kbd: 'Shift+Tab',
        desc: 'Move the selected line or sub-list item back toward the left margin.',
        foot: 'Un-nests sub-list items one level'
      },
      'list-none': {
        icon: 'fa-text-slash',
        title: 'Clear List',
        kbd: '',
        desc: 'Remove bullet or number formatting and turn the item back into a normal paragraph.',
        foot: 'Keeps your text intact'
      },
      'q-bold': { icon: 'fa-bold', title: 'Bold', kbd: 'Ctrl+B', desc: 'Make your selected text bold to emphasize key details.' },
      'q-italic': { icon: 'fa-italic', title: 'Italic', kbd: 'Ctrl+I', desc: 'Italicize your selected text for notes or emphasis.' },
      'q-underline': { icon: 'fa-underline', title: 'Underline', kbd: 'Ctrl+U', desc: 'Underline your selected text.' },
      'q-strike': { icon: 'fa-strikethrough', title: 'Strikethrough', kbd: '', desc: 'Draw a line through the middle of the selected text.' },
      'q-blockquote': { icon: 'fa-quote-left', title: 'Block Quote', kbd: '', desc: 'Format text as an indented callout quote.' },
      'q-link': { icon: 'fa-link', title: 'Insert / Edit Link', kbd: 'Ctrl+K', desc: 'Turn selected text into a clickable hyperlink.' },
      'q-image': { icon: 'fa-image', title: 'Insert Image', kbd: '', desc: 'Upload to Google Drive or paste an image URL with 16:9 auto-fit.' },
      'q-clean': { icon: 'fa-eraser', title: 'Clear Formatting', kbd: '', desc: 'Remove all styling from the selected text, leaving plain text.' },
      'q-header': { icon: 'fa-heading', title: 'Heading Style', kbd: '', desc: 'Switch between Heading 1, Heading 2, Heading 3, or Normal text.' },
      'q-color': { icon: 'fa-font', title: 'Font Color', kbd: '', desc: 'Change the color of your selected text.' },
      'q-background': { icon: 'fa-highlighter', title: 'Text Highlight Color', kbd: '', desc: 'Highlight selected text with a background color.' },
      'btn-ins-img': { icon: 'fa-image', title: 'Insert Blog Image', kbd: '', desc: 'Upload an image to Drive or paste a URL with responsive 16:9 cover fit.' },
      'btn-ins-yt': { icon: 'fa-video', title: 'Embed YouTube Video', kbd: '', desc: 'Insert a responsive YouTube video player directly inside the article.' },
      'btn-ins-faq': { icon: 'fa-circle-question', title: 'Insert FAQ Item', kbd: '', desc: 'Add an expandable question-and-answer block for readers & SEO.' },
      'btn-ins-table': { icon: 'fa-table', title: 'Insert Data Table', kbd: '', desc: 'Add a structured table (auto-switches to Table / Visual editor).' },
      'btn-ins-info': { icon: 'fa-circle-info', title: 'Insert Info Box', kbd: '', desc: 'Add a highlighted notice box for important instructions.' },
      'btn-ins-hindi': { icon: 'fa-language', title: 'Insert Hindi Summary Box', kbd: '', desc: 'Add a Hindi note box styled with Noto Sans Devanagari.' },
      'btn-ins-btn': { icon: 'fa-download', title: 'Insert Action Button', kbd: '', desc: 'Add a bold call-to-action button for official PDFs or portals.' },
      'mode-quill': { icon: 'fa-pen', title: 'Simple Editor Mode', kbd: '', desc: 'Fast rich-text writing mode for hand-written blog posts.' },
      'mode-visual': { icon: 'fa-table-cells', title: 'Table / Visual Mode', kbd: '', desc: 'Edit imported Word/PDF tables, alignment, and lists directly.' },
      'mode-html': { icon: 'fa-code', title: 'HTML Source Mode', kbd: '', desc: 'View and edit raw article HTML code directly.' }
    };

    function buildTipPreviewHtml(kind) {
      if (kind === 'align-left' || kind === 'align-center' || kind === 'align-right' || kind === 'align-justify') {
        var lastCls = kind === 'align-justify' ? 'w-long' : 'w-short';
        var midCls = kind === 'align-justify' ? 'w-full' : 'w-mid';
        return '<div class="ds-wt-preview ' + kind + '">' +
          '<span class="ds-wt-line w-full"></span>' +
          '<span class="ds-wt-line ' + midCls + '"></span>' +
          '<span class="ds-wt-line ' + (kind === 'align-justify' ? 'w-full' : 'w-long') + '"></span>' +
          '<span class="ds-wt-line ' + lastCls + '"></span>' +
        '</div>';
      }
      if (kind === 'list-ul') {
        return '<div class="ds-wt-preview">' +
          '<div class="ds-wt-list-row"><span>&bull;</span><span class="ds-wt-line w-full"></span></div>' +
          '<div class="ds-wt-list-row"><span>&bull;</span><span class="ds-wt-line w-long"></span></div>' +
          '<div class="ds-wt-list-row"><span>&bull;</span><span class="ds-wt-line w-mid"></span></div>' +
        '</div>';
      }
      if (kind === 'list-ol') {
        return '<div class="ds-wt-preview">' +
          '<div class="ds-wt-list-row"><span>1.</span><span class="ds-wt-line w-full"></span></div>' +
          '<div class="ds-wt-list-row"><span>2.</span><span class="ds-wt-line w-long"></span></div>' +
          '<div class="ds-wt-list-row"><span>3.</span><span class="ds-wt-line w-mid"></span></div>' +
        '</div>';
      }
      return '';
    }

    (function initWordTooltips() {
      var tipEl = document.createElement('div');
      tipEl.className = 'ds-word-tooltip';
      tipEl.setAttribute('role', 'tooltip');
      tipEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tipEl);

      var activeTarget = null;
      var showTimer = null;

      function hideTip() {
        clearTimeout(showTimer);
        activeTarget = null;
        tipEl.classList.remove('is-visible');
        tipEl.setAttribute('aria-hidden', 'true');
      }

      function positionTip(target) {
        var rect = target.getBoundingClientRect();
        var tipRect = tipEl.getBoundingClientRect();
        var pad = 8;
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var pos = 'bottom';
        var top = rect.bottom + 10;
        if (top + tipRect.height > vh - pad && rect.top - tipRect.height - 10 > pad) {
          pos = 'top';
          top = rect.top - tipRect.height - 10;
        }
        var idealLeft = rect.left + (rect.width / 2) - (tipRect.width / 2);
        var left = Math.max(pad, Math.min(vw - tipRect.width - pad, idealLeft));
        var arrowX = Math.max(16, Math.min(tipRect.width - 16, rect.left + rect.width / 2 - left));
        tipEl.setAttribute('data-pos', pos);
        tipEl.style.left = Math.round(left) + 'px';
        tipEl.style.top = Math.round(top) + 'px';
        tipEl.style.setProperty('--tip-arrow-x', Math.round(arrowX) + 'px');
      }

      function renderAndShowTip(target, tip) {
        var esc = window.DSSanitize.escapeHtml;
        tipEl.innerHTML =
          '<div class="ds-wt-head">' +
            '<span class="ds-wt-title"><i class="fa-solid ' + esc(tip.icon || 'fa-circle-info') + '"></i>' + esc(tip.title) + '</span>' +
            (tip.kbd ? '<span class="ds-wt-kbd">' + esc(tip.kbd) + '</span>' : '') +
          '</div>' +
          '<p class="ds-wt-desc">' + esc(tip.desc) + '</p>' +
          (tip.preview ? buildTipPreviewHtml(tip.preview) : '') +
          (tip.foot ? '<div class="ds-wt-foot"><i class="fa-regular fa-lightbulb"></i>' + esc(tip.foot) + '</div>' : '');
        positionTip(target);
        tipEl.classList.add('is-visible');
        tipEl.setAttribute('aria-hidden', 'false');
      }

      function bindTip(el, tipId) {
        var tip = WORD_TIPS[tipId];
        if (!el || !tip || el.dataset.dsTipBound) return;
        el.dataset.dsTipBound = '1';
        el.removeAttribute('title'); // prevent clashing native browser tooltip
        el.addEventListener('mouseenter', function () {
          activeTarget = el;
          clearTimeout(showTimer);
          showTimer = setTimeout(function () {
            if (activeTarget === el) renderAndShowTip(el, tip);
          }, 90);
        });
        el.addEventListener('mouseleave', hideTip);
        el.addEventListener('focus', function () {
          if (el.matches && !el.matches(':focus-visible')) return;
          activeTarget = el;
          renderAndShowTip(el, tip);
        });
        el.addEventListener('blur', hideTip);
        el.addEventListener('mousedown', hideTip);
      }

      document.querySelectorAll('[data-tip-id]').forEach(function (el) {
        bindTip(el, el.getAttribute('data-tip-id'));
      });
      ['btn-ins-img', 'btn-ins-yt', 'btn-ins-faq', 'btn-ins-table', 'btn-ins-info', 'btn-ins-hindi', 'btn-ins-btn'].forEach(function (id) {
        bindTip(document.getElementById(id), id);
      });
      document.querySelectorAll('[data-editor-mode]').forEach(function (el) {
        bindTip(el, 'mode-' + el.getAttribute('data-editor-mode'));
      });

      // Attach Word-style hover popups to Quill's own toolbar buttons too
      var qlToolbar = document.querySelector('#quill-wrap .ql-toolbar');
      if (qlToolbar) {
        qlToolbar.querySelectorAll('button.ql-align').forEach(function (btn) {
          var val = btn.getAttribute('value') || 'left';
          bindTip(btn, 'align-' + val);
        });
        qlToolbar.querySelectorAll('button.ql-list').forEach(function (btn) {
          var val = btn.getAttribute('value');
          if (val === 'bullet' || val === 'ordered') bindTip(btn, 'list-' + val);
        });
        qlToolbar.querySelectorAll('button.ql-indent').forEach(function (btn) {
          bindTip(btn, btn.getAttribute('value') === '-1' ? 'list-outdent' : 'list-indent');
        });
        ['bold', 'italic', 'underline', 'strike', 'blockquote', 'link', 'image', 'clean'].forEach(function (cls) {
          qlToolbar.querySelectorAll('button.ql-' + cls).forEach(function (btn) {
            bindTip(btn, 'q-' + cls);
          });
        });
        qlToolbar.querySelectorAll('.ql-header').forEach(function (el) { bindTip(el, 'q-header'); });
        qlToolbar.querySelectorAll('.ql-color').forEach(function (el) { bindTip(el, 'q-color'); });
        qlToolbar.querySelectorAll('.ql-background').forEach(function (el) { bindTip(el, 'q-background'); });
      }

      window.addEventListener('scroll', hideTip, true);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') hideTip();
      });
    })();

    // Keyboard shortcuts matching the Word-style hover popups (safe, zero browser reload/DevTools conflict)
    function handleEditorShortcut(e) {
      var k = String(e.key || '').toLowerCase();
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (k === 'l') { e.preventDefault(); applyAlignToEditor('left'); }
        else if (k === 'c') { e.preventDefault(); applyAlignToEditor('center'); }
        else if (k === 'r') { e.preventDefault(); applyAlignToEditor('right'); }
        else if (k === 'j') { e.preventDefault(); applyAlignToEditor('justify'); }
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey) {
        if (e.code === 'Digit8' || k === '*') { e.preventDefault(); applyListToEditor('bullet'); }
        else if (e.code === 'Digit7' || k === '&') { e.preventDefault(); applyListToEditor('ordered'); }
      }
    }
    var quillWrapEl = document.getElementById('quill-wrap');
    var visualEdEl = document.getElementById('visual-table-editor');
    if (quillWrapEl) quillWrapEl.addEventListener('keydown', handleEditorShortcut);
    if (visualEdEl) visualEdEl.addEventListener('keydown', handleEditorShortcut);
    htmlEd.addEventListener('keydown', handleEditorShortcut);

    // Sync #editor-format-bar active highlight when user clicks Quill's native align buttons directly
    var nativeQlToolbar = document.querySelector('#quill-wrap .ql-toolbar');
    if (nativeQlToolbar) {
      nativeQlToolbar.addEventListener('click', function () {
        setTimeout(updateFormatToolbarState, 0);
      });
    }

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

    var insImgValidator = null;
    function openInsertImageModal() {
      captureActiveSelection();
      insImgUrl.value = '';
      insImgFile.value = '';
      insImgAlt.value = '';
      insImgFit.value = 'contain';
      syncInsImgFitClass();
      updateCoverPreview('', 'ins-img-preview-box', 'ins-img-preview-el', 'ins-img-placeholder');
      if (insImgValidator) insImgValidator.reset();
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
    if (window.DSImageOptimizer) {
      insImgValidator = window.DSImageOptimizer.attachValidator({
        fileInput: insImgFile,
        urlInput: insImgUrl,
        previewBox: document.getElementById('ins-img-preview-box'),
        previewImg: insImgPreviewEl,
        specEl: document.getElementById('ins-img-spec'),
        statusEl: document.getElementById('ins-img-status'),
        preset: 'blog-body',
        onPreviewReady: function (ok) {
          var ph = document.getElementById('ins-img-placeholder');
          if (ph) ph.hidden = ok;
        }
      });
    }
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
          '<strong>' + (st.listCount || 0) + '</strong> list(s) &bull; ' +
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
    var featuredImgValidator = null;
    if (window.DSImageOptimizer) {
      featuredImgValidator = window.DSImageOptimizer.attachValidator({
        fileInput: artImgFile,
        urlInput: artImgInput,
        previewBox: document.getElementById('featured-img-preview'),
        previewImg: document.getElementById('featured-img-el'),
        specEl: document.getElementById('art-img-spec'),
        statusEl: document.getElementById('art-img-status'),
        preset: 'blog-featured',
        onPreviewReady: function (ok) {
          var ph = document.getElementById('featured-img-placeholder');
          var clr = document.getElementById('btn-clear-featured-img');
          if (ph) ph.hidden = ok;
          if (clr) clr.hidden = !ok;
        }
      });
    }
    document.getElementById('btn-clear-featured-img').addEventListener('click', function () {
      artImgInput.value = '';
      artImgFile.value = '';
      updateCoverPreview('', 'featured-img-preview', 'featured-img-el', 'featured-img-placeholder', 'btn-clear-featured-img');
      if (featuredImgValidator) featuredImgValidator.reset();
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
