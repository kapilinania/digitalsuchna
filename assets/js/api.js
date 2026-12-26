/**
 * Digital Suchna - Public Frontend API Client
 * Communicates with the deployed Google Apps Script Web App connected to
 * Google Sheets with fast Stale-While-Revalidate caching (session + local
 * storage) and in-flight request deduplication.
 * Falls back to clearly labeled demo preview data ONLY when DS_CONFIG.API_URL
 * is empty.
 */
(function (window) {
  'use strict';

  var CACHE_PREFIX = 'ds_cache_v2_';
  var LEGACY_PREFIX = 'ds_cache_v1_';
  var STALE_MAX_MS = 24 * 60 * 60 * 1000; // serve cached data immediately for up to 24h while revalidating
  var inflight = {};

  function isConfigured() {
    return Boolean(window.DS_CONFIG && String(window.DS_CONFIG.API_URL || '').trim());
  }

  function safeParse(raw) {
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function readCacheEntry(key) {
    var fullKey = CACHE_PREFIX + key;
    var parsed = null;
    try { parsed = safeParse(sessionStorage.getItem(fullKey)); } catch (e) {}
    if (!parsed) {
      try { parsed = safeParse(localStorage.getItem(fullKey)); } catch (e) {}
      if (parsed) {
        try { sessionStorage.setItem(fullKey, JSON.stringify(parsed)); } catch (e) {}
      }
    }
    if (!parsed || typeof parsed.ts !== 'number') return null;
    var age = Date.now() - parsed.ts;
    if (age > STALE_MAX_MS) {
      try { sessionStorage.removeItem(fullKey); } catch (e) {}
      try { localStorage.removeItem(fullKey); } catch (e) {}
      return null;
    }
    var ttl = (window.DS_CONFIG && window.DS_CONFIG.CACHE_TTL_MS) || 120000;
    return {
      data: parsed.data,
      sig: parsed.sig || '',
      fresh: age <= ttl
    };
  }

  function computeSig(data) {
    try {
      var s = JSON.stringify(data);
      // Fast lightweight signature (length + rolling hash) to detect real updates
      var h = 5381;
      for (var i = 0; i < s.length; i += Math.max(1, (s.length / 1024) | 0)) {
        h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      }
      return s.length + ':' + h;
    } catch (e) {
      return String(Date.now());
    }
  }

  function writeCache(key, data, sig) {
    var payload = JSON.stringify({ ts: Date.now(), data: data, sig: sig || computeSig(data) });
    var fullKey = CACHE_PREFIX + key;
    try { sessionStorage.setItem(fullKey, payload); } catch (e) {}
    try { localStorage.setItem(fullKey, payload); } catch (e) {}
  }

  function clearStoragePrefix(storage, prefix) {
    try {
      var keys = [];
      for (var i = 0; i < storage.length; i++) {
        var k = storage.key(i);
        if (k && k.indexOf(prefix) === 0) keys.push(k);
      }
      keys.forEach(function (k) { storage.removeItem(k); });
    } catch (e) {}
  }

  function clearCache() {
    clearStoragePrefix(sessionStorage, CACHE_PREFIX);
    clearStoragePrefix(localStorage, CACHE_PREFIX);
    clearStoragePrefix(sessionStorage, LEGACY_PREFIX);
    clearStoragePrefix(localStorage, LEGACY_PREFIX);
  }

  function buildCacheKey(action, params) {
    params = params || {};
    var qsParts = ['action=' + encodeURIComponent(action)];
    Object.keys(params).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        qsParts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k])));
      }
    });
    return qsParts.join('&');
  }

  function fetchNetwork(cacheKey) {
    if (inflight[cacheKey]) return inflight[cacheKey];
    var url = window.DS_CONFIG.API_URL + (window.DS_CONFIG.API_URL.indexOf('?') === -1 ? '?' : '&') + cacheKey;
    var req = fetch(url, { method: 'GET', redirect: 'follow' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (!json || json.ok === false) {
          throw new Error((json && json.error) || 'API returned an error');
        }
        var sig = computeSig(json.data);
        writeCache(cacheKey, json.data, sig);
        delete inflight[cacheKey];
        return { data: json.data, sig: sig };
      })
      .catch(function (err) {
        delete inflight[cacheKey];
        throw err;
      });
    inflight[cacheKey] = req;
    return req;
  }

  function getJson(action, params, optsOrSkip) {
    var skipCache = optsOrSkip === true;
    var onUpdate = (optsOrSkip && typeof optsOrSkip === 'object') ? optsOrSkip.onUpdate : null;
    var cacheKey = buildCacheKey(action, params);

    if (!skipCache) {
      var entry = readCacheEntry(cacheKey);
      if (entry) {
        if (!entry.fresh) {
          // Stale-while-revalidate: serve immediately, refresh in background
          var revalidate = function () {
            fetchNetwork(cacheKey).then(function (fresh) {
              if (typeof onUpdate === 'function' && fresh.sig !== entry.sig) {
                onUpdate(fresh.data);
              }
            }).catch(function () {});
          };
          if (window.DSPerf && window.DSPerf.whenIdle) {
            window.DSPerf.whenIdle(revalidate, 1200);
          } else {
            window.setTimeout(revalidate, 80);
          }
        }
        return Promise.resolve(entry.data);
      }
    }

    return fetchNetwork(cacheKey).then(function (res) {
      return res.data;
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

  function fetchBootstrap(opts) {
    if (!isConfigured()) {
      return Promise.resolve(getDemoFallback());
    }
    var reqOpts = (opts && typeof opts === 'object') ? {
      onUpdate: function (fresh) {
        fresh.isDemo = false;
        if (typeof opts.onUpdate === 'function') opts.onUpdate(fresh);
      }
    } : undefined;
    return getJson('getBootstrap', null, reqOpts).then(function (data) {
      data.isDemo = false;
      return data;
    });
  }

  /**
   * Fast dedicated fetch for E - Service Form page.
   * Reads ONLY OfflineForms sheet instead of all 11 tabs, with fallback to
   * cached getBootstrap forms so open speed is near-instant.
   */
  function fetchForms(opts) {
    if (!isConfigured()) {
      var d = getDemoFallback();
      return Promise.resolve(d.forms || []);
    }
    var onUpdate = (opts && typeof opts === 'object') ? opts.onUpdate : null;
    var formsEntry = readCacheEntry(buildCacheKey('getForms'));
    if (formsEntry && formsEntry.data && Array.isArray(formsEntry.data.forms)) {
      if (!formsEntry.fresh) {
        var revalidateForms = function () {
          fetchNetwork(buildCacheKey('getForms')).then(function (fresh) {
            if (typeof onUpdate === 'function' && fresh.sig !== formsEntry.sig && fresh.data && Array.isArray(fresh.data.forms)) {
              onUpdate(fresh.data.forms);
            }
          }).catch(function () {});
        };
        if (window.DSPerf && window.DSPerf.whenIdle) {
          window.DSPerf.whenIdle(revalidateForms, 1200);
        } else {
          window.setTimeout(revalidateForms, 80);
        }
      }
      return Promise.resolve(formsEntry.data.forms);
    }
    // Check if bootstrap cache already has forms so we can render in 0ms
    var bootEntry = readCacheEntry(buildCacheKey('getBootstrap'));
    if (bootEntry && bootEntry.data && Array.isArray(bootEntry.data.forms)) {
      var cachedForms = bootEntry.data.forms;
      if (!bootEntry.fresh && typeof onUpdate === 'function') {
        var revalidateFromApi = function () {
          fetchNetwork(buildCacheKey('getForms')).then(function (fresh) {
            if (fresh.data && Array.isArray(fresh.data.forms)) {
              onUpdate(fresh.data.forms);
            }
          }).catch(function () {});
        };
        if (window.DSPerf && window.DSPerf.whenIdle) {
          window.DSPerf.whenIdle(revalidateFromApi, 1200);
        } else {
          window.setTimeout(revalidateFromApi, 80);
        }
      }
      return Promise.resolve(cachedForms);
    }
    return getJson('getForms', null, {
      onUpdate: function (fresh) {
        if (typeof onUpdate === 'function' && fresh && Array.isArray(fresh.forms)) {
          onUpdate(fresh.forms);
        }
      }
    }).then(function (data) {
      return (data && Array.isArray(data.forms)) ? data.forms : [];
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
    fetchForms: fetchForms,
    fetchArticleBySlug: fetchArticleBySlug,
    fetchJobBySlug: fetchJobBySlug,
    searchAll: searchAll,
    submitContact: submitContact
  };
})(window);
