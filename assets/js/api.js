/**
 * Digital Suchna - Public Frontend API Client
 * Communicates with the deployed Google Apps Script Web App connected to
 * Google Sheets. Falls back to clearly labeled demo preview data ONLY when
 * DS_CONFIG.API_URL is empty.
 */
(function (window) {
  'use strict';

  var CACHE_PREFIX = 'ds_cache_v1_';

  function isConfigured() {
    return Boolean(window.DS_CONFIG && String(window.DS_CONFIG.API_URL || '').trim());
  }

  function readCache(key) {
    try {
      var raw = sessionStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var ttl = (window.DS_CONFIG && window.DS_CONFIG.CACHE_TTL_MS) || 120000;
      if (Date.now() - parsed.ts > ttl) {
        sessionStorage.removeItem(CACHE_PREFIX + key);
        return null;
      }
      return parsed.data;
    } catch (e) {
      return null;
    }
  }

  function writeCache(key, data) {
    try {
      sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function clearCache() {
    try {
      var keys = [];
      for (var i = 0; i < sessionStorage.length; i++) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf(CACHE_PREFIX) === 0) keys.push(k);
      }
      keys.forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) {}
  }

  function getJson(action, params, skipCache) {
    params = params || {};
    var qsParts = ['action=' + encodeURIComponent(action)];
    Object.keys(params).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        qsParts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k])));
      }
    });
    var cacheKey = qsParts.join('&');
    if (!skipCache) {
      var cached = readCache(cacheKey);
      if (cached) return Promise.resolve(cached);
    }
    var url = window.DS_CONFIG.API_URL + (window.DS_CONFIG.API_URL.indexOf('?') === -1 ? '?' : '&') + cacheKey;
    return fetch(url, { method: 'GET', redirect: 'follow' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (!json || json.ok === false) {
          throw new Error((json && json.error) || 'API returned an error');
        }
        writeCache(cacheKey, json.data);
        return json.data;
      });
  }

  function postAction(action, payload) {
    if (!isConfigured()) {
      return Promise.reject(new Error('Google Sheets API URL is not configured yet. Set DS_CONFIG.API_URL in assets/js/config.js.'));
    }
    // Using text/plain avoids CORS OPTIONS preflight (unsupported by Apps Script)
    return fetch(window.DS_CONFIG.API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, data: payload || {} })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (!json || json.ok === false) {
          throw new Error((json && json.error) || 'Request failed');
        }
        return json.data;
      });
  }

  function getDemoFallback() {
    if (window.DS_CONFIG.ENABLE_DEMO_PREVIEW_WHEN_UNCONFIGURED && window.DS_DEMO_DATA) {
      return window.DS_DEMO_DATA;
    }
    return {
      isDemo: false,
      settings: {},
      categories: [],
      announcements: [],
      jobs: [],
      results: [],
      admitCards: [],
      answerKeys: [],
      admissions: [],
      articles: [],
      forms: []
    };
  }

  function fetchBootstrap() {
    if (!isConfigured()) {
      return Promise.resolve(getDemoFallback());
    }
    return getJson('getBootstrap').then(function (data) {
      data.isDemo = false;
      return data;
    });
  }

  function fetchArticleBySlug(slug) {
    if (!isConfigured()) {
      var d = getDemoFallback();
      var found = (d.articles || []).find(function (a) { return a.slug === slug; }) || null;
      return Promise.resolve({ article: found, isDemo: Boolean(d.isDemo) });
    }
    return getJson('getArticle', { slug: slug }).then(function (data) {
      return { article: data.article || null, isDemo: false };
    });
  }

  function fetchJobBySlug(slug) {
    if (!isConfigured()) {
      var d = getDemoFallback();
      var found = (d.jobs || []).find(function (j) { return j.slug === slug; }) || null;
      return Promise.resolve({ job: found, isDemo: Boolean(d.isDemo) });
    }
    return getJson('getJob', { slug: slug }).then(function (data) {
      return { job: data.job || null, isDemo: false };
    });
  }

  function searchAll(query) {
    var q = String(query || '').trim();
    if (!q) return Promise.resolve({ results: [], isDemo: !isConfigured() });

    if (!isConfigured()) {
      var d = getDemoFallback();
      var ql = q.toLowerCase();
      var items = [];
      (d.jobs || []).forEach(function (j) {
        var hay = [j.organizationName, j.recruitmentName, j.postName, j.qualification, j.categorySlug].join(' ').toLowerCase();
        if (hay.indexOf(ql) !== -1) {
          items.push({ type: 'Job', title: j.recruitmentName || j.postName, subtitle: j.organizationName, category: 'Latest Jobs', date: j.publishedAt, url: window.DS_CONFIG.articleUrl(j.slug, true), isSample: Boolean(j.isSample) });
        }
      });
      (d.articles || []).forEach(function (a) {
        var hay = [a.title, a.shortDescription, a.tags, a.keywords, a.categorySlug].join(' ').toLowerCase();
        if (hay.indexOf(ql) !== -1) {
          items.push({ type: 'Article', title: a.title, subtitle: a.shortDescription, category: a.categorySlug, date: a.publishedAt, url: window.DS_CONFIG.articleUrl(a.slug, false), isSample: Boolean(a.isSample) });
        }
      });
      (d.results || []).forEach(function (r) {
        if ([r.title, r.organization].join(' ').toLowerCase().indexOf(ql) !== -1) {
          items.push({ type: 'Result', title: r.title, subtitle: r.organization, category: 'Results', date: r.resultDate, url: window.DS_CONFIG.url('results/'), isSample: Boolean(r.isSample) });
        }
      });
      (d.admitCards || []).forEach(function (a) {
        if ([a.title, a.organization].join(' ').toLowerCase().indexOf(ql) !== -1) {
          items.push({ type: 'Admit Card', title: a.title, subtitle: a.organization, category: 'Admit Cards', date: a.releaseDate, url: window.DS_CONFIG.url('admit-cards/'), isSample: Boolean(a.isSample) });
        }
      });
      (d.answerKeys || []).forEach(function (k) {
        if ([k.title, k.organization].join(' ').toLowerCase().indexOf(ql) !== -1) {
          items.push({ type: 'Answer Key', title: k.title, subtitle: k.organization, category: 'Answer Keys', date: k.releaseDate, url: window.DS_CONFIG.url('answer-keys/'), isSample: Boolean(k.isSample) });
        }
      });
      (d.admissions || []).forEach(function (a) {
        if ([a.title, a.organization].join(' ').toLowerCase().indexOf(ql) !== -1) {
          items.push({ type: 'Admission', title: a.title, subtitle: a.organization, category: 'Admissions', date: a.releaseDate, url: window.DS_CONFIG.url('admissions/'), isSample: Boolean(a.isSample) });
        }
      });
      (d.forms || []).forEach(function (f) {
        if ([f.formName, f.description].join(' ').toLowerCase().indexOf(ql) !== -1) {
          items.push({ type: 'Form', title: f.formName, subtitle: f.description, category: 'E - Service Form', date: f.updatedAt, url: window.DS_CONFIG.url('e-service-form/'), isSample: Boolean(f.isSample) });
        }
      });
      return Promise.resolve({ results: items, isDemo: Boolean(d.isDemo) });
    }

    return getJson('search', { q: q }, true).then(function (data) {
      return { results: data.results || [], isDemo: false };
    });
  }

  function submitContact(payload) {
    return postAction('submitContact', payload);
  }

  window.DSApi = {
    isConfigured: isConfigured,
    clearCache: clearCache,
    fetchBootstrap: fetchBootstrap,
    fetchArticleBySlug: fetchArticleBySlug,
    fetchJobBySlug: fetchJobBySlug,
    searchAll: searchAll,
    submitContact: submitContact
  };
})(window);
