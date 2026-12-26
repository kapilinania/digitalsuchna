/**
 * Digital Suchna - Viewport-First Progressive Rendering Helper
 * Renders only what fits on the current screen (mobile / tablet / laptop) first,
 * and defers offscreen items and below-the-fold sections until scroll or idle.
 */
(function (window) {
  'use strict';

  function getScreenProfile() {
    var w = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1280;
    if (w <= 760) return 'mobile';
    if (w <= 1080) return 'tablet';
    return 'laptop';
  }

  function isSaveData() {
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return Boolean(conn && conn.saveData);
  }

  function getViewportBatchSize(kind) {
    var profile = getScreenProfile();
    var save = isSaveData();
    var table = {
      forms:  { mobile: 3, tablet: 4, laptop: 6 },
      jobs:   { mobile: 4, tablet: 6, laptop: 8 },
      cards:  { mobile: 2, tablet: 4, laptop: 6 },
      videos: { mobile: 2, tablet: 4, laptop: 6 },
      rows:   { mobile: 5, tablet: 8, laptop: 10 },
      list:   { mobile: 4, tablet: 6, laptop: 6 }
    };
    var map = table[kind] || table.cards;
    var n = map[profile] || 4;
    if (save && n > 2) n = Math.max(2, n - 1);
    return n;
  }

  function getStepBatchSize(kind) {
    var profile = getScreenProfile();
    var table = {
      forms:  { mobile: 3, tablet: 4, laptop: 6 },
      jobs:   { mobile: 5, tablet: 6, laptop: 8 },
      cards:  { mobile: 4, tablet: 6, laptop: 6 },
      videos: { mobile: 2, tablet: 4, laptop: 6 },
      rows:   { mobile: 8, tablet: 10, laptop: 12 },
      list:   { mobile: 4, tablet: 6, laptop: 6 }
    };
    var map = table[kind] || table.cards;
    return map[profile] || 6;
  }

  function whenIdle(cb, timeoutMs) {
    if (typeof window.requestIdleCallback === 'function') {
      return window.requestIdleCallback(cb, { timeout: timeoutMs || 1500 });
    }
    return window.setTimeout(cb, Math.min(timeoutMs || 220, 250));
  }

  function cancelIdle(id) {
    if (!id) return;
    if (typeof window.cancelIdleCallback === 'function') {
      try { window.cancelIdleCallback(id); } catch (e) {}
    }
    window.clearTimeout(id);
  }

  function getDefaultRootMargin() {
    return getScreenProfile() === 'mobile' ? '260px 0px' : '360px 0px';
  }

  function isNearViewport(el, extraPx) {
    if (!el || !el.getBoundingClientRect) return true;
    var rect = el.getBoundingClientRect();
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 800;
    var margin = typeof extraPx === 'number' ? extraPx : (getScreenProfile() === 'mobile' ? 140 : 220);
    return rect.top <= vh + margin && rect.bottom >= -margin;
  }

  /**
   * Defer rendering of a below-the-fold section until the user approaches it.
   * Renders immediately if already visible on the initial mobile/laptop screen.
   */
  function deferBelowFold(el, renderFn, opts) {
    opts = opts || {};
    var done = false;
    var observer = null;
    var idleTimer = null;

    function destroy() {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (idleTimer) {
        cancelIdle(idleTimer);
        idleTimer = null;
      }
    }

    function run() {
      if (done) return;
      done = true;
      destroy();
      renderFn();
    }

    if (!el || opts.eager || isNearViewport(el, opts.immediateMargin)) {
      run();
      return { triggerNow: run, destroy: destroy, isRendered: function () { return done; } };
    }

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            run();
            break;
          }
        }
      }, { rootMargin: opts.rootMargin || getDefaultRootMargin(), threshold: 0.01 });
      observer.observe(el);
    } else {
      idleTimer = whenIdle(run, opts.idleFallbackMs || 800);
    }

    if (opts.idleFallbackMs && !idleTimer) {
      idleTimer = window.setTimeout(function () {
        if (!done) whenIdle(run, 1000);
      }, opts.idleFallbackMs);
    }

    return { triggerNow: run, destroy: destroy, isRendered: function () { return done; } };
  }

  /**
   * Append rendered HTML string cleanly into a container using a temp element
   * so existing DOM nodes and scroll position are never destroyed.
   */
  function appendHtml(container, html, isTable) {
    if (!html) return;
    if (isTable) {
      var tmpTable = document.createElement('tbody');
      tmpTable.innerHTML = html;
      var fragT = document.createDocumentFragment();
      while (tmpTable.firstChild) fragT.appendChild(tmpTable.firstChild);
      container.appendChild(fragT);
      return;
    }
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var frag = document.createDocumentFragment();
    while (tmp.firstChild) frag.appendChild(tmp.firstChild);
    container.appendChild(frag);
  }

  /**
   * Progressively render a list/grid: first screen batch immediately,
   * remaining batches smoothly on scroll via IntersectionObserver or button click.
   */
  function renderProgressiveList(opts) {
    var container = opts.container;
    var items = Array.isArray(opts.items) ? opts.items : [];
    var renderItem = opts.renderItem;
    var kind = opts.kind || 'cards';
    var initialCount = Math.max(1, opts.initialCount || getViewportBatchSize(kind));
    var batchSize = Math.max(1, opts.batchSize || getStepBatchSize(kind));
    var itemLabel = opts.itemLabel || 'items';
    var isTable = Boolean(opts.isTable);
    var ownSentinel = false;
    var footerEl = opts.loadMoreContainer || null;

    var rendered = 0;
    var observer = null;
    var pendingFrame = null;
    var destroyed = false;

    function clearFooter() {
      if (!footerEl) return;
      if (ownSentinel && footerEl.parentNode) {
        footerEl.parentNode.removeChild(footerEl);
      } else {
        footerEl.innerHTML = '';
        footerEl.hidden = true;
      }
    }

    function destroy() {
      destroyed = true;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (pendingFrame) {
        window.cancelAnimationFrame(pendingFrame);
        pendingFrame = null;
      }
      clearFooter();
    }

    if (!container) {
      return { destroy: destroy, loadNext: function () {}, loadAll: function () {}, getRenderedCount: function () { return 0; } };
    }

    if (!items.length) {
      container.innerHTML = opts.emptyHtml || '';
      clearFooter();
      return { destroy: destroy, loadNext: function () {}, loadAll: function () {}, getRenderedCount: function () { return 0; } };
    }

    if (!footerEl && items.length > initialCount) {
      footerEl = document.createElement('div');
      footerEl.className = 'ds-load-more-wrap';
      ownSentinel = true;
      var anchor = isTable && container.parentNode && container.parentNode.parentNode
        ? container.parentNode.parentNode
        : container;
      if (anchor.parentNode) {
        anchor.parentNode.insertBefore(footerEl, anchor.nextSibling);
      }
    }

    function updateFooter() {
      if (!footerEl) return;
      var remaining = items.length - rendered;
      if (remaining <= 0) {
        if (observer) {
          observer.disconnect();
          observer = null;
        }
        clearFooter();
        return;
      }
      var nextChunk = Math.min(remaining, batchSize);
      footerEl.hidden = false;
      footerEl.innerHTML =
        '<div class="ds-load-more-inner">' +
          '<span class="ds-load-more-meta">Showing ' + rendered + ' of ' + items.length + ' ' + itemLabel + '</span>' +
          '<button type="button" class="btn btn-outline btn-sm ds-load-more-btn">' +
            'Show ' + nextChunk + ' more ' + itemLabel + ' <i class="fa-solid fa-chevron-down"></i>' +
          '</button>' +
        '</div>';
      var btn = footerEl.querySelector('.ds-load-more-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          loadNext();
        });
      }
    }

    function renderSlice(count, isEager) {
      if (destroyed || rendered >= items.length) return;
      var end = Math.min(items.length, rendered + count);
      var html = '';
      for (var i = rendered; i < end; i++) {
        html += renderItem(items[i], i, Boolean(isEager));
      }
      if (rendered === 0) {
        container.innerHTML = html;
      } else {
        appendHtml(container, html, isTable);
      }
      rendered = end;
      updateFooter();
      if (typeof opts.onBatchRendered === 'function') {
        opts.onBatchRendered(rendered, items.length);
      }
    }

    function loadNext() {
      if (destroyed || rendered >= items.length || pendingFrame) return;
      pendingFrame = window.requestAnimationFrame(function () {
        pendingFrame = null;
        renderSlice(batchSize, false);
      });
    }

    function loadAll() {
      if (destroyed || rendered >= items.length) return;
      renderSlice(items.length - rendered, false);
    }

    // Immediate first viewport batch (no frame delay)
    renderSlice(initialCount, true);

    // Observe sentinel to automatically load remaining batches on scroll
    if (footerEl && rendered < items.length && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            loadNext();
            break;
          }
        }
      }, { rootMargin: opts.rootMargin || getDefaultRootMargin(), threshold: 0.01 });
      observer.observe(footerEl);
    }

    return {
      destroy: destroy,
      loadNext: loadNext,
      loadAll: loadAll,
      getRenderedCount: function () { return rendered; }
    };
  }

  function skeletonForms(count) {
    var n = count || getViewportBatchSize('forms');
    var html = '';
    for (var i = 0; i < n; i++) {
      html +=
        '<div class="esf-skel-card" aria-hidden="true">' +
          '<div class="esf-skel-top">' +
            '<span class="esf-skel-box esf-skel-icon"></span>' +
            '<span class="esf-skel-box esf-skel-pill"></span>' +
          '</div>' +
          '<div class="esf-skel-body">' +
            '<span class="esf-skel-box esf-skel-title"></span>' +
            '<span class="esf-skel-box esf-skel-line"></span>' +
            '<span class="esf-skel-box esf-skel-line short"></span>' +
          '</div>' +
          '<div class="esf-skel-actions">' +
            '<span class="esf-skel-box esf-skel-btn"></span>' +
            '<span class="esf-skel-box esf-skel-btn"></span>' +
          '</div>' +
        '</div>';
    }
    return html;
  }

  window.DSPerf = {
    getScreenProfile: getScreenProfile,
    getViewportBatchSize: getViewportBatchSize,
    getStepBatchSize: getStepBatchSize,
    whenIdle: whenIdle,
    cancelIdle: cancelIdle,
    isNearViewport: isNearViewport,
    deferBelowFold: deferBelowFold,
    renderProgressiveList: renderProgressiveList,
    skeletonForms: skeletonForms
  };
})(window);
