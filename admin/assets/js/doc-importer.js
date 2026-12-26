/**
 * Digital Suchna - Smart Client-Side Document Importer for Blog Editor
 * ---------------------------------------------------------------------------
 * Parses Word (.docx), PDF (.pdf), HTML (.html/.htm), Markdown (.md),
 * CSV/TSV (.csv/.tsv), RTF (.rtf), and Text (.txt) 100% IN THE BROWSER.
 *
 * PRIVACY / ZERO STORAGE:
 *   The uploaded file is read only in memory to auto-fill the form fields
 *   (title, slug, summary, full HTML with tables, important links, SEO meta).
 *   It is NEVER uploaded to Google Drive, Apps Script, or saved anywhere.
 */
(function (window) {
  'use strict';

  var esc = function (s) {
    return window.DSSanitize ? window.DSSanitize.escapeHtml(s) : String(s || '');
  };
  var safeUrl = function (u) {
    return window.DSSanitize ? window.DSSanitize.sanitizeUrl(u) : '#';
  };
  var slugify = function (s) {
    return window.DSSanitize ? window.DSSanitize.slugify(s) : String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  };

  /* ---------- Utilities ---------- */
  function clusterValues(vals, tol) {
    if (!vals.length) return [];
    var sorted = vals.slice().sort(function (a, b) { return a - b; });
    var groups = [[sorted[0]]];
    for (var i = 1; i < sorted.length; i++) {
      var g = groups[groups.length - 1];
      if (sorted[i] - g[g.length - 1] <= tol) {
        g.push(sorted[i]);
      } else {
        groups.push([sorted[i]]);
      }
    }
    return groups.map(function (g) {
      return g.reduce(function (sum, v) { return sum + v; }, 0) / g.length;
    });
  }

  function findNearestIdx(coords, val, tol) {
    var bestIdx = -1;
    var bestDist = tol;
    for (var i = 0; i < coords.length; i++) {
      var d = Math.abs(coords[i] - val);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function linkifyPlainText(text) {
    var escaped = esc(text);
    return escaped.replace(/(https?:\/\/[^\s<>"')\]]+)/gi, function (m) {
      var clean = m.replace(/[.,;]+$/, '');
      var trail = m.slice(clean.length);
      return '<a href="' + safeUrl(clean) + '" target="_blank" rel="noopener noreferrer">' + clean + '</a>' + trail;
    });
  }

  /* ---------- 1. Word (.docx) Parser via Mammoth.js + Native XML Alignment/List Reader ---------- */
  function normalizeMatchText(s) {
    return String(s || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function mapWordAlign(val) {
    var v = String(val || '').trim().toLowerCase();
    if (v === 'center') return 'center';
    if (v === 'right' || v === 'end') return 'right';
    if (v === 'both' || v === 'distribute' || v === 'highkashida' || v === 'lowkashida' || v === 'mediumkashida' || v === 'thaiDistribute'.toLowerCase()) return 'justify';
    if (v === 'left' || v === 'start') return 'left';
    return '';
  }

  function mapWordNumFmt(numFmt, lvlText, ilvl) {
    var fmt = String(numFmt || '').trim().toLowerCase();
    if (fmt === 'bullet') {
      var lt = String(lvlText || '');
      if (/[o○◦]/.test(lt)) return { ordered: false, styleType: 'circle', htmlType: '' };
      if (/[§▪■□]/.test(lt)) return { ordered: false, styleType: 'square', htmlType: '' };
      if (ilvl === 1) return { ordered: false, styleType: 'circle', htmlType: '' };
      if (ilvl >= 2) return { ordered: false, styleType: 'square', htmlType: '' };
      return { ordered: false, styleType: 'disc', htmlType: '' };
    }
    if (fmt === 'lowerletter') return { ordered: true, styleType: 'lower-alpha', htmlType: 'a' };
    if (fmt === 'upperletter') return { ordered: true, styleType: 'upper-alpha', htmlType: 'A' };
    if (fmt === 'lowerroman') return { ordered: true, styleType: 'lower-roman', htmlType: 'i' };
    if (fmt === 'upperroman') return { ordered: true, styleType: 'upper-roman', htmlType: 'I' };
    if (fmt === 'decimalzero') return { ordered: true, styleType: 'decimal-leading-zero', htmlType: '1' };
    if (fmt === 'decimal' || fmt) return { ordered: true, styleType: 'decimal', htmlType: '1' };
    return { ordered: false, styleType: 'disc', htmlType: '' };
  }

  function firstChildByLocal(node, localName) {
    if (!node || !node.children) return null;
    for (var i = 0; i < node.children.length; i++) {
      if (node.children[i].localName === localName) return node.children[i];
    }
    return null;
  }

  function getWordValAttr(el) {
    if (!el) return '';
    return el.getAttribute('w:val') || el.getAttribute('val') || '';
  }

  async function readZipXmlEntries(arrayBuffer, wantedPaths) {
    var out = {};
    if (typeof window.DecompressionStream === 'undefined' && typeof DecompressionStream === 'undefined') {
      return out;
    }
    var bytes = new Uint8Array(arrayBuffer);
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Find End of Central Directory record (0x06054b50)
    var eocdOffset = -1;
    var minOff = Math.max(0, bytes.length - 65558);
    for (var i = bytes.length - 22; i >= minOff; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) return out;

    var cdSize = dv.getUint32(eocdOffset + 12, true);
    var cdOffset = dv.getUint32(eocdOffset + 16, true);
    var dec = new TextDecoder('utf-8');
    var wanted = {};
    wantedPaths.forEach(function (p) { wanted[p] = true; });

    var ptr = cdOffset;
    var cdEnd = Math.min(bytes.length, cdOffset + cdSize);
    while (ptr + 46 <= cdEnd && dv.getUint32(ptr, true) === 0x02014b50) {
      var method = dv.getUint16(ptr + 10, true);
      var compSize = dv.getUint32(ptr + 20, true);
      var nameLen = dv.getUint16(ptr + 28, true);
      var extraLen = dv.getUint16(ptr + 30, true);
      var commentLen = dv.getUint16(ptr + 32, true);
      var localOff = dv.getUint32(ptr + 42, true);
      var name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (!wanted[name]) continue;
      if (localOff + 30 > bytes.length || dv.getUint32(localOff, true) !== 0x04034b50) continue;
      var lNameLen = dv.getUint16(localOff + 26, true);
      var lExtraLen = dv.getUint16(localOff + 28, true);
      var dataStart = localOff + 30 + lNameLen + lExtraLen;
      var compData = bytes.subarray(dataStart, dataStart + compSize);

      try {
        if (method === 0) {
          out[name] = dec.decode(compData);
        } else if (method === 8) {
          var ds = new DecompressionStream('deflate-raw');
          var stream = new Blob([compData]).stream().pipeThrough(ds);
          out[name] = await new Response(stream).text();
        }
      } catch (e) {}
    }
    return out;
  }

  function extractDocxFormatMetadata(xmlMap) {
    var stylesAlign = {};
    var stylesBasedOn = {};
    var numToAbstract = {};
    var abstractLevels = {};
    var paragraphs = [];
    var parser = new DOMParser();

    // 1. Styles (for inherited alignment)
    if (xmlMap['word/styles.xml']) {
      var sDoc = parser.parseFromString(xmlMap['word/styles.xml'], 'application/xml');
      var sNodes = sDoc.getElementsByTagName('*');
      for (var si = 0; si < sNodes.length; si++) {
        var st = sNodes[si];
        if (st.localName !== 'style') continue;
        var sid = st.getAttribute('w:styleId') || st.getAttribute('styleId') || '';
        if (!sid) continue;
        var bo = firstChildByLocal(st, 'basedOn');
        if (bo) stylesBasedOn[sid] = getWordValAttr(bo);
        var spPr = firstChildByLocal(st, 'pPr');
        var sjc = firstChildByLocal(spPr, 'jc');
        var sAlign = sjc ? mapWordAlign(getWordValAttr(sjc)) : '';
        if (sAlign) stylesAlign[sid] = sAlign;
      }
    }

    function resolveStyleAlign(styleId) {
      var cur = styleId;
      var guard = 0;
      while (cur && guard++ < 10) {
        if (stylesAlign[cur]) return stylesAlign[cur];
        cur = stylesBasedOn[cur];
      }
      return '';
    }

    // 2. Numbering definitions (ordered vs bullet + exact list-style-type)
    if (xmlMap['word/numbering.xml']) {
      var nDoc = parser.parseFromString(xmlMap['word/numbering.xml'], 'application/xml');
      var nNodes = nDoc.getElementsByTagName('*');
      for (var ni = 0; ni < nNodes.length; ni++) {
        var node = nNodes[ni];
        if (node.localName === 'abstractNum') {
          var absId = node.getAttribute('w:abstractNumId') || node.getAttribute('abstractNumId') || '';
          if (!absId) continue;
          abstractLevels[absId] = {};
          for (var c = 0; c < node.children.length; c++) {
            var ch = node.children[c];
            if (ch.localName !== 'lvl') continue;
            var ilvlStr = ch.getAttribute('w:ilvl') || ch.getAttribute('ilvl') || '0';
            var nfEl = firstChildByLocal(ch, 'numFmt');
            var ltEl = firstChildByLocal(ch, 'lvlText');
            var fmt = getWordValAttr(nfEl);
            var lvlTxt = getWordValAttr(ltEl);
            abstractLevels[absId][ilvlStr] = mapWordNumFmt(fmt, lvlTxt, parseInt(ilvlStr, 10) || 0);
          }
        } else if (node.localName === 'num') {
          var numId = node.getAttribute('w:numId') || node.getAttribute('numId') || '';
          var absRef = firstChildByLocal(node, 'abstractNumId');
          if (numId && absRef) numToAbstract[numId] = getWordValAttr(absRef);
        }
      }
    }

    // 3. Document paragraphs in exact reading order (including table cells)
    if (xmlMap['word/document.xml']) {
      var dDoc = parser.parseFromString(xmlMap['word/document.xml'], 'application/xml');
      var allEls = dDoc.getElementsByTagName('*');
      for (var di = 0; di < allEls.length; di++) {
        var p = allEls[di];
        if (p.localName !== 'p') continue;
        // Gather plain text inside this paragraph (skip nested txbxContent paragraphs? fine to read direct runs)
        var textParts = [];
        var pChildren = p.getElementsByTagName('*');
        for (var ti = 0; ti < pChildren.length; ti++) {
          var tn = pChildren[ti];
          if (tn.localName === 't') textParts.push(tn.textContent || '');
          else if (tn.localName === 'tab') textParts.push(' ');
        }
        var normText = normalizeMatchText(textParts.join(''));
        if (!normText) continue;

        var pPr = firstChildByLocal(p, 'pPr');
        var align = '';
        var listInfo = null;
        if (pPr) {
          var jc = firstChildByLocal(pPr, 'jc');
          if (jc) align = mapWordAlign(getWordValAttr(jc));
          if (!align) {
            var pStyle = firstChildByLocal(pPr, 'pStyle');
            if (pStyle) align = resolveStyleAlign(getWordValAttr(pStyle));
          }
          var numPr = firstChildByLocal(pPr, 'numPr');
          if (numPr) {
            var numIdEl = firstChildByLocal(numPr, 'numId');
            var ilvlEl = firstChildByLocal(numPr, 'ilvl');
            var nId = getWordValAttr(numIdEl);
            var lvl = ilvlEl ? (getWordValAttr(ilvlEl) || '0') : '0';
            if (nId && nId !== '0') {
              var aId = numToAbstract[nId];
              var def = (aId && abstractLevels[aId] && abstractLevels[aId][lvl]) || null;
              if (def) {
                listInfo = { numId: nId, ilvl: parseInt(lvl, 10) || 0, ordered: def.ordered, styleType: def.styleType, htmlType: def.htmlType };
              }
            }
          }
        }
        var inTableCell = false;
        var anc = p.parentNode;
        while (anc) {
          if (anc.localName === 'tc') { inTableCell = true; break; }
          anc = anc.parentNode;
        }
        paragraphs.push({ text: normText, align: align, list: listInfo, inTableCell: inTableCell });
      }
    }

    return paragraphs;
  }

  function convertTypedListParagraphs(doc, parent) {
    // Converts consecutive paragraphs starting with typed bullet/number markers (e.g. "• ", "◦ ", "▪ ") into real <ul>/<ol>
    var children = Array.prototype.slice.call(parent.children || []);
    var bulletRe = /^([•●○◦▪■□►➤])\s+([\s\S]+)$/;
    var i = 0;
    while (i < children.length) {
      var el = children[i];
      if (el.tagName === 'P') {
        var html = el.innerHTML.trim();
        var bm = html.match(bulletRe);
        if (bm && el.textContent.trim().length > 2) {
          var firstMarker = bm[1];
          var styleType = /[○◦o]/.test(firstMarker) ? 'circle' : (/[▪■□]/.test(firstMarker) ? 'square' : 'disc');
          var ul = doc.createElement('ul');
          ul.style.listStyleType = styleType;
          while (i < children.length && children[i].tagName === 'P') {
            var cur = children[i];
            var cm = cur.innerHTML.trim().match(bulletRe);
            if (!cm) break;
            var li = doc.createElement('li');
            li.innerHTML = cm[2].trim();
            if (cur.style && cur.style.textAlign) li.style.textAlign = cur.style.textAlign;
            ul.appendChild(li);
            cur.remove();
            i++;
          }
          if (i < children.length) {
            parent.insertBefore(ul, children[i]);
          } else {
            parent.appendChild(ul);
          }
          continue;
        }
      }
      i++;
    }
  }

  function applyDocxMetaToHtmlDoc(doc, metaList) {
    if (!metaList || !metaList.length) return;
    var blocks = doc.body.querySelectorAll('h1, h2, h3, h4, p, li');
    var mIdx = 0;

    Array.prototype.forEach.call(blocks, function (el) {
      // Skip outer <p> that wraps nested block elements or empty nodes
      var txt = normalizeMatchText(el.textContent);
      if (!txt) return;

      var matched = null;
      var lookLimit = Math.min(metaList.length, mIdx + 12);
      for (var k = mIdx; k < lookLimit; k++) {
        var cand = metaList[k].text;
        if (cand === txt || (cand.length > 6 && txt.length > 6 && (cand.indexOf(txt.slice(0, 24)) === 0 || txt.indexOf(cand.slice(0, 24)) === 0))) {
          matched = metaList[k];
          mIdx = k + 1;
          break;
        }
      }
      if (!matched) return;

      // Apply exact Word alignment (left, center, right, justify)
      if (matched.align) {
        var isDefaultLeft = matched.align === 'left' && !el.closest('td, th');
        if (!isDefaultLeft) {
          el.style.textAlign = matched.align;
        }
      }

      // Apply exact Word list numbering/bullet style onto parent <ol>/<ul>
      if (el.tagName === 'LI' && matched.list && matched.list.styleType) {
        var parentList = el.parentElement;
        if (parentList && (parentList.tagName === 'OL' || parentList.tagName === 'UL')) {
          if (!parentList.style.listStyleType) {
            parentList.style.listStyleType = matched.list.styleType;
            if (parentList.tagName === 'OL' && matched.list.htmlType && matched.list.htmlType !== '1') {
              parentList.setAttribute('type', matched.list.htmlType);
            }
          }
        }
      }
    });

    // Propagate uniform alignment from <p> inside <td>/<th> directly onto the cell for clean table display
    doc.querySelectorAll('td, th').forEach(function (cell) {
      var ps = Array.prototype.slice.call(cell.children).filter(function (ch) { return ch.tagName === 'P'; });
      if (ps.length >= 1) {
        var firstAlign = ps[0].style && ps[0].style.textAlign ? ps[0].style.textAlign : '';
        if (firstAlign && ps.every(function (p) { return (p.style && p.style.textAlign) === firstAlign; })) {
          cell.style.textAlign = firstAlign;
        }
      }
      convertTypedListParagraphs(doc, cell);
    });
    convertTypedListParagraphs(doc, doc.body);
  }

  async function parseDocx(file) {
    if (!window.mammoth) {
      throw new Error('Word parser (mammoth.js) failed to load. Check internet connection and refresh.');
    }
    var buf = await file.arrayBuffer();
    // Parse Word XML alignment & numbering in parallel with Mammoth conversion
    var xmlPromise = readZipXmlEntries(buf, ['word/document.xml', 'word/styles.xml', 'word/numbering.xml'])
      .then(extractDocxFormatMetadata)
      .catch(function () { return []; });
    var result = await window.mammoth.convertToHtml(
      { arrayBuffer: buf },
      {
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Subtitle'] => p.lead:fresh",
          "p[style-name='Heading 1'] => h2:fresh",
          "p[style-name='Heading 2'] => h2:fresh",
          "p[style-name='Heading 3'] => h3:fresh",
          "p[style-name='Heading 4'] => h4:fresh"
        ]
      }
    );
    var metaList = await xmlPromise;
    var html = result.value || '';
    // Normalize mammoth tables & strip empty spacers
    var doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('table').forEach(function (tbl) {
      tbl.className = 'ds-imported-table';
      // Remove empty rows
      tbl.querySelectorAll('tr').forEach(function (tr) {
        if (!tr.textContent.replace(/\s+/g, '')) tr.remove();
      });
      // Promote first row to <thead> if all cells look like header titles and no thead exists
      if (!tbl.querySelector('thead')) {
        var firstRow = tbl.querySelector('tr');
        if (firstRow && firstRow.cells.length > 0) {
          var allShort = Array.prototype.every.call(firstRow.cells, function (c) {
            return c.textContent.trim().length > 0 && c.textContent.trim().length <= 65;
          });
          var hasBold = Boolean(firstRow.querySelector('strong, b, th'));
          if (hasBold && allShort) {
            var thead = doc.createElement('thead');
            Array.prototype.slice.call(firstRow.cells).forEach(function (td) {
              var th = doc.createElement('th');
              th.innerHTML = td.innerHTML;
              if (td.hasAttribute('colspan')) th.setAttribute('colspan', td.getAttribute('colspan'));
              if (td.hasAttribute('rowspan')) th.setAttribute('rowspan', td.getAttribute('rowspan'));
              td.replaceWith(th);
            });
            thead.appendChild(firstRow);
            tbl.insertBefore(thead, tbl.firstChild);
          }
        }
      }
    });
    // Clean empty paragraphs
    doc.querySelectorAll('p').forEach(function (p) {
      if (!p.textContent.trim() && !p.querySelector('img')) p.remove();
    });
    // Re-apply Word alignment & ordered/unordered list styles lost by Mammoth
    applyDocxMetaToHtmlDoc(doc, metaList);
    var cleaned = doc.body.innerHTML;
    var plainText = doc.body.textContent || '';
    return {
      html: cleaned,
      plainText: plainText,
      format: 'DOCX',
      links: extractAnchorsFromDoc(doc),
      warnings: (result.messages || []).length ? [] : []
    };
  }

  function extractAnchorsFromDoc(doc) {
    var out = [];
    doc.querySelectorAll('a[href]').forEach(function (a) {
      var href = (a.getAttribute('href') || '').trim();
      var txt = (a.textContent || '').trim();
      if (/^https?:\/\//i.test(href)) {
        out.push({ label: txt || href, url: href });
      }
    });
    return out;
  }

  /* ---------- 2. PDF (.pdf) Parser with Bordered Table + Link Reconstruction ---------- */
  function multiplyMatrix(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
    ];
  }

  function transformPoint(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  function extractLinesFromOpList(opList, viewport, OPS) {
    var hSegs = []; // { y, x0, x1 }
    var vSegs = []; // { x, y0, y1 }
    var ctm = viewport.transform.slice();
    var stack = [];

    function addSeg(ax, ay, bx, by) {
      var p1 = transformPoint(ctm, ax, ay);
      var p2 = transformPoint(ctm, bx, by);
      var x0 = Math.min(p1[0], p2[0]), x1 = Math.max(p1[0], p2[0]);
      var y0 = Math.min(p1[1], p2[1]), y1 = Math.max(p1[1], p2[1]);
      if (Math.abs(p1[1] - p2[1]) <= 2.2 && (x1 - x0) >= 12) {
        hSegs.push({ y: (p1[1] + p2[1]) / 2, x0: x0, x1: x1 });
      } else if (Math.abs(p1[0] - p2[0]) <= 2.2 && (y1 - y0) >= 10) {
        vSegs.push({ x: (p1[0] + p2[0]) / 2, y0: y0, y1: y1 });
      }
    }

    var fnArr = opList.fnArray;
    var argsArr = opList.argsArray;
    for (var i = 0; i < fnArr.length; i++) {
      var fn = fnArr[i];
      var args = argsArr[i];
      if (fn === OPS.save) {
        stack.push(ctm.slice());
      } else if (fn === OPS.restore) {
        if (stack.length) ctm = stack.pop();
      } else if (fn === OPS.transform) {
        ctm = multiplyMatrix(ctm, args);
      } else if (fn === OPS.constructPath) {
        var ops = args[0] || [];
        var coords = args[1] || [];
        var cIdx = 0;
        var curX = 0, curY = 0, startX = 0, startY = 0;
        for (var j = 0; j < ops.length; j++) {
          var op = ops[j];
          if (op === OPS.moveTo) {
            curX = coords[cIdx++]; curY = coords[cIdx++];
            startX = curX; startY = curY;
          } else if (op === OPS.lineTo) {
            var nx = coords[cIdx++], ny = coords[cIdx++];
            addSeg(curX, curY, nx, ny);
            curX = nx; curY = ny;
          } else if (op === OPS.curveTo) {
            cIdx += 4; curX = coords[cIdx++]; curY = coords[cIdx++];
          } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
            cIdx += 2; curX = coords[cIdx++]; curY = coords[cIdx++];
          } else if (op === OPS.closePath) {
            addSeg(curX, curY, startX, startY);
            curX = startX; curY = startY;
          } else if (op === OPS.rectangle) {
            var rx = coords[cIdx++], ry = coords[cIdx++], rw = coords[cIdx++], rh = coords[cIdx++];
            // Ignore full-page white backgrounds
            var pr1 = transformPoint(ctm, rx, ry);
            var pr2 = transformPoint(ctm, rx + rw, ry + rh);
            var rWidth = Math.abs(pr2[0] - pr1[0]);
            var rHeight = Math.abs(pr2[1] - pr1[1]);
            if (rWidth < viewport.width * 0.98 || rHeight < viewport.height * 0.98) {
              addSeg(rx, ry, rx + rw, ry);
              addSeg(rx, ry + rh, rx + rw, ry + rh);
              addSeg(rx, ry, rx, ry + rh);
              addSeg(rx + rw, ry, rx + rw, ry + rh);
            }
            curX = rx; curY = ry;
          }
        }
      }
    }
    return { hSegs: hSegs, vSegs: vSegs };
  }

  function hasHBorder(hSegs, y, x0, x1, tol) {
    var need = (x1 - x0) * 0.55;
    var covered = 0;
    for (var i = 0; i < hSegs.length; i++) {
      var s = hSegs[i];
      if (Math.abs(s.y - y) <= tol) {
        var ov = Math.min(s.x1, x1) - Math.max(s.x0, x0);
        if (ov > 0) covered += ov;
      }
    }
    return covered >= need;
  }

  function hasVBorder(vSegs, x, y0, y1, tol) {
    var need = (y1 - y0) * 0.55;
    var covered = 0;
    for (var i = 0; i < vSegs.length; i++) {
      var s = vSegs[i];
      if (Math.abs(s.x - x) <= tol) {
        var ov = Math.min(s.y1, y1) - Math.max(s.y0, y0);
        if (ov > 0) covered += ov;
      }
    }
    return covered >= need;
  }

  function renderTextRunsToHtml(items) {
    if (!items.length) return '';
    // Group by visual line (y tolerance)
    items.sort(function (a, b) {
      if (Math.abs(a.y - b.y) > 4.5) return a.y - b.y;
      return a.x - b.x;
    });
    var lines = [];
    items.forEach(function (it) {
      var last = lines[lines.length - 1];
      if (last && Math.abs(last.y - it.y) <= Math.max(4.5, it.h * 0.48)) {
        last.items.push(it);
      } else {
        lines.push({ y: it.y, h: it.h, items: [it] });
      }
    });

    return lines.map(function (ln) {
      ln.items.sort(function (a, b) { return a.x - b.x; });
      var out = '';
      for (var i = 0; i < ln.items.length; i++) {
        var it = ln.items[i];
        var prev = i > 0 ? ln.items[i - 1] : null;
        if (prev) {
          var gap = it.x - (prev.x + prev.w);
          if (gap > 1.2 && !/\s$/.test(out) && !/^\s/.test(it.str)) {
            out += ' ';
          }
        }
        var chunk = esc(it.str);
        if (it.bold && it.str.trim()) chunk = '<strong>' + chunk + '</strong>';
        if (it.url && it.str.trim()) {
          chunk = '<a href="' + safeUrl(it.url) + '" target="_blank" rel="noopener noreferrer">' + chunk + '</a>';
        }
        out += chunk;
      }
      // Collapse adjacent </strong><strong>
      return out.replace(/<\/strong>(\s*)<strong>/g, '$1').trim();
    }).filter(Boolean).join('<br>');
  }

  function renderProseBlock(items) {
    if (!items.length) return '';
    items.sort(function (a, b) {
      if (Math.abs(a.y - b.y) > 4.5) return a.y - b.y;
      return a.x - b.x;
    });
    var lines = [];
    items.forEach(function (it) {
      var last = lines[lines.length - 1];
      if (last && Math.abs(last.y - it.y) <= Math.max(4.5, it.h * 0.48)) {
        last.items.push(it);
      } else {
        lines.push({ y: it.y, h: it.h, items: [it] });
      }
    });

    // Check if lines are actually a borderless multi-column table
    var lineHtmls = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      ln.items.sort(function (a, b) { return a.x - b.x; });
      var text = '';
      var allBold = true;
      var maxH = 0;
      for (var j = 0; j < ln.items.length; j++) {
        var it = ln.items[j];
        if (j > 0) {
          var gap = it.x - (ln.items[j - 1].x + ln.items[j - 1].w);
          if (gap > 1.2 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' ';
        }
        var part = esc(it.str);
        if (it.url && it.str.trim()) {
          part = '<a href="' + safeUrl(it.url) + '" target="_blank" rel="noopener noreferrer">' + part + '</a>';
        }
        if (it.bold && it.str.trim()) {
          part = '<strong>' + part + '</strong>';
        } else if (it.str.trim()) {
          allBold = false;
        }
        if (it.h > maxH) maxH = it.h;
        text += part;
      }
      text = text.replace(/<\/strong>(\s*)<strong>/g, '$1').trim();
      if (!text) continue;
      var plain = text.replace(/<[^>]+>/g, '').trim();
      var pdfBullet = text.match(/^(?:<strong>)?([•◦▪●■\-])(?:<\/strong>)?\s+([\s\S]+)$/);
      var pdfOrdered = text.match(/^(?:<strong>)?(\d+[.)])(?:<\/strong>)?\s+([\s\S]+)$/);
      if (pdfBullet && plain.length > 2) {
        lineHtmls.push({ kind: 'ul', html: pdfBullet[2].trim() });
      } else if (pdfOrdered && plain.length > 3) {
        lineHtmls.push({ kind: 'ol', html: pdfOrdered[2].trim() });
      } else if ((maxH >= 15 || (allBold && plain.length <= 95)) && /^[^:]+$/.test(plain) && i < lines.length - 1) {
        lineHtmls.push({ kind: 'raw', html: '<h3>' + text + '</h3>' });
      } else {
        lineHtmls.push({ kind: 'raw', html: '<p>' + text + '</p>' });
      }
    }
    var grouped = [];
    for (var gi = 0; gi < lineHtmls.length; gi++) {
      var cur = lineHtmls[gi];
      if (cur.kind === 'ul' || cur.kind === 'ol') {
        var tag = cur.kind;
        var itemsHtml = [];
        while (gi < lineHtmls.length && lineHtmls[gi].kind === tag) {
          itemsHtml.push('<li>' + lineHtmls[gi].html + '</li>');
          gi++;
        }
        gi--;
        grouped.push('<' + tag + '>' + itemsHtml.join('') + '</' + tag + '>');
      } else {
        grouped.push(cur.html);
      }
    }
    return grouped.join('\n');
  }

  function buildBorderedTableHtml(items, hSegs, vSegs) {
    // Only keep segments that actually intersect our table region
    var xCoords = clusterValues(vSegs.map(function (s) { return s.x; }), 5);
    var yCoords = clusterValues(hSegs.map(function (s) { return s.y; }), 4);

    if (xCoords.length < 2 || yCoords.length < 2) return null;

    var minX = xCoords[0], maxX = xCoords[xCoords.length - 1];
    var minY = yCoords[0], maxY = yCoords[yCoords.length - 1];

    // Filter out tiny degenerate grids (e.g. a single underline or stray box)
    if (maxX - minX < 120 || maxY - minY < 24) return null;

    // Collect items inside table bounds
    var tableItems = [];
    var outsideBefore = [];
    var outsideAfter = [];
    items.forEach(function (it) {
      var cx = it.x + it.w / 2;
      var cy = it.y;
      if (cy >= minY - 4 && cy <= maxY + 6 && cx >= minX - 4 && cx <= maxX + 6) {
        tableItems.push(it);
      } else if (cy < minY - 4) {
        outsideBefore.push(it);
      } else {
        outsideAfter.push(it);
      }
    });

    if (!tableItems.length) return null;

    var nRows = yCoords.length - 1;
    var nCols = xCoords.length - 1;

    // Filter out ultra-thin phantom rows/cols (borders doubled as thin rectangles)
    var cleanY = [yCoords[0]];
    for (var yi = 1; yi < yCoords.length; yi++) {
      if (yCoords[yi] - cleanY[cleanY.length - 1] >= 7) cleanY.push(yCoords[yi]);
    }
    var cleanX = [xCoords[0]];
    for (var xi = 1; xi < xCoords.length; xi++) {
      if (xCoords[xi] - cleanX[cleanX.length - 1] >= 18) cleanX.push(xCoords[xi]);
    }

    yCoords = cleanY;
    xCoords = cleanX;
    nRows = yCoords.length - 1;
    nCols = xCoords.length - 1;
    if (nRows < 1 || nCols < 1) return null;

    // Build cell coverage matrix using actual line segments
    var used = [];
    for (var r = 0; r < nRows; r++) used.push(new Array(nCols).fill(false));

    var cellsGrid = [];
    for (var r0 = 0; r0 < nRows; r0++) cellsGrid.push([]);

    for (var row = 0; row < nRows; row++) {
      for (var col = 0; col < nCols; col++) {
        if (used[row][col]) continue;
        // Expand colspan while no vertical border divides col & col+1 inside this row
        var colspan = 1;
        while (col + colspan < nCols) {
          var vLineX = xCoords[col + colspan];
          if (hasVBorder(vSegs, vLineX, yCoords[row], yCoords[row + 1], 5.5)) break;
          colspan++;
        }
        // Expand rowspan while no horizontal border divides row & row+1 across colspan
        var rowspan = 1;
        while (row + rowspan < nRows) {
          var hLineY = yCoords[row + rowspan];
          if (hasHBorder(hSegs, hLineY, xCoords[col], xCoords[col + colspan], 4.5)) break;
          // Also ensure no conflicting used cell
          var blocked = false;
          for (var ck = col; ck < col + colspan; ck++) {
            if (used[row + rowspan][ck]) { blocked = true; break; }
          }
          if (blocked) break;
          rowspan++;
        }
        for (var rr = row; rr < row + rowspan; rr++) {
          for (var cc = col; cc < col + colspan; cc++) {
            used[rr][cc] = true;
          }
        }
        var bx0 = xCoords[col], bx1 = xCoords[col + colspan];
        var by0 = yCoords[row], by1 = yCoords[row + rowspan];
        var cellItems = tableItems.filter(function (it) {
          var cx = it.x + it.w / 2;
          return cx >= bx0 - 3 && cx <= bx1 + 3 && it.y >= by0 - 3 && it.y <= by1 + 4;
        });
        cellsGrid[row].push({
          row: row, col: col, colspan: colspan, rowspan: rowspan,
          html: renderTextRunsToHtml(cellItems),
          text: cellItems.map(function (t) { return t.str; }).join(' ').trim()
        });
      }
    }

    // Build HTML rows (skip totally empty rows)
    var rowsHtml = [];
    cellsGrid.forEach(function (rowCells) {
      if (!rowCells.length) return;
      var rowHasText = rowCells.some(function (c) { return c.html.trim().length > 0; });
      if (!rowHasText) return;
      var allBoldSingle = rowCells.length === 1 && rowCells[0].colspan === nCols &&
        rowCells[0].text.length <= 140 && /^<strong>/.test(rowCells[0].html) && !/<br>/.test(rowCells[0].html);
      var rowTag = allBoldSingle ? 'th' : 'td';
      var trInner = rowCells.map(function (c) {
        var attrs = '';
        if (c.colspan > 1) attrs += ' colspan="' + c.colspan + '"';
        if (c.rowspan > 1) attrs += ' rowspan="' + c.rowspan + '"';
        // Check if this cell looks like a column heading (short & bold, single line)
        var isTh = rowTag === 'th' || (c.text.length > 0 && c.text.length <= 42 && /^<strong>[^<]*<\/strong>$/.test(c.html.trim()));
        var tag = isTh ? 'th' : 'td';
        return '<' + tag + attrs + '>' + c.html + '</' + tag + '>';
      }).join('');
      rowsHtml.push('<tr>' + trInner + '</tr>');
    });

    if (!rowsHtml.length) return null;

    // Remove redundant single-column colspan if nCols === 1 and table has only 1 row? Keep it cleanly.
    var tblHtml = '<table class="ds-imported-table"><tbody>' + rowsHtml.join('\n') + '</tbody></table>';
    return {
      beforeHtml: renderProseBlock(outsideBefore),
      tableHtml: tblHtml,
      afterHtml: renderProseBlock(outsideAfter),
      tableRows: rowsHtml.length
    };
  }

  async function parsePdf(file) {
    if (!window.pdfjsLib) {
      throw new Error('PDF parser (pdf.js) failed to load. Check internet connection and refresh.');
    }
    if (window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    var buf = await file.arrayBuffer();
    var pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    var OPS = window.pdfjsLib.OPS;

    var allHtmlParts = [];
    var allPlainParts = [];
    var allLinks = [];

    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var viewport = page.getViewport({ scale: 1.0 });

      // 1. Extract hyperlink annotations
      var pageLinkRects = [];
      try {
        var annots = await page.getAnnotations({ intent: 'display' });
        annots.forEach(function (a) {
          if (a.subtype === 'Link' && a.url && Array.isArray(a.rect) && a.rect.length === 4) {
            var vr = viewport.convertToViewportRectangle(a.rect);
            var rx0 = Math.min(vr[0], vr[2]), rx1 = Math.max(vr[0], vr[2]);
            var ry0 = Math.min(vr[1], vr[3]), ry1 = Math.max(vr[1], vr[3]);
            pageLinkRects.push({ x0: rx0, y0: ry0, x1: rx1, y1: ry1, url: a.url });
          }
        });
      } catch (e) {}

      // 2. Extract text items with top-down viewport coords & font bold detection
      var textContent = await page.getTextContent({ includeMarkedContent: false });
      var styles = textContent.styles || {};
      var items = [];
      textContent.items.forEach(function (it) {
        var str = String(it.str || '');
        if (!str.trim()) return;
        var tx = window.pdfjsLib.Util.transform(viewport.transform, it.transform);
        var fontSize = Math.hypot(tx[0], tx[1]) || it.height || 10;
        var x = tx[4];
        var y = tx[5] - fontSize * 0.35; // approximate baseline-to-middle for cell binning
        var w = Math.max(2, (it.width || 0) * viewport.scale);
        var style = styles[it.fontName] || {};
        var fontStr = (String(it.fontName || '') + ' ' + String(style.fontFamily || '')).toLowerCase();
        var isBold = /bold|black|heavy|medi|semibold|demi|\-b\b|_b\b/.test(fontStr);

        // Attach matching link URL if item falls inside a PDF link annotation rect
        var matchedUrl = '';
        var cx = x + w / 2;
        for (var k = 0; k < pageLinkRects.length; k++) {
          var lr = pageLinkRects[k];
          if (cx >= lr.x0 - 4 && cx <= lr.x1 + 4 && y >= lr.y0 - 4 && y <= lr.y1 + 6) {
            matchedUrl = lr.url;
            break;
          }
        }
        if (matchedUrl && str.trim()) {
          allLinks.push({ label: str.trim(), url: matchedUrl });
        }

        items.push({ x: x, y: y, w: w, h: fontSize, str: str, bold: isBold, url: matchedUrl });
        allPlainParts.push(str);
      });

      if (!items.length) continue;

      // 3. Extract drawn borders to reconstruct real PDF tables!
      var opList = await page.getOperatorList();
      var lines = extractLinesFromOpList(opList, viewport, OPS);
      var tableResult = null;
      if (lines.hSegs.length >= 2 && lines.vSegs.length >= 2) {
        tableResult = buildBorderedTableHtml(items, lines.hSegs, lines.vSegs);
      }

      if (tableResult) {
        if (tableResult.beforeHtml) allHtmlParts.push(tableResult.beforeHtml);
        allHtmlParts.push(tableResult.tableHtml);
        if (tableResult.afterHtml) allHtmlParts.push(tableResult.afterHtml);
      } else {
        allHtmlParts.push(renderProseBlock(items));
      }
      allPlainParts.push('\n');
    }

    var combinedPlain = allPlainParts.join(' ').replace(/\s+\n/g, '\n').trim();
    if (!combinedPlain) {
      throw new Error('This PDF appears to be scanned/image-only with no selectable text. Please upload a text-based PDF or Word (.docx) file.');
    }

    return {
      html: allHtmlParts.join('\n'),
      plainText: combinedPlain,
      format: 'PDF',
      pageCount: pdf.numPages,
      links: allLinks
    };
  }

  /* ---------- 3. HTML Parser ---------- */
  async function parseHtmlFile(file) {
    var text = await file.text();
    var doc = new DOMParser().parseFromString(text, 'text/html');
    doc.querySelectorAll('script, style, meta, link, title, noscript').forEach(function (el) { el.remove(); });
    doc.querySelectorAll('table').forEach(function (t) { t.className = 'ds-imported-table'; });
    var raw = doc.body ? doc.body.innerHTML : text;
    var clean = window.DSSanitize ? window.DSSanitize.sanitizeHtml(raw) : raw;
    return {
      html: clean,
      plainText: doc.body ? doc.body.textContent || '' : text,
      format: 'HTML',
      links: extractAnchorsFromDoc(doc)
    };
  }

  /* ---------- 4. Markdown Parser (with GFM Tables) ---------- */
  function parseMarkdownToHtml(md) {
    var lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    var out = [];
    var i = 0;

    function inlineMd(s) {
      return esc(s)
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, lbl, u) {
          return '<a href="' + safeUrl(u) + '" target="_blank" rel="noopener noreferrer">' + lbl + '</a>';
        })
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
    }

    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }

      // GFM Table
      if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
        var headers = line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); });
        i += 2;
        var rows = [];
        while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()) {
          rows.push(lines[i].replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); }));
          i++;
        }
        var ths = headers.map(function (h) { return '<th>' + inlineMd(h) + '</th>'; }).join('');
        var trs = rows.map(function (r) {
          return '<tr>' + r.map(function (c) { return '<td>' + inlineMd(c) + '</td>'; }).join('') + '</tr>';
        }).join('');
        out.push('<table class="ds-imported-table"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table>');
        continue;
      }

      // Headings
      var hMatch = line.match(/^(#{1,4})\s+(.*)$/);
      if (hMatch) {
        var lvl = Math.min(4, Math.max(2, hMatch[1].length));
        out.push('<h' + lvl + '>' + inlineMd(hMatch[2]) + '</h' + lvl + '>');
        i++; continue;
      }

      // Bullet list
      if (/^\s*[-*•]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push('<li>' + inlineMd(lines[i].replace(/^\s*[-*•]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        var oItems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          oItems.push('<li>' + inlineMd(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol>' + oItems.join('') + '</ol>');
        continue;
      }

      out.push('<p>' + inlineMd(line) + '</p>');
      i++;
    }
    return out.join('\n');
  }

  /* ---------- 5. CSV / TSV Parser ---------- */
  function parseDelimitedToTable(text, delimiter) {
    var rows = [];
    var row = [], field = '', inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '"') {
        if (inQuotes && text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        row.push(field.trim()); field = '';
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field.trim()); field = '';
        if (row.some(Boolean)) rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
    if (field || row.length) {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
    }
    if (!rows.length) return '';
    var head = rows[0].map(function (c) { return '<th>' + linkifyPlainText(c) + '</th>'; }).join('');
    var body = rows.slice(1).map(function (r) {
      return '<tr>' + r.map(function (c) { return '<td>' + linkifyPlainText(c) + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<table class="ds-imported-table"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table>';
  }

  /* ---------- 6. Plain Text & Basic RTF Parser ---------- */
  function stripRtf(rtf) {
    return String(rtf || '')
      .replace(/\\par[d]?\b/g, '\n')
      .replace(/\\tab\b/g, '\t')
      .replace(/\\u(-?\d+)\??/g, function (_, code) {
        var c = parseInt(code, 10);
        if (c < 0) c += 65536;
        return String.fromCharCode(c);
      })
      .replace(/\\'([0-9a-fA-F]{2})/g, function (_, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      })
      .replace(/\{\\[^{}]*\}/g, '')
      .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
      .replace(/[{}]/g, '')
      .trim();
  }

  function parsePlainTextToHtml(text) {
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var out = [];
    var i = 0;
    while (i < lines.length) {
      var ln = lines[i].trim();
      if (!ln) { i++; continue; }

      // Tab- or pipe-delimited table block
      if ((ln.indexOf('\t') !== -1 || ln.indexOf('|') !== -1) && i + 1 < lines.length) {
        var delim = ln.indexOf('\t') !== -1 ? '\t' : '|';
        var block = [];
        while (i < lines.length && lines[i].indexOf(delim) !== -1 && lines[i].trim()) {
          block.push(lines[i].split(delim).map(function (c) { return c.trim(); }));
          i++;
        }
        if (block.length >= 2) {
          var th = block[0].map(function (c) { return '<th>' + linkifyPlainText(c) + '</th>'; }).join('');
          var tb = block.slice(1).map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + linkifyPlainText(c) + '</td>'; }).join('') + '</tr>';
          }).join('');
          out.push('<table class="ds-imported-table"><thead><tr>' + th + '</tr></thead><tbody>' + tb + '</tbody></table>');
          continue;
        } else {
          out.push('<p>' + linkifyPlainText(block[0].join(' — ')) + '</p>');
          continue;
        }
      }

      if (/^[-*•◦▪●■]\s+/.test(ln)) {
        var ul = [];
        while (i < lines.length && /^[-*•◦▪●■]\s+/.test(lines[i].trim())) {
          ul.push('<li>' + linkifyPlainText(lines[i].trim().replace(/^[-*•◦▪●■]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul>' + ul.join('') + '</ul>');
        continue;
      }

      if (/^\d+[.)]\s+/.test(ln)) {
        var ol = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          ol.push('<li>' + linkifyPlainText(lines[i].trim().replace(/^\d+[.)]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol>' + ol.join('') + '</ol>');
        continue;
      }

      if (ln.length <= 72 && /^[A-Z0-9][^\.!?]*:?$/.test(ln) && ln.split(' ').length <= 10) {
        out.push('<h3>' + esc(ln.replace(/:$/, '')) + '</h3>');
      } else {
        out.push('<p>' + linkifyPlainText(ln) + '</p>');
      }
      i++;
    }
    return out.join('\n');
  }

  /* ---------- Smart Field Extractor (Title, Summary, Important Links, SEO, Category) ---------- */
  function extractFields(parsed, fileName) {
    var doc = new DOMParser().parseFromString(parsed.html || '', 'text/html');
    var plain = String(parsed.plainText || doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    var lines = Array.prototype.map.call(
      doc.body.querySelectorAll('h1, h2, h3, h4, p, li'),
      function (el) { return el.textContent.replace(/\s+/g, ' ').trim(); }
    ).filter(Boolean);

    // 1. Title Detection (handles "Name of Post: - ...", "Post Name: ...", "Title: ...", first heading)
    var title = '';
    var titlePatterns = [
      /^(?:name of (?:the )?post|post name|recruitment name|title|subject|notification title)\s*[:\-–]+\s*(.+)$/i
    ];
    for (var i = 0; i < Math.min(lines.length, 10); i++) {
      var l = lines[i];
      for (var p = 0; p < titlePatterns.length; p++) {
        var m = l.match(titlePatterns[p]);
        if (m && m[1].trim().length >= 5) {
          title = m[1].replace(/^[\s:\-–]+/, '').trim();
          break;
        }
      }
      if (title) break;
    }
    if (!title) {
      var h = doc.body.querySelector('h1, h2, h3');
      if (h && h.textContent.trim().length >= 5) {
        title = h.textContent.replace(/\s+/g, ' ').trim();
      }
    }
    if (!title && lines.length) {
      title = lines[0].slice(0, 140);
    }
    if (!title) {
      title = String(fileName || 'imported-article').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    }

    // 2. Short Description / Brief Information
    var summary = '';
    var sumPatterns = [
      /^(?:brief information|short information|short details?|summary|overview|about)\s*[:\-–]+\s*(.+)$/i
    ];
    for (var s = 0; s < Math.min(lines.length, 15); s++) {
      for (var sp = 0; sp < sumPatterns.length; sp++) {
        var sm = lines[s].match(sumPatterns[sp]);
        if (sm && sm[1].trim().length >= 20) {
          summary = sm[1].replace(/^[\s:\-–]+/, '').trim();
          break;
        }
      }
      if (summary) break;
    }
    if (!summary) {
      for (var q = 0; q < lines.length; q++) {
        var cand = lines[q];
        if (cand.length >= 55 && cand !== title && !/^(post date|latest update)/i.test(cand)) {
          summary = cand;
          break;
        }
      }
    }
    if (summary.length > 260) {
      summary = summary.slice(0, 257).replace(/\s+\S*$/, '') + '...';
    }

    // 3. Important Links Extraction (from "Important Link" table rows + inline anchors + URLs)
    var links = [];
    var seenKeys = {};
    function pushLink(label, url) {
      var lbl = String(label || '').replace(/\s+/g, ' ').replace(/[:\-–|]+$/, '').trim();
      var u = String(url || '').trim();
      if (!lbl && !u) return;
      if (lbl.length > 75) lbl = lbl.slice(0, 75).trim();
      var key = (lbl.toLowerCase() + '|' + u.toLowerCase());
      if (seenKeys[key]) return;
      // Avoid generic "Click Here" duplicate if same URL already added with better label
      if (/^click\s*here$/i.test(lbl) && links.some(function (x) { return x.url === u; })) return;
      seenKeys[key] = true;
      links.push({ label: lbl || 'Official Link', url: u });
    }

    // Scan tables for Important Link sections (just like Sarkari Job docs!)
    doc.querySelectorAll('table').forEach(function (tbl) {
      var inLinkSection = false;
      tbl.querySelectorAll('tr').forEach(function (tr) {
        var cells = tr.cells;
        var rowText = tr.textContent.replace(/\s+/g, ' ').trim();
        if (/^(important|useful|direct|quick)\s+links?$/i.test(rowText)) {
          inLinkSection = true;
          return;
        }
        if (inLinkSection && cells.length >= 2) {
          var lbl = cells[0].textContent.replace(/\s+/g, ' ').trim();
          var a = cells[1].querySelector('a[href]');
          var url = a ? a.getAttribute('href').trim() : '';
          if (!url) {
            var urlMatch = cells[1].textContent.match(/https?:\/\/[^\s<>"']+/i);
            if (urlMatch) url = urlMatch[0];
          }
          if (lbl && !/^best of luck/i.test(lbl)) {
            // Even if URL is missing ("Click Here" in flat PDF), include label so admin can paste URL
            pushLink(lbl, url);
          }
        }
      });
    });

    // Add real hyperlinks discovered in document/PDF annotations
    (parsed.links || []).forEach(function (l) {
      if (!/^https?:\/\//i.test(l.url)) return;
      if (/^click\s*here$/i.test(l.label)) return;
      pushLink(l.label, l.url);
    });

    // Scan plain text for URLs if very few links found
    var textUrls = plain.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
    textUrls.slice(0, 8).forEach(function (u) {
      var clean = u.replace(/[.,;]+$/, '');
      if (!links.some(function (x) { return x.url === clean; })) {
        pushLink(clean.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], clean);
      }
    });

    // 4. Category Auto-Detection
    var lower = (title + ' ' + plain.slice(0, 1000)).toLowerCase();
    var categorySlug = 'education-news';
    if (/(yojana|scheme|scholarship|pension|subsidy|kisan|pm\-)/i.test(lower)) {
      categorySlug = 'government-schemes';
    } else if (/(syllabus|exam pattern|marking scheme)/i.test(lower)) {
      categorySlug = 'syllabus';
    } else if (/(recruitment|vacancy|apprentice|bharti|online form|advt\.?\s*no|post name|name of post)/i.test(lower)) {
      categorySlug = 'latest-jobs';
    } else if (/(admit card|result|answer key|merit list|notification|notice|corrigendum)/i.test(lower)) {
      categorySlug = 'important-notifications';
    }

    // 5. Keywords & Tags Extraction
    var domainTags = [
      'Rajasthan', 'Central Govt', 'Railway', 'RRC', 'RRB', 'SSC', 'UPSC', 'RPSC', 'RSMSSB', 'RSSB',
      'IBPS', 'SBI', 'Police', 'Army', 'Apprentice', 'Recruitment', 'Online Form', 'Vacancy',
      'Admit Card', 'Result', 'Answer Key', 'Syllabus', 'Yojana', 'Scholarship', 'Admission'
    ];
    var foundTags = [];
    domainTags.forEach(function (t) {
      if (lower.indexOf(t.toLowerCase()) !== -1 && foundTags.length < 7) foundTags.push(t);
    });
    var yearMatch = (title + ' ' + plain.slice(0, 300)).match(/\b(20\d{2})\b/);
    if (yearMatch && foundTags.indexOf(yearMatch[1]) === -1) foundTags.push(yearMatch[1]);

    var seoTitle = title.length <= 54 ? title + ' | Digital Suchna' : title.slice(0, 68);
    var metaDesc = (summary || title).slice(0, 158);
    var tableCount = doc.body.querySelectorAll('table').length;
    var listCount = doc.body.querySelectorAll('ul, ol').length;
    var wordCount = plain ? plain.split(/\s+/).filter(Boolean).length : 0;

    return {
      title: title,
      slug: slugify(title).slice(0, 80),
      shortDescription: summary,
      contentHtml: window.DSSanitize ? window.DSSanitize.sanitizeHtml(parsed.html) : parsed.html,
      importantLinks: links.slice(0, 15),
      categorySlug: categorySlug,
      seoTitle: seoTitle,
      metaDescription: metaDesc,
      keywords: foundTags.join(', '),
      tags: foundTags.slice(0, 6).join(', '),
      stats: {
        format: parsed.format || 'FILE',
        pageCount: parsed.pageCount || 0,
        tableCount: tableCount,
        listCount: listCount,
        linkCount: links.length,
        wordCount: wordCount
      }
    };
  }

  /* ---------- Public Entry Point ---------- */
  async function parseFile(file) {
    if (!file) throw new Error('No file selected.');
    var name = String(file.name || '').toLowerCase();
    var type = String(file.type || '').toLowerCase();
    var parsed;

    if (/\.docx$/.test(name) || type.indexOf('wordprocessingml') !== -1) {
      parsed = await parseDocx(file);
    } else if (/\.pdf$/.test(name) || type === 'application/pdf') {
      parsed = await parsePdf(file);
    } else if (/\.html?$/.test(name) || type === 'text/html') {
      parsed = await parseHtmlFile(file);
    } else if (/\.(md|markdown)$/.test(name)) {
      var md = await file.text();
      parsed = { html: parseMarkdownToHtml(md), plainText: md, format: 'MD', links: [] };
    } else if (/\.csv$/.test(name) || type === 'text/csv') {
      var csv = await file.text();
      parsed = { html: parseDelimitedToTable(csv, ','), plainText: csv, format: 'CSV', links: [] };
    } else if (/\.tsv$/.test(name)) {
      var tsv = await file.text();
      parsed = { html: parseDelimitedToTable(tsv, '\t'), plainText: tsv, format: 'TSV', links: [] };
    } else if (/\.rtf$/.test(name)) {
      var rtfRaw = await file.text();
      var rtfTxt = stripRtf(rtfRaw);
      parsed = { html: parsePlainTextToHtml(rtfTxt), plainText: rtfTxt, format: 'RTF', links: [] };
    } else if (/\.doc$/.test(name) || type === 'application/msword') {
      throw new Error('Legacy binary .doc files cannot be parsed directly in the browser. Please re-save as .docx or .pdf and upload again.');
    } else {
      var txt = await file.text();
      parsed = { html: parsePlainTextToHtml(txt), plainText: txt, format: 'TXT', links: [] };
    }

    return extractFields(parsed, file.name);
  }

  window.DSDocImporter = {
    parseFile: parseFile
  };
})(window);
