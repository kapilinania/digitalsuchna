/**
 * Digital Suchna - Output Escaping & Rich HTML Sanitization Utilities
 * Protects the public portal and admin preview against XSS from sheet data.
 */
(function (window) {
  'use strict';

  var HTML_ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, function (ch) {
      return HTML_ESCAPES[ch];
    });
  }

  function sanitizeUrl(url) {
    if (!url) return '#';
    var trimmed = String(url).trim();
    if (/^(https?:\/\/|mailto:|tel:|\/|\.\/|\.\.\/|#)/i.test(trimmed)) {
      return trimmed;
    }
    return '#';
  }

  // Allowlist-based sanitizer for rich article HTML created via Quill / Visual editor
  var ALLOWED_TAGS = {
    P: true, BR: true, STRONG: true, B: true, EM: true, I: true, U: true, S: true,
    H1: true, H2: true, H3: true, H4: true,
    UL: true, OL: true, LI: true, BLOCKQUOTE: true, PRE: true, CODE: true,
    A: true, IMG: true, HR: true, SPAN: true, DIV: true,
    FIGURE: true, FIGCAPTION: true,
    DETAILS: true, SUMMARY: true, IFRAME: true,
    TABLE: true, THEAD: true, TBODY: true, TFOOT: true, TR: true, TH: true, TD: true
  };

  var ALLOWED_ATTRS = {
    A: { href: true, target: true, rel: true, class: true, title: true, style: true },
    IMG: { src: true, alt: true, title: true, loading: true, class: true, width: true, height: true },
    FIGURE: { class: true },
    FIGCAPTION: { class: true, style: true },
    DIV: { class: true, lang: true, style: true },
    SPAN: { class: true, style: true },
    P: { class: true, style: true },
    STRONG: { style: true },
    B: { style: true },
    EM: { style: true },
    I: { style: true },
    U: { style: true },
    S: { style: true },
    H1: { class: true, style: true },
    H2: { class: true, style: true },
    H3: { class: true, style: true },
    H4: { class: true, style: true },
    UL: { class: true, style: true, type: true },
    OL: { class: true, style: true, start: true, type: true, reversed: true },
    LI: { class: true, style: true, value: true, 'data-list': true },
    BLOCKQUOTE: { class: true, style: true },
    PRE: { class: true, style: true },
    CODE: { class: true, style: true },
    DETAILS: { class: true, open: true },
    SUMMARY: { class: true, style: true },
    IFRAME: { src: true, width: true, height: true, frameborder: true, allow: true, allowfullscreen: true, loading: true, title: true },
    TABLE: { class: true, style: true },
    TH: { class: true, colspan: true, rowspan: true, scope: true, style: true },
    TD: { class: true, colspan: true, rowspan: true, style: true }
  };

  function isSafeCssColor(val) {
    var v = String(val || '').trim();
    if (!v || v.length > 40) return false;
    if (/^#[0-9a-f]{3,8}$/i.test(v)) return true;
    if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(v)) return true;
    if (/^hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(v)) return true;
    if (/^(transparent|inherit|currentcolor|[a-z]{3,20})$/i.test(v)) return true;
    return false;
  }

  function isSafeListStyleType(val) {
    return /^(disc|circle|square|decimal|decimal-leading-zero|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-roman|upper-roman|none)$/i.test(String(val || '').trim());
  }

  function isSafeIndentLength(val) {
    var v = String(val || '').trim();
    return /^(?:0|\d{1,3}(?:\.\d{1,2})?(?:px|rem|em|pt|%))$/i.test(v);
  }

  function sanitizeStyle(styleStr) {
    if (!styleStr) return '';
    var safeParts = [];
    String(styleStr).split(';').forEach(function (decl) {
      var idx = decl.indexOf(':');
      if (idx === -1) return;
      var prop = decl.slice(0, idx).trim().toLowerCase();
      var val = decl.slice(idx + 1).trim();
      if (!val) return;
      if ((prop === 'color' || prop === 'background-color') && isSafeCssColor(val)) {
        safeParts.push(prop + ': ' + val);
      } else if (prop === 'text-align' && /^(left|center|right|justify)$/i.test(val)) {
        safeParts.push('text-align: ' + val.toLowerCase());
      } else if (prop === 'list-style-type' && isSafeListStyleType(val)) {
        safeParts.push('list-style-type: ' + val.toLowerCase());
      } else if (prop === 'list-style-position' && /^(inside|outside)$/i.test(val)) {
        safeParts.push('list-style-position: ' + val.toLowerCase());
      } else if ((prop === 'padding-left' || prop === 'margin-left') && isSafeIndentLength(val)) {
        safeParts.push(prop + ': ' + val.toLowerCase());
      }
    });
    return safeParts.join('; ');
  }

  function sanitizeHtml(dirtyHtml) {
    if (!dirtyHtml) return '';
    var parser = new DOMParser();
    var doc = parser.parseFromString(String(dirtyHtml), 'text/html');

    function cleanNode(node) {
      if (node.nodeType === 3) {
        return node.cloneNode(false);
      }
      if (node.nodeType !== 1) {
        return document.createDocumentFragment();
      }
      var tag = node.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'OBJECT' || tag === 'EMBED') {
        return document.createDocumentFragment();
      }
      if (tag === 'IFRAME') {
        var iSrc = String(node.getAttribute('src') || '');
        if (!/^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\/[A-Za-z0-9_-]{11}/i.test(iSrc)) {
          return document.createDocumentFragment();
        }
      }
      if (!ALLOWED_TAGS[tag]) {
        var frag = document.createDocumentFragment();
        for (var i = 0; i < node.childNodes.length; i++) {
          frag.appendChild(cleanNode(node.childNodes[i]));
        }
        return frag;
      }
      var el = document.createElement(tag.toLowerCase());
      var allowed = ALLOWED_ATTRS[tag] || {};
      var legacyAlign = '';
      for (var a = 0; a < node.attributes.length; a++) {
        var attr = node.attributes[a];
        var name = attr.name.toLowerCase();
        if (name.indexOf('on') === 0) continue;
        // Convert legacy HTML align="center|right|justify|left" into safe inline text-align
        if (name === 'align' && /^(left|center|right|justify)$/i.test(String(attr.value || '').trim()) && allowed.style) {
          legacyAlign = String(attr.value).trim().toLowerCase();
          continue;
        }
        if (!allowed[name]) continue;
        var val = attr.value;
        if (name === 'href' || name === 'src') {
          val = sanitizeUrl(val);
        } else if (name === 'style') {
          val = sanitizeStyle(val);
          if (!val) continue;
        } else if (name === 'type' && tag === 'OL' && !/^(1|a|A|i|I)$/.test(val)) {
          continue;
        } else if (name === 'type' && tag === 'UL' && !/^(disc|circle|square)$/i.test(val)) {
          continue;
        } else if ((name === 'start' || name === 'value') && !/^-?\d+$/.test(String(val).trim())) {
          continue;
        }
        el.setAttribute(name, val);
      }
      if (legacyAlign && allowed.style) {
        var curStyle = el.getAttribute('style') || '';
        if (!/text-align\s*:/i.test(curStyle)) {
          el.setAttribute('style', (curStyle ? curStyle + '; ' : '') + 'text-align: ' + legacyAlign);
        }
      }
      if (tag === 'A' && el.getAttribute('target') === '_blank') {
        el.setAttribute('rel', 'noopener noreferrer');
      }
      if (tag === 'IMG' && !el.getAttribute('loading')) {
        el.setAttribute('loading', 'lazy');
      }
      for (var c = 0; c < node.childNodes.length; c++) {
        el.appendChild(cleanNode(node.childNodes[c]));
      }
      return el;
    }

    var out = document.createElement('div');
    for (var i = 0; i < doc.body.childNodes.length; i++) {
      out.appendChild(cleanNode(doc.body.childNodes[i]));
    }
    return out.innerHTML;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return escapeHtml(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  window.DSSanitize = {
    escapeHtml: escapeHtml,
    sanitizeUrl: sanitizeUrl,
    sanitizeHtml: sanitizeHtml,
    formatDate: formatDate,
    slugify: slugify
  };
})(window);
