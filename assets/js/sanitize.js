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

  // Allowlist-based sanitizer for rich article HTML created via Quill.js
  var ALLOWED_TAGS = {
    P: true, BR: true, STRONG: true, B: true, EM: true, I: true, U: true, S: true,
    H1: true, H2: true, H3: true, H4: true,
    UL: true, OL: true, LI: true, BLOCKQUOTE: true, PRE: true, CODE: true,
    A: true, IMG: true, HR: true, SPAN: true, DIV: true,
    DETAILS: true, SUMMARY: true, IFRAME: true,
    TABLE: true, THEAD: true, TBODY: true, TFOOT: true, TR: true, TH: true, TD: true
  };

  var ALLOWED_ATTRS = {
    A: { href: true, target: true, rel: true, class: true, title: true },
    IMG: { src: true, alt: true, title: true, loading: true, class: true },
    DIV: { class: true, lang: true },
    SPAN: { class: true },
    P: { class: true },
    DETAILS: { class: true, open: true },
    SUMMARY: { class: true },
    IFRAME: { src: true, width: true, height: true, frameborder: true, allow: true, allowfullscreen: true, loading: true, title: true },
    TABLE: { class: true },
    TH: { colspan: true, rowspan: true, scope: true },
    TD: { colspan: true, rowspan: true }
  };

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
      for (var a = 0; a < node.attributes.length; a++) {
        var attr = node.attributes[a];
        var name = attr.name.toLowerCase();
        if (name.indexOf('on') === 0) continue;
        if (!allowed[name]) continue;
        var val = attr.value;
        if (name === 'href' || name === 'src') {
          val = sanitizeUrl(val);
        }
        el.setAttribute(name, val);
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
