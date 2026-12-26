/**
 * Digital Suchna - ALL-IN-ONE Google Apps Script Backend
 * Paste this ENTIRE file into the default Code.gs in Extensions -> Apps Script.
 * Includes: Database.gs + Auth.gs + Code.gs + Setup.gs
 */

// ==================== Database.gs ====================
/**
 * Digital Suchna - Google Sheets Database Layer
 * Defines all 13 worksheets, CRUD helpers, input sanitization, and logging.
 */

var DS_SHEETS = {
  Admins: [
    'id', 'username', 'email', 'passwordHash', 'salt', 'role',
    'displayName', 'status', 'lastLogin', 'createdAt'
  ],
  Sessions: [
    'tokenHash', 'adminId', 'username', 'email', 'role',
    'displayName', 'expiresAt', 'createdAt'
  ],
  Articles: [
    'id', 'title', 'slug', 'categorySlug', 'shortDescription', 'contentHtml',
    'featuredImage', 'youtubeUrl', 'seoTitle', 'metaDescription', 'keywords', 'tags',
    'importantLinks', 'isFeatured', 'isBreaking', 'author', 'status',
    'scheduledAt', 'publishedAt', 'updatedAt'
  ],
  Categories: [
    'id', 'name', 'slug', 'pageUrl', 'icon', 'description',
    'showInNav', 'showOnHome', 'sortOrder', 'status', 'createdAt', 'updatedAt'
  ],
  JobNotifications: [
    'id', 'slug', 'organizationName', 'recruitmentName', 'postName',
    'jobScope', 'state',
    'totalVacancies', 'qualification', 'applicationStartDate',
    'applicationLastDate', 'applicationFee', 'ageLimit', 'selectionProcess',
    'salary', 'importantDates', 'vacancyDetails', 'howToApply',
    'requiredDocuments', 'notificationPdfUrl', 'applyOnlineUrl',
    'officialWebsiteUrl', 'importantInstructions', 'categorySlug',
    'isFeatured', 'isBreaking', 'status', 'publishedAt', 'updatedAt'
  ],
  Results: [
    'id', 'title', 'organization', 'examDate', 'resultDate',
    'officialUrl', 'notes', 'status', 'createdAt', 'updatedAt'
  ],
  AdmitCards: [
    'id', 'title', 'organization', 'examDate', 'releaseDate',
    'officialUrl', 'notes', 'status', 'createdAt', 'updatedAt'
  ],
  AnswerKeys: [
    'id', 'title', 'organization', 'objectionLastDate', 'releaseDate',
    'officialUrl', 'notes', 'status', 'createdAt', 'updatedAt'
  ],
  Admissions: [
    'id', 'title', 'organization', 'lastDate', 'releaseDate',
    'officialUrl', 'notes', 'status', 'createdAt', 'updatedAt'
  ],
  Announcements: [
    'id', 'title', 'linkUrl', 'priority', 'status', 'createdAt', 'updatedAt'
  ],
  Videos: [
    'id', 'title', 'youtubeUrl', 'category', 'description', 'status', 'createdAt', 'updatedAt'
  ],
  Advertisements: [
    'id', 'title', 'adType', 'imageUrl', 'linkUrl', 'embedCode', 'placement',
    'targetCategory', 'buttonText', 'description', 'startDate', 'endDate',
    'status', 'createdAt', 'updatedAt'
  ],
  OfflineForms: [
    'id', 'formName', 'description', 'formUrl',
    'showView', 'showDownload', 'sortOrder',
    'status', 'createdAt', 'updatedAt'
  ],
  SiteSettings: [
    'key', 'value', 'updatedAt'
  ],
  ContactMessages: [
    'id', 'name', 'email', 'phone', 'subject', 'message', 'status', 'createdAt'
  ],
  ActivityLogs: [
    'id', 'adminUsername', 'action', 'entityType', 'entityId', 'details', 'createdAt'
  ]
};

function getSpreadsheet_() {
  var propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (propId) {
    return SpreadsheetApp.openById(propId);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet_(name) {
  var headers = DS_SHEETS[name];
  if (!headers) throw new Error('Unknown worksheet: ' + name);
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Prevents spreadsheet formula injection (=, +, -, @ prefixes) on untrusted strings.
 */
function safeCell_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  var str = String(val);
  if (str.length > 0 && /^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function parseBool_(val) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').toLowerCase().trim();
  return s === 'true' || s === 'yes' || s === '1';
}

function readAllRows_(sheetName) {
  var sheet = getOrCreateSheet_(sheetName);
  var headers = DS_SHEETS[sheetName];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var obj = { _rowIndex: i + 2 };
    var hasData = false;
    for (var c = 0; c < headers.length; c++) {
      var cellVal = row[c];
      if (cellVal instanceof Date) {
        cellVal = cellVal.toISOString();
      }
      if (cellVal !== '' && cellVal !== null && cellVal !== undefined) {
        hasData = true;
      }
      obj[headers[c]] = cellVal === null || cellVal === undefined ? '' : cellVal;
    }
    if (hasData) out.push(obj);
  }
  return out;
}

function stripInternal_(obj) {
  var copy = {};
  Object.keys(obj).forEach(function (k) {
    if (k.charAt(0) !== '_') copy[k] = obj[k];
  });
  return copy;
}

function upsertRow_(sheetName, idField, record) {
  var sheet = getOrCreateSheet_(sheetName);
  var headers = DS_SHEETS[sheetName];
  var idVal = String(record[idField] || '').trim();
  var rows = readAllRows_(sheetName);
  var existingRowIndex = -1;
  var existingObj = null;

  if (idVal) {
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][idField]) === idVal) {
        existingRowIndex = rows[i]._rowIndex;
        existingObj = rows[i];
        break;
      }
    }
  }

  var merged = {};
  for (var h = 0; h < headers.length; h++) {
    var key = headers[h];
    if (record.hasOwnProperty(key)) {
      merged[key] = record[key];
    } else if (existingObj && existingObj.hasOwnProperty(key)) {
      merged[key] = existingObj[key];
    } else {
      merged[key] = '';
    }
  }

  var rowValues = headers.map(function (key) {
    return safeCell_(merged[key]);
  });

  if (existingRowIndex !== -1) {
    sheet.getRange(existingRowIndex, 1, 1, headers.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return merged;
}

function deleteRowById_(sheetName, idField, idVal) {
  var sheet = getOrCreateSheet_(sheetName);
  var rows = readAllRows_(sheetName);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][idField]) === String(idVal)) {
      sheet.deleteRow(rows[i]._rowIndex);
      return true;
    }
  }
  return false;
}

function getSettingsMap_() {
  var rows = readAllRows_('SiteSettings');
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].key) {
      map[String(rows[i].key)] = String(rows[i].value || '');
    }
  }
  return map;
}

function saveSettingsMap_(updates) {
  var now = new Date().toISOString();
  var allowedKeys = [
    'siteName', 'siteTagline', 'siteUrl', 'logoUrl', 'faviconUrl',
    'contactPhone', 'contactEmail', 'footerAbout', 'homepageAnnouncement',
    'seoDefaultTitle', 'seoDefaultDescription', 'whatsappUrl', 'telegramUrl',
    'youtubeUrl', 'facebookUrl', 'instagramUrl', 'adsEnabled',
    'adHeaderCode', 'adInArticleCode', 'driveFolderId', 'colorTheme',
    'metaPixelId', 'gaMeasurementId', 'headCustomCode'
  ];
  Object.keys(updates || {}).forEach(function (k) {
    if (allowedKeys.indexOf(k) === -1) return;
    upsertRow_('SiteSettings', 'key', {
      key: k,
      value: String(updates[k] === undefined || updates[k] === null ? '' : updates[k]),
      updatedAt: now
    });
  });
  return getSettingsMap_();
}

function generateSlug_(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeUniqueSlug_(sheetName, baseSlug, currentId) {
  var slug = generateSlug_(baseSlug) || ('item-' + Date.now());
  var rows = readAllRows_(sheetName);
  var candidate = slug;
  var counter = 2;
  while (true) {
    var conflict = false;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].slug) === candidate && String(rows[i].id) !== String(currentId || '')) {
        conflict = true;
        break;
      }
    }
    if (!conflict) return candidate;
    candidate = slug + '-' + counter;
    counter++;
  }
}

function logActivity_(adminUsername, action, entityType, entityId, details) {
  try {
    upsertRow_('ActivityLogs', 'id', {
      id: 'log-' + Utilities.getUuid().slice(0, 8),
      adminUsername: adminUsername || 'system',
      action: action || '',
      entityType: entityType || '',
      entityId: entityId || '',
      details: details || '',
      createdAt: new Date().toISOString()
    });
  } catch (e) {
    // Non-fatal logging failure
  }
}

function isPubliclyVisible_(row) {
  var status = String(row.status || '').trim().toLowerCase();
  if (status === 'published') return true;
  if (status === 'scheduled' && row.scheduledAt) {
    var sched = new Date(row.scheduledAt).getTime();
    return !isNaN(sched) && sched <= Date.now();
  }
  return false;
}

function sanitizePublicUrl_(url) {
  var trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return '';
}

function sortByDateDesc_(rows, field) {
  return rows.slice().sort(function (a, b) {
    var ta = new Date(a[field] || a.updatedAt || a.createdAt || 0).getTime() || 0;
    var tb = new Date(b[field] || b.updatedAt || b.createdAt || 0).getTime() || 0;
    return tb - ta;
  });
}


// ==================== Auth.gs ====================
/**
 * Digital Suchna - Secure Admin Authentication & Session Management
 * ---------------------------------------------------------------------------
 * Uses salted iterated SHA-256 hashing, constant-time comparison,
 * brute-force throttling via CacheService, and server-side revocable tokens
 * stored as SHA-256 hashes in the private Sessions worksheet (never exposed
 * via public APIs).
 */

var DS_SESSION_TTL_SECONDS = 6 * 60 * 60; // 6 hours
var DS_HASH_ROUNDS = 500;
var DS_MAX_LOGIN_ATTEMPTS = 6;
var DS_LOCKOUT_SECONDS = 15 * 60; // 15 minutes

function sha256Hex_(input) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input),
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function hashPassword_(password, salt) {
  var current = salt + ':' + password;
  for (var i = 0; i < DS_HASH_ROUNDS; i++) {
    current = sha256Hex_(current + ':' + salt);
  }
  return current;
}

function constantTimeEquals_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function checkLoginThrottle_(identifier) {
  var cache = CacheService.getScriptCache();
  var key = 'ds_login_fail_' + sha256Hex_(identifier.toLowerCase()).slice(0, 24);
  var raw = cache.get(key);
  var count = raw ? parseInt(raw, 10) : 0;
  if (count >= DS_MAX_LOGIN_ATTEMPTS) {
    throw new Error('Too many failed login attempts. Please wait 15 minutes and try again.');
  }
  return { cache: cache, key: key, count: count };
}

function recordLoginFailure_(throttle) {
  throttle.cache.put(throttle.key, String(throttle.count + 1), DS_LOCKOUT_SECONDS);
}

function clearLoginFailure_(throttle) {
  throttle.cache.remove(throttle.key);
}

function createSession_(admin) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var tokenHash = sha256Hex_(token);
  var now = new Date();
  var expiresAt = new Date(now.getTime() + DS_SESSION_TTL_SECONDS * 1000).toISOString();

  var sessionObj = {
    tokenHash: tokenHash,
    adminId: admin.id,
    username: admin.username,
    email: admin.email,
    role: admin.role || 'admin',
    displayName: admin.displayName || admin.username,
    expiresAt: expiresAt,
    createdAt: now.toISOString()
  };

  // Fast lookup cache + persistent private sheet fallback
  try {
    CacheService.getScriptCache().put('ds_sess_' + tokenHash, JSON.stringify(sessionObj), DS_SESSION_TTL_SECONDS);
  } catch (e) {}
  upsertRow_('Sessions', 'tokenHash', sessionObj);

  return {
    token: token,
    expiresAt: expiresAt,
    user: {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: admin.role || 'admin',
      displayName: admin.displayName || admin.username
    }
  };
}

function verifySession_(token) {
  var clean = String(token || '').trim();
  if (!clean || clean.length < 32) return null;
  var tokenHash = sha256Hex_(clean);

  // Check cache first
  var cache = CacheService.getScriptCache();
  try {
    var cached = cache.get('ds_sess_' + tokenHash);
    if (cached) {
      var parsed = JSON.parse(cached);
      if (new Date(parsed.expiresAt).getTime() > Date.now()) {
        return parsed;
      }
      cache.remove('ds_sess_' + tokenHash);
      return null;
    }
  } catch (e) {}

  // Fallback to private Sessions sheet
  var rows = readAllRows_('Sessions');
  for (var i = 0; i < rows.length; i++) {
    if (constantTimeEquals_(rows[i].tokenHash, tokenHash)) {
      if (new Date(rows[i].expiresAt).getTime() > Date.now()) {
        var sess = stripInternal_(rows[i]);
        try {
          cache.put('ds_sess_' + tokenHash, JSON.stringify(sess), 1800);
        } catch (e) {}
        return sess;
      }
      deleteRowById_('Sessions', 'tokenHash', tokenHash);
      return null;
    }
  }
  return null;
}

function requireAdmin_(token) {
  var session = verifySession_(token);
  if (!session) {
    var err = new Error('Unauthorized: Please sign in again.');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  return session;
}

function revokeSession_(token) {
  var clean = String(token || '').trim();
  if (!clean) return;
  var tokenHash = sha256Hex_(clean);
  try {
    CacheService.getScriptCache().remove('ds_sess_' + tokenHash);
  } catch (e) {}
  deleteRowById_('Sessions', 'tokenHash', tokenHash);
}

function cleanupExpiredSessions_() {
  var rows = readAllRows_('Sessions');
  var sheet = getOrCreateSheet_('Sessions');
  var nowMs = Date.now();
  // Delete from bottom to top to preserve row indices
  for (var i = rows.length - 1; i >= 0; i--) {
    var exp = new Date(rows[i].expiresAt).getTime() || 0;
    if (exp <= nowMs) {
      sheet.deleteRow(rows[i]._rowIndex);
    }
  }
}

function loginAdmin_(identifier, password) {
  var idStr = String(identifier || '').trim().toLowerCase();
  var pwStr = String(password || '');
  if (!idStr || !pwStr) {
    throw new Error('Username/email and password are required.');
  }

  var throttle = checkLoginThrottle_(idStr);
  var admins = readAllRows_('Admins');
  var matched = null;
  for (var i = 0; i < admins.length; i++) {
    var a = admins[i];
    if (
      String(a.username || '').toLowerCase() === idStr ||
      String(a.email || '').toLowerCase() === idStr
    ) {
      matched = a;
      break;
    }
  }

  if (!matched || String(matched.status || '').toLowerCase() === 'disabled') {
    recordLoginFailure_(throttle);
    throw new Error('Invalid credentials.');
  }

  var computed = hashPassword_(pwStr, String(matched.salt || ''));
  if (!constantTimeEquals_(computed, String(matched.passwordHash || ''))) {
    recordLoginFailure_(throttle);
    throw new Error('Invalid credentials.');
  }

  clearLoginFailure_(throttle);
  upsertRow_('Admins', 'id', {
    id: matched.id,
    lastLogin: new Date().toISOString()
  });

  var session = createSession_(matched);
  logActivity_(matched.username, 'LOGIN', 'Admin', matched.id, 'Successful admin login');
  return session;
}

function changeAdminPassword_(session, currentPassword, newPassword) {
  if (!newPassword || String(newPassword).length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }
  var admins = readAllRows_('Admins');
  var matched = null;
  for (var i = 0; i < admins.length; i++) {
    if (String(admins[i].id) === String(session.adminId)) {
      matched = admins[i];
      break;
    }
  }
  if (!matched) throw new Error('Account not found.');

  var currentHash = hashPassword_(String(currentPassword || ''), String(matched.salt || ''));
  if (!constantTimeEquals_(currentHash, String(matched.passwordHash || ''))) {
    throw new Error('Current password is incorrect.');
  }

  var newSalt = Utilities.getUuid().replace(/-/g, '');
  var newHash = hashPassword_(String(newPassword), newSalt);
  upsertRow_('Admins', 'id', {
    id: matched.id,
    salt: newSalt,
    passwordHash: newHash
  });
  logActivity_(session.username, 'CHANGE_PASSWORD', 'Admin', matched.id, 'Password updated');
  return { updated: true };
}


// ==================== Code.gs ====================
/**
 * Digital Suchna - Google Apps Script Web App Entry Point & API Router
 * ---------------------------------------------------------------------------
 * Handles public GET requests and POST JSON requests (using text/plain so
 * browsers skip CORS OPTIONS preflight which Apps Script does not handle).
 */

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function ok_(data) {
  return jsonResponse_({ ok: true, data: data });
}

function fail_(message, code) {
  return jsonResponse_({ ok: false, error: String(message || 'Unknown error'), code: code || 'ERROR' });
}

/**
 * Strip sensitive internal settings keys before exposing settings publicly.
 */
function getPublicSettings_() {
  var all = getSettingsMap_();
  delete all.driveFolderId;
  return all;
}

function getPublicBootstrap_() {
  var categories = readAllRows_('Categories')
    .filter(function (c) { return String(c.status || 'Active').toLowerCase() !== 'inactive'; })
    .sort(function (a, b) { return (Number(a.sortOrder) || 99) - (Number(b.sortOrder) || 99); })
    .map(stripInternal_);

  var announcements = sortByDateDesc_(
    readAllRows_('Announcements').filter(isPubliclyVisible_), 'createdAt'
  ).map(stripInternal_);

  var jobs = sortByDateDesc_(
    readAllRows_('JobNotifications').filter(isPubliclyVisible_), 'publishedAt'
  ).map(stripInternal_);

  var articles = sortByDateDesc_(
    readAllRows_('Articles').filter(isPubliclyVisible_), 'publishedAt'
  ).map(stripInternal_);

  var results = sortByDateDesc_(
    readAllRows_('Results').filter(isPubliclyVisible_), 'resultDate'
  ).map(stripInternal_);

  var admitCards = sortByDateDesc_(
    readAllRows_('AdmitCards').filter(isPubliclyVisible_), 'releaseDate'
  ).map(stripInternal_);

  var answerKeys = sortByDateDesc_(
    readAllRows_('AnswerKeys').filter(isPubliclyVisible_), 'releaseDate'
  ).map(stripInternal_);

  var admissions = sortByDateDesc_(
    readAllRows_('Admissions').filter(isPubliclyVisible_), 'releaseDate'
  ).map(stripInternal_);

  var videos = sortByDateDesc_(
    readAllRows_('Videos').filter(isPubliclyVisible_), 'createdAt'
  ).map(stripInternal_);

  var advertisements = sortByDateDesc_(
    readAllRows_('Advertisements').filter(isPubliclyVisible_), 'createdAt'
  ).map(stripInternal_);

  var forms = readAllRows_('OfflineForms')
    .filter(isPubliclyVisible_)
    .sort(function (a, b) {
      var oa = Number(a.sortOrder) || 999;
      var ob = Number(b.sortOrder) || 999;
      if (oa !== ob) return oa - ob;
      return (new Date(b.updatedAt || b.createdAt || 0).getTime() || 0) - (new Date(a.updatedAt || a.createdAt || 0).getTime() || 0);
    })
    .map(stripInternal_);

  return {
    settings: getPublicSettings_(),
    categories: categories,
    announcements: announcements,
    jobs: jobs,
    articles: articles,
    results: results,
    admitCards: admitCards,
    answerKeys: answerKeys,
    admissions: admissions,
    videos: videos,
    advertisements: advertisements,
    forms: forms
  };
}

function searchPublic_(query) {
  var q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  var out = [];

  readAllRows_('JobNotifications').filter(isPubliclyVisible_).forEach(function (j) {
    var hay = [j.organizationName, j.recruitmentName, j.postName, j.qualification, j.categorySlug, j.jobScope, j.state].join(' ').toLowerCase();
    if (hay.indexOf(q) !== -1) {
      out.push({
        type: 'Job',
        title: j.recruitmentName || j.postName,
        subtitle: j.organizationName + (j.state ? ' • ' + j.state : ''),
        category: j.jobScope === 'Central' ? 'Central Govt' : (j.state || 'Latest Jobs'),
        date: j.publishedAt,
        url: 'article-template/job-notification.html?slug=' + encodeURIComponent(j.slug)
      });
    }
  });

  readAllRows_('Articles').filter(isPubliclyVisible_).forEach(function (a) {
    var hay = [a.title, a.shortDescription, a.tags, a.keywords, a.categorySlug].join(' ').toLowerCase();
    if (hay.indexOf(q) !== -1) {
      out.push({
        type: 'Article',
        title: a.title,
        subtitle: a.shortDescription,
        category: a.categorySlug,
        date: a.publishedAt,
        url: 'article-template/index.html?slug=' + encodeURIComponent(a.slug)
      });
    }
  });

  var simpleMap = [
    { sheet: 'Results', type: 'Result', cat: 'Results', url: 'results/', dateKey: 'resultDate' },
    { sheet: 'AdmitCards', type: 'Admit Card', cat: 'Admit Cards', url: 'admit-cards/', dateKey: 'releaseDate' },
    { sheet: 'AnswerKeys', type: 'Answer Key', cat: 'Answer Keys', url: 'answer-keys/', dateKey: 'releaseDate' },
    { sheet: 'Admissions', type: 'Admission', cat: 'Admissions', url: 'admissions/', dateKey: 'releaseDate' }
  ];
  simpleMap.forEach(function (cfg) {
    readAllRows_(cfg.sheet).filter(isPubliclyVisible_).forEach(function (r) {
      if ([r.title, r.organization, r.notes].join(' ').toLowerCase().indexOf(q) !== -1) {
        out.push({
          type: cfg.type,
          title: r.title,
          subtitle: r.organization,
          category: cfg.cat,
          date: r[cfg.dateKey] || r.createdAt,
          url: cfg.url
        });
      }
    });
  });

  readAllRows_('OfflineForms').filter(isPubliclyVisible_).forEach(function (f) {
    if ([f.formName, f.description].join(' ').toLowerCase().indexOf(q) !== -1) {
      out.push({
        type: 'Form',
        title: f.formName,
        subtitle: f.description,
        category: 'E - Service Form',
        date: f.updatedAt || f.createdAt,
        url: 'e-service-form/'
      });
    }
  });

  return sortByDateDesc_(out, 'date');
}

/* ==================== HTTP GET (Public Read-Only API) ==================== */
function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var action = String(params.action || 'ping').trim();

    switch (action) {
      case 'ping':
        return ok_({ status: 'online', service: 'Digital Suchna API', time: new Date().toISOString() });

      case 'getBootstrap':
        return ok_(getPublicBootstrap_());

      case 'getCategories':
        var cats = readAllRows_('Categories')
          .filter(function (c) { return String(c.status || 'Active').toLowerCase() !== 'inactive'; })
          .sort(function (a, b) { return (Number(a.sortOrder) || 99) - (Number(b.sortOrder) || 99); })
          .map(stripInternal_);
        return ok_({ categories: cats });

      case 'getArticles':
        var arts = sortByDateDesc_(readAllRows_('Articles').filter(isPubliclyVisible_), 'publishedAt');
        if (params.category) {
          var catFilter = String(params.category).toLowerCase();
          arts = arts.filter(function (a) { return String(a.categorySlug || '').toLowerCase() === catFilter; });
        }
        return ok_({ articles: arts.map(stripInternal_) });

      case 'getArticle':
        var slug = String(params.slug || '').trim();
        var foundArt = readAllRows_('Articles').filter(isPubliclyVisible_).filter(function (a) {
          return String(a.slug) === slug;
        })[0] || null;
        return ok_({ article: foundArt ? stripInternal_(foundArt) : null });

      case 'getJobs':
        var jobs = sortByDateDesc_(readAllRows_('JobNotifications').filter(isPubliclyVisible_), 'publishedAt');
        if (params.category) {
          var jf = String(params.category).toLowerCase();
          jobs = jobs.filter(function (j) { return String(j.categorySlug || '').toLowerCase() === jf; });
        }
        if (params.scope) {
          var sc = String(params.scope).toLowerCase();
          jobs = jobs.filter(function (j) { return String(j.jobScope || '').toLowerCase() === sc; });
        }
        if (params.state) {
          var stf = String(params.state).toLowerCase();
          jobs = jobs.filter(function (j) { return String(j.state || '').toLowerCase() === stf; });
        }
        return ok_({ jobs: jobs.map(stripInternal_) });

      case 'getJob':
        var jSlug = String(params.slug || '').trim();
        var foundJob = readAllRows_('JobNotifications').filter(isPubliclyVisible_).filter(function (j) {
          return String(j.slug) === jSlug;
        })[0] || null;
        return ok_({ job: foundJob ? stripInternal_(foundJob) : null });

      case 'getResults':
        return ok_({ results: sortByDateDesc_(readAllRows_('Results').filter(isPubliclyVisible_), 'resultDate').map(stripInternal_) });

      case 'getAdmitCards':
        return ok_({ admitCards: sortByDateDesc_(readAllRows_('AdmitCards').filter(isPubliclyVisible_), 'releaseDate').map(stripInternal_) });

      case 'getAnswerKeys':
        return ok_({ answerKeys: sortByDateDesc_(readAllRows_('AnswerKeys').filter(isPubliclyVisible_), 'releaseDate').map(stripInternal_) });

      case 'getAdmissions':
        return ok_({ admissions: sortByDateDesc_(readAllRows_('Admissions').filter(isPubliclyVisible_), 'releaseDate').map(stripInternal_) });

      case 'getAnnouncements':
        return ok_({ announcements: sortByDateDesc_(readAllRows_('Announcements').filter(isPubliclyVisible_), 'createdAt').map(stripInternal_) });

      case 'getVideos':
        return ok_({ videos: sortByDateDesc_(readAllRows_('Videos').filter(isPubliclyVisible_), 'createdAt').map(stripInternal_) });

      case 'getAdvertisements':
        return ok_({ advertisements: sortByDateDesc_(readAllRows_('Advertisements').filter(isPubliclyVisible_), 'createdAt').map(stripInternal_) });

      case 'getForms':
        var pubForms = readAllRows_('OfflineForms')
          .filter(isPubliclyVisible_)
          .sort(function (a, b) {
            var oa = Number(a.sortOrder) || 999;
            var ob = Number(b.sortOrder) || 999;
            if (oa !== ob) return oa - ob;
            return (new Date(b.updatedAt || b.createdAt || 0).getTime() || 0) - (new Date(a.updatedAt || a.createdAt || 0).getTime() || 0);
          })
          .map(stripInternal_);
        return ok_({ forms: pubForms });

      case 'getSettings':
        return ok_({ settings: getPublicSettings_() });

      case 'search':
        return ok_({ results: searchPublic_(params.q || '') });

      default:
        return fail_('Unknown GET action: ' + action, 'BAD_REQUEST');
    }
  } catch (err) {
    return fail_(err.message || String(err), err.code || 'SERVER_ERROR');
  }
}

/* ==================== HTTP POST (Public Forms + Admin API) ==================== */
function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = String(body.action || '').trim();
    var token = String(body.token || '').trim();
    var data = body.data || {};

    // -------- Public POST actions --------
    if (action === 'login') {
      return ok_(loginAdmin_(data.username || data.email, data.password));
    }

    if (action === 'submitContact') {
      var name = String(data.name || '').trim();
      var email = String(data.email || '').trim();
      var message = String(data.message || '').trim();
      if (!name || !email || !message) {
        return fail_('Name, email, and message are required.', 'VALIDATION');
      }
      if (email.indexOf('@') === -1 || email.indexOf('.') === -1) {
        return fail_('Please enter a valid email address.', 'VALIDATION');
      }
      var msg = upsertRow_('ContactMessages', 'id', {
        id: 'msg-' + Utilities.getUuid().slice(0, 8),
        name: name.slice(0, 120),
        email: email.slice(0, 160),
        phone: String(data.phone || '').trim().slice(0, 30),
        subject: String(data.subject || 'General Inquiry').trim().slice(0, 180),
        message: message.slice(0, 3000),
        status: 'New',
        createdAt: new Date().toISOString()
      });
      return ok_({ id: msg.id, submitted: true });
    }

    // -------- Protected Admin Actions (Token Required) --------
    var session = requireAdmin_(token);

    switch (action) {
      case 'logout':
        revokeSession_(token);
        logActivity_(session.username, 'LOGOUT', 'Admin', session.adminId, 'Signed out');
        return ok_({ loggedOut: true });

      case 'me':
        return ok_({
          user: {
            id: session.adminId,
            username: session.username,
            email: session.email,
            role: session.role,
            displayName: session.displayName
          }
        });

      case 'changePassword':
        return ok_(changeAdminPassword_(session, data.currentPassword, data.newPassword));

      case 'getDashboardStats':
        var allArticles = readAllRows_('Articles');
        var allJobs = readAllRows_('JobNotifications');
        var allResults = readAllRows_('Results');
        var allAdmits = readAllRows_('AdmitCards');
        var allCats = readAllRows_('Categories');
        var allMsgs = readAllRows_('ContactMessages');
        var logs = sortByDateDesc_(readAllRows_('ActivityLogs'), 'createdAt').slice(0, 12).map(stripInternal_);
        return ok_({
          stats: {
            totalArticles: allArticles.length,
            publishedArticles: allArticles.filter(function (a) { return String(a.status).toLowerCase() === 'published'; }).length,
            draftArticles: allArticles.filter(function (a) { return String(a.status).toLowerCase() === 'draft'; }).length,
            scheduledArticles: allArticles.filter(function (a) { return String(a.status).toLowerCase() === 'scheduled'; }).length,
            latestJobs: allJobs.length,
            results: allResults.length,
            admitCards: allAdmits.length,
            totalCategories: allCats.length,
            unreadMessages: allMsgs.filter(function (m) { return String(m.status).toLowerCase() === 'new'; }).length
          },
          recentActivity: logs
        });

      /* ---- Articles CRUD ---- */
      case 'listArticles':
        return ok_({ articles: sortByDateDesc_(readAllRows_('Articles'), 'updatedAt').map(stripInternal_) });

      case 'saveArticle':
        var artTitle = String(data.title || '').trim();
        if (!artTitle) return fail_('Article title is required.', 'VALIDATION');
        var artId = String(data.id || '').trim() || ('art-' + Utilities.getUuid().slice(0, 8));
        var artSlug = makeUniqueSlug_('Articles', data.slug || artTitle, artId);
        var artNow = new Date().toISOString();
        var artStatus = String(data.status || 'Draft');
        if (['Draft', 'Published', 'Scheduled'].indexOf(artStatus) === -1) artStatus = 'Draft';
        var artRecord = upsertRow_('Articles', 'id', {
          id: artId,
          title: artTitle,
          slug: artSlug,
          categorySlug: String(data.categorySlug || 'education-news').trim(),
          shortDescription: String(data.shortDescription || '').trim(),
          contentHtml: String(data.contentHtml || ''),
          featuredImage: sanitizePublicUrl_(data.featuredImage),
          youtubeUrl: sanitizePublicUrl_(data.youtubeUrl),
          seoTitle: String(data.seoTitle || artTitle).trim(),
          metaDescription: String(data.metaDescription || data.shortDescription || '').trim(),
          keywords: String(data.keywords || '').trim(),
          tags: String(data.tags || '').trim(),
          importantLinks: String(data.importantLinks || '[]'),
          isFeatured: parseBool_(data.isFeatured),
          isBreaking: parseBool_(data.isBreaking),
          author: String(data.author || session.displayName || 'Digital Suchna'),
          status: artStatus,
          scheduledAt: String(data.scheduledAt || '').trim(),
          publishedAt: data.publishedAt || (artStatus === 'Published' ? artNow : ''),
          updatedAt: artNow
        });
        logActivity_(session.username, data.id ? 'UPDATE_ARTICLE' : 'CREATE_ARTICLE', 'Article', artId, artTitle);
        return ok_({ article: stripInternal_(artRecord) });

      case 'updateArticleStatus':
        var stId = String(data.id || '').trim();
        var newSt = String(data.status || 'Draft');
        if (!stId) return fail_('Article ID required.', 'VALIDATION');
        if (['Draft', 'Published', 'Scheduled'].indexOf(newSt) === -1) return fail_('Invalid status.', 'VALIDATION');
        var patch = { id: stId, status: newSt, updatedAt: new Date().toISOString() };
        if (newSt === 'Published') patch.publishedAt = new Date().toISOString();
        var updatedArt = upsertRow_('Articles', 'id', patch);
        logActivity_(session.username, 'STATUS_ARTICLE', 'Article', stId, 'Set to ' + newSt);
        return ok_({ article: stripInternal_(updatedArt) });

      case 'deleteArticle':
        var delArtId = String(data.id || '').trim();
        if (!delArtId) return fail_('Article ID required.', 'VALIDATION');
        var deleted = deleteRowById_('Articles', 'id', delArtId);
        if (deleted) logActivity_(session.username, 'DELETE_ARTICLE', 'Article', delArtId, 'Deleted article');
        return ok_({ deleted: deleted });

      /* ---- Categories CRUD ---- */
      case 'listCategories':
        var allC = readAllRows_('Categories').sort(function (a, b) {
          return (Number(a.sortOrder) || 99) - (Number(b.sortOrder) || 99);
        });
        return ok_({ categories: allC.map(stripInternal_) });

      case 'saveCategory':
        var catName = String(data.name || '').trim();
        if (!catName) return fail_('Category name is required.', 'VALIDATION');
        var catId = String(data.id || '').trim() || ('cat-' + Utilities.getUuid().slice(0, 8));
        var catSlug = makeUniqueSlug_('Categories', data.slug || catName, catId);
        var catNow = new Date().toISOString();
        var catRec = upsertRow_('Categories', 'id', {
          id: catId,
          name: catName,
          slug: catSlug,
          pageUrl: String(data.pageUrl || '').trim(),
          icon: String(data.icon || 'fa-folder').trim(),
          description: String(data.description || '').trim(),
          showInNav: parseBool_(data.showInNav),
          showOnHome: parseBool_(data.showOnHome),
          sortOrder: Number(data.sortOrder) || 50,
          status: String(data.status || 'Active'),
          createdAt: data.createdAt || catNow,
          updatedAt: catNow
        });
        logActivity_(session.username, data.id ? 'UPDATE_CATEGORY' : 'CREATE_CATEGORY', 'Category', catId, catName);
        return ok_({ category: stripInternal_(catRec) });

      case 'deleteCategory':
        var delCatId = String(data.id || '').trim();
        if (!delCatId) return fail_('Category ID required.', 'VALIDATION');
        var delCat = deleteRowById_('Categories', 'id', delCatId);
        if (delCat) logActivity_(session.username, 'DELETE_CATEGORY', 'Category', delCatId, 'Deleted category');
        return ok_({ deleted: delCat });

      /* ---- Job Notifications CRUD ---- */
      case 'listJobs':
        return ok_({ jobs: sortByDateDesc_(readAllRows_('JobNotifications'), 'updatedAt').map(stripInternal_) });

      case 'saveJob':
        var orgName = String(data.organizationName || '').trim();
        var recName = String(data.recruitmentName || data.postName || '').trim();
        if (!orgName || !recName) return fail_('Organization Name and Recruitment Name are required.', 'VALIDATION');
        var jobId = String(data.id || '').trim() || ('job-' + Utilities.getUuid().slice(0, 8));
        var jobSlug = makeUniqueSlug_('JobNotifications', data.slug || recName, jobId);
        var jobNow = new Date().toISOString();
        var jobStatus = ['Draft', 'Published'].indexOf(data.status) !== -1 ? data.status : 'Published';
        var jobScope = String(data.jobScope || 'Central').trim();
        if (['Central', 'State'].indexOf(jobScope) === -1) jobScope = 'Central';
        var jobState = String(data.state || (jobScope === 'Central' ? 'All India' : '')).trim();
        var jobRec = upsertRow_('JobNotifications', 'id', {
          id: jobId,
          slug: jobSlug,
          organizationName: orgName,
          recruitmentName: recName,
          postName: String(data.postName || recName).trim(),
          jobScope: jobScope,
          state: jobState,
          totalVacancies: String(data.totalVacancies || '').trim(),
          qualification: String(data.qualification || '').trim(),
          applicationStartDate: String(data.applicationStartDate || '').trim(),
          applicationLastDate: String(data.applicationLastDate || '').trim(),
          applicationFee: String(data.applicationFee || '').trim(),
          ageLimit: String(data.ageLimit || '').trim(),
          selectionProcess: String(data.selectionProcess || '').trim(),
          salary: String(data.salary || '').trim(),
          importantDates: String(data.importantDates || '').trim(),
          vacancyDetails: String(data.vacancyDetails || '').trim(),
          howToApply: String(data.howToApply || '').trim(),
          requiredDocuments: String(data.requiredDocuments || '').trim(),
          notificationPdfUrl: sanitizePublicUrl_(data.notificationPdfUrl),
          applyOnlineUrl: sanitizePublicUrl_(data.applyOnlineUrl),
          officialWebsiteUrl: sanitizePublicUrl_(data.officialWebsiteUrl),
          importantInstructions: String(data.importantInstructions || '').trim(),
          categorySlug: String(data.categorySlug || 'latest-jobs').trim(),
          isFeatured: parseBool_(data.isFeatured),
          isBreaking: parseBool_(data.isBreaking),
          status: jobStatus,
          publishedAt: data.publishedAt || (jobStatus === 'Published' ? jobNow : ''),
          updatedAt: jobNow
        });
        logActivity_(session.username, data.id ? 'UPDATE_JOB' : 'CREATE_JOB', 'JobNotification', jobId, recName);
        return ok_({ job: stripInternal_(jobRec) });

      case 'deleteJob':
        var delJobId = String(data.id || '').trim();
        if (!delJobId) return fail_('Job ID required.', 'VALIDATION');
        var delJob = deleteRowById_('JobNotifications', 'id', delJobId);
        if (delJob) logActivity_(session.username, 'DELETE_JOB', 'JobNotification', delJobId, 'Deleted job notification');
        return ok_({ deleted: delJob });

      /* ---- E - Service / Offline Forms CRUD ---- */
      case 'listForms':
        var allForms = readAllRows_('OfflineForms').sort(function (a, b) {
          var oa = Number(a.sortOrder) || 999;
          var ob = Number(b.sortOrder) || 999;
          if (oa !== ob) return oa - ob;
          return (new Date(b.updatedAt || b.createdAt || 0).getTime() || 0) - (new Date(a.updatedAt || a.createdAt || 0).getTime() || 0);
        });
        return ok_({ forms: allForms.map(stripInternal_) });

      case 'saveForm':
        var formName = String(data.formName || '').trim();
        var rawFormUrl = String(data.formUrl || '').trim();
        var safeFormUrl = sanitizePublicUrl_(rawFormUrl);
        if (!formName) return fail_('Form name is required.', 'VALIDATION');
        if (!safeFormUrl) return fail_('Please enter a valid public https:// form link (e.g. Google Drive link).', 'VALIDATION');
        var showView = parseBool_(data.showView);
        var showDownload = parseBool_(data.showDownload);
        if (!showView && !showDownload) {
          return fail_('Enable at least one button (View Form or Download Form).', 'VALIDATION');
        }
        var formId = String(data.id || '').trim() || ('frm-' + Utilities.getUuid().slice(0, 8));
        var formNow = new Date().toISOString();
        var formStatus = ['Draft', 'Published'].indexOf(data.status) !== -1 ? data.status : 'Published';
        var formRec = upsertRow_('OfflineForms', 'id', {
          id: formId,
          formName: formName,
          description: String(data.description || '').trim(),
          formUrl: safeFormUrl,
          showView: showView,
          showDownload: showDownload,
          sortOrder: Number(data.sortOrder) || 1,
          status: formStatus,
          createdAt: data.createdAt || formNow,
          updatedAt: formNow
        });
        logActivity_(session.username, data.id ? 'UPDATE_FORM' : 'CREATE_FORM', 'OfflineForm', formId, formName);
        return ok_({ form: stripInternal_(formRec) });

      case 'deleteForm':
        var delFormId = String(data.id || '').trim();
        if (!delFormId) return fail_('Form ID required.', 'VALIDATION');
        var delForm = deleteRowById_('OfflineForms', 'id', delFormId);
        if (delForm) logActivity_(session.username, 'DELETE_FORM', 'OfflineForm', delFormId, 'Deleted offline form');
        return ok_({ deleted: delForm });

      /* ---- Simple Notification Modules (Results, AdmitCards, AnswerKeys, Admissions, Announcements) ---- */
      case 'listSimpleItems':
        var sSheet = validateSimpleSheet_(data.sheet);
        return ok_({ items: sortByDateDesc_(readAllRows_(sSheet), 'updatedAt').map(stripInternal_) });

      case 'saveSimpleItem':
        var saveSheet = validateSimpleSheet_(data.sheet);
        var itemTitle = String(data.title || '').trim();
        if (!itemTitle) return fail_('Title is required.', 'VALIDATION');
        var itemId = String(data.id || '').trim() || (saveSheet.slice(0, 3).toLowerCase() + '-' + Utilities.getUuid().slice(0, 8));
        var sNow = new Date().toISOString();
        var itemPayload = {
          id: itemId,
          title: itemTitle,
          status: ['Draft', 'Published'].indexOf(data.status) !== -1 ? data.status : 'Published',
          updatedAt: sNow
        };
        if (saveSheet === 'Announcements') {
          itemPayload.linkUrl = sanitizePublicUrl_(data.linkUrl) || String(data.linkUrl || '').trim();
          itemPayload.priority = String(data.priority || 'Normal');
          itemPayload.createdAt = data.createdAt || sNow;
        } else if (saveSheet === 'Videos') {
          itemPayload.youtubeUrl = sanitizePublicUrl_(data.youtubeUrl);
          itemPayload.category = String(data.category || 'Updates').trim();
          itemPayload.description = String(data.description || '').trim();
          itemPayload.createdAt = data.createdAt || sNow;
        } else if (saveSheet === 'Advertisements') {
          var adType = String(data.adType || 'Custom Banner').trim();
          if (['Custom Banner', 'Embed Code'].indexOf(adType) === -1) adType = 'Custom Banner';
          itemPayload.adType = adType;
          itemPayload.imageUrl = sanitizePublicUrl_(data.imageUrl);
          itemPayload.linkUrl = sanitizePublicUrl_(data.linkUrl);
          itemPayload.embedCode = String(data.embedCode || '');
          itemPayload.placement = String(data.placement || 'Home - Top (Below Hero)').trim();
          itemPayload.targetCategory = String(data.targetCategory || 'all').trim();
          itemPayload.buttonText = String(data.buttonText || 'Learn More').trim();
          itemPayload.description = String(data.description || '').trim();
          itemPayload.startDate = String(data.startDate || '').trim();
          itemPayload.endDate = String(data.endDate || '').trim();
          itemPayload.createdAt = data.createdAt || sNow;
        } else {
          itemPayload.organization = String(data.organization || '').trim();
          itemPayload.officialUrl = sanitizePublicUrl_(data.officialUrl);
          itemPayload.notes = String(data.notes || '').trim();
          itemPayload.createdAt = data.createdAt || sNow;
          if (saveSheet === 'Results') {
            itemPayload.examDate = String(data.examDate || '').trim();
            itemPayload.resultDate = String(data.resultDate || sNow.slice(0, 10)).trim();
          } else if (saveSheet === 'AdmitCards') {
            itemPayload.examDate = String(data.examDate || '').trim();
            itemPayload.releaseDate = String(data.releaseDate || sNow.slice(0, 10)).trim();
          } else if (saveSheet === 'AnswerKeys') {
            itemPayload.objectionLastDate = String(data.objectionLastDate || '').trim();
            itemPayload.releaseDate = String(data.releaseDate || sNow.slice(0, 10)).trim();
          } else if (saveSheet === 'Admissions') {
            itemPayload.lastDate = String(data.lastDate || '').trim();
            itemPayload.releaseDate = String(data.releaseDate || sNow.slice(0, 10)).trim();
          }
        }
        var savedItem = upsertRow_(saveSheet, 'id', itemPayload);
        logActivity_(session.username, data.id ? 'UPDATE_' + saveSheet.toUpperCase() : 'CREATE_' + saveSheet.toUpperCase(), saveSheet, itemId, itemTitle);
        return ok_({ item: stripInternal_(savedItem) });

      case 'deleteSimpleItem':
        var delSheet = validateSimpleSheet_(data.sheet);
        var delItemId = String(data.id || '').trim();
        if (!delItemId) return fail_('Item ID required.', 'VALIDATION');
        var delSimple = deleteRowById_(delSheet, 'id', delItemId);
        if (delSimple) logActivity_(session.username, 'DELETE_' + delSheet.toUpperCase(), delSheet, delItemId, 'Deleted item');
        return ok_({ deleted: delSimple });

      /* ---- Contact Messages ---- */
      case 'listContactMessages':
        return ok_({ messages: sortByDateDesc_(readAllRows_('ContactMessages'), 'createdAt').map(stripInternal_) });

      case 'updateContactStatus':
        var mId = String(data.id || '').trim();
        var mStatus = String(data.status || 'Read');
        if (!mId) return fail_('Message ID required.', 'VALIDATION');
        var mRec = upsertRow_('ContactMessages', 'id', { id: mId, status: mStatus });
        return ok_({ message: stripInternal_(mRec) });

      case 'deleteContactMessage':
        var dmId = String(data.id || '').trim();
        return ok_({ deleted: deleteRowById_('ContactMessages', 'id', dmId) });

      /* ---- Site Settings ---- */
      case 'getAdminSettings':
        return ok_({ settings: getSettingsMap_() });

      case 'saveSettings':
        var savedSettings = saveSettingsMap_(data.settings || {});
        logActivity_(session.username, 'UPDATE_SETTINGS', 'SiteSettings', 'global', 'Updated website settings');
        return ok_({ settings: savedSettings });

      /* ---- Activity Logs ---- */
      case 'listActivityLogs':
        return ok_({ logs: sortByDateDesc_(readAllRows_('ActivityLogs'), 'createdAt').slice(0, 100).map(stripInternal_) });

      /* ---- Google Drive File Upload (Optional Featured Image / PDF) ---- */
      case 'uploadFile':
        return ok_(uploadToDrive_(data, session));

      /* ---- Dynamic XML Sitemap Generator ---- */
      case 'exportSitemapXml':
        return ok_({ xml: buildSitemapXml_() });

      default:
        return fail_('Unknown POST action: ' + action, 'BAD_REQUEST');
    }
  } catch (err) {
    return fail_(err.message || String(err), err.code || 'SERVER_ERROR');
  }
}

function validateSimpleSheet_(name) {
  var allowed = ['Results', 'AdmitCards', 'AnswerKeys', 'Admissions', 'Announcements', 'Videos', 'Advertisements'];
  var clean = String(name || '').trim();
  if (allowed.indexOf(clean) === -1) {
    throw new Error('Invalid module sheet: ' + clean);
  }
  return clean;
}

function uploadToDrive_(data, session) {
  var fileName = String(data.fileName || '').replace(/[^\w.\-]/g, '_');
  var mimeType = String(data.mimeType || 'application/octet-stream');
  var base64Data = String(data.base64Data || '');
  var allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
  if (allowedMimes.indexOf(mimeType) === -1) {
    throw new Error('Only JPG, PNG, WebP, GIF images and PDF files are allowed.');
  }
  if (!base64Data) throw new Error('Missing file data.');
  if (base64Data.length > 7 * 1024 * 1024) {
    throw new Error('File exceeds maximum allowed size (~5 MB).');
  }

  var settings = getSettingsMap_();
  var folderId = settings.driveFolderId || PropertiesService.getScriptProperties().getProperty('DRIVE_FOLDER_ID');
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();

  var bytes = Utilities.base64Decode(base64Data);
  var blob = Utilities.newBlob(bytes, mimeType, Date.now() + '-' + (fileName || 'upload'));
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  var directUrl = mimeType.indexOf('image/') === 0
    ? 'https://lh3.googleusercontent.com/d/' + fileId
    : 'https://drive.google.com/file/d/' + fileId + '/view';

  logActivity_(session.username, 'UPLOAD_FILE', 'Drive', fileId, file.getName());
  return { fileId: fileId, url: directUrl, viewUrl: file.getUrl(), name: file.getName() };
}

function buildSitemapXml_() {
  var base = 'https://digitalsuchna.com';
  var staticPaths = [
    '/', '/jobs/', '/results/', '/admit-cards/', '/answer-keys/',
    '/admissions/', '/syllabus/', '/schemes/', '/news/', '/e-service-form/',
    '/about.html', '/contact.html', '/privacy-policy.html',
    '/disclaimer.html', '/terms.html'
  ];
  var today = new Date().toISOString().slice(0, 10);
  var urls = [];
  staticPaths.forEach(function (p) {
    urls.push({ loc: base + p, lastmod: today, priority: p === '/' ? '1.0' : '0.8' });
  });
  readAllRows_('Articles').filter(isPubliclyVisible_).forEach(function (a) {
    urls.push({
      loc: base + '/' + a.slug + '/',
      lastmod: String(a.updatedAt || a.publishedAt || today).slice(0, 10),
      priority: '0.7'
    });
  });
  readAllRows_('JobNotifications').filter(isPubliclyVisible_).forEach(function (j) {
    urls.push({
      loc: base + '/' + j.slug + '/',
      lastmod: String(j.updatedAt || j.publishedAt || today).slice(0, 10),
      priority: '0.8'
    });
  });

  function xmlEsc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  var body = urls.map(function (u) {
    return '  <url>\n    <loc>' + xmlEsc(u.loc) + '</loc>\n    <lastmod>' + xmlEsc(u.lastmod) + '</lastmod>\n    <priority>' + u.priority + '</priority>\n  </url>';
  }).join('\n');

  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n';
}


// ==================== Setup.gs ====================
/**
 * Digital Suchna - One-Time Setup & Initial Admin Provisioning
 * ---------------------------------------------------------------------------
 * Run these functions directly inside the Google Apps Script editor:
 * 1. initializeDatabase()     -> Creates all 13 worksheets, headers, initial
 *                                categories, and default site settings.
 * 2. createInitialAdmin()     -> Reads ADMIN_USERNAME, ADMIN_EMAIL,
 *                                ADMIN_PASSWORD, ADMIN_DISPLAY_NAME from
 *                                Script Properties (Project Settings -> Script
 *                                Properties) and creates the first admin safely
 *                                with a random salt + iterated SHA-256 hash.
 *
 * SECURITY: Never hardcode your real password inside this file!
 */

function initializeDatabase() {
  var sheetNames = Object.keys(DS_SHEETS);
  sheetNames.forEach(function (name) {
    getOrCreateSheet_(name);
  });

  // Seed default categories only if Categories sheet is empty
  if (readAllRows_('Categories').length === 0) {
    var now = new Date().toISOString();
    var initialCategories = [
      { id: 'cat-latest-jobs', name: 'Latest Jobs', slug: 'latest-jobs', pageUrl: 'jobs/', icon: 'fa-briefcase', description: 'Recent government recruitment notifications & vacancies.', showInNav: true, showOnHome: true, sortOrder: 1 },
      { id: 'cat-govt-jobs', name: 'Government Jobs', slug: 'government-jobs', pageUrl: 'jobs/', icon: 'fa-building-columns', description: 'State & central public sector job notifications.', showInNav: false, showOnHome: false, sortOrder: 2 },
      { id: 'cat-rajasthan-jobs', name: 'Rajasthan Jobs', slug: 'rajasthan-jobs', pageUrl: 'jobs/?filter=rajasthan', icon: 'fa-location-dot', description: 'Rajasthan state recruitment updates and notices.', showInNav: false, showOnHome: false, sortOrder: 3 },
      { id: 'cat-central-jobs', name: 'Central Government Jobs', slug: 'central-government-jobs', pageUrl: 'jobs/?filter=central', icon: 'fa-landmark', description: 'SSC, Railway, Banking & UPSC updates.', showInNav: false, showOnHome: false, sortOrder: 4 },
      { id: 'cat-results', name: 'Results', slug: 'results', pageUrl: 'results/', icon: 'fa-square-poll-vertical', description: 'Examination results, merit lists and scorecards.', showInNav: true, showOnHome: true, sortOrder: 5 },
      { id: 'cat-admit-cards', name: 'Admit Cards', slug: 'admit-cards', pageUrl: 'admit-cards/', icon: 'fa-id-card', description: 'Hall tickets, exam city slips and call letters.', showInNav: true, showOnHome: true, sortOrder: 6 },
      { id: 'cat-answer-keys', name: 'Answer Keys', slug: 'answer-keys', pageUrl: 'answer-keys/', icon: 'fa-key', description: 'Provisional and final answer keys with objection dates.', showInNav: true, showOnHome: true, sortOrder: 7 },
      { id: 'cat-admissions', name: 'Admissions', slug: 'admissions', pageUrl: 'admissions/', icon: 'fa-graduation-cap', description: 'University, college, school & entrance admissions.', showInNav: true, showOnHome: true, sortOrder: 8 },
      { id: 'cat-syllabus', name: 'Syllabus', slug: 'syllabus', pageUrl: 'syllabus/', icon: 'fa-book-open', description: 'Exam patterns, subject-wise syllabus & guides.', showInNav: true, showOnHome: true, sortOrder: 9 },
      { id: 'cat-schemes', name: 'Government Schemes', slug: 'government-schemes', pageUrl: 'schemes/', icon: 'fa-hand-holding-heart', description: 'Welfare yojanas, scholarships & citizen services.', showInNav: true, showOnHome: true, sortOrder: 10 },
      { id: 'cat-news', name: 'Education News', slug: 'education-news', pageUrl: 'news/', icon: 'fa-newspaper', description: 'Board updates, exam calendars & important notices.', showInNav: false, showOnHome: true, sortOrder: 11 },
      { id: 'cat-notifications', name: 'Important Notifications', slug: 'important-notifications', pageUrl: 'news/', icon: 'fa-bell', description: 'Urgent circulars, corrigendums & date extensions.', showInNav: false, showOnHome: false, sortOrder: 12 }
    ];
    initialCategories.forEach(function (c) {
      c.status = 'Active';
      c.createdAt = now;
      c.updatedAt = now;
      upsertRow_('Categories', 'id', c);
    });
  }

  // Seed default SiteSettings only if empty
  if (readAllRows_('SiteSettings').length === 0) {
    saveSettingsMap_({
      siteName: 'Digital Suchna',
      siteTagline: 'Government Jobs, Results, Admit Cards & Education Updates',
      siteUrl: 'https://digitalsuchna.com',
      logoUrl: 'assets/logo/logo.webp',
      faviconUrl: 'assets/logo/logo.webp',
      contactPhone: '9772395237',
      contactEmail: 'Jmdemitra2022@gmail.com',
      footerAbout: 'Digital Suchna (digitalsuchna.com) is an independent informational portal sharing structured updates on government jobs, exam results, admit cards, answer keys, admissions, syllabus, and public welfare schemes.',
      homepageAnnouncement: 'Welcome to Digital Suchna! Always verify recruitment dates and fees on official government portals.',
      seoDefaultTitle: 'Digital Suchna – Government Jobs, Results, Admit Cards & Education Updates',
      seoDefaultDescription: 'Latest updates on Indian Government Jobs, Rajasthan & Central Recruitments, Results, Admit Cards, Answer Keys, Admissions, Syllabus, and Government Schemes.',
      adsEnabled: 'false'
    });
  }

  Logger.log('Digital Suchna database initialized successfully with ' + sheetNames.length + ' worksheets.');
}

/**
 * Set these Script Properties first in Project Settings -> Script Properties:
 *   ADMIN_USERNAME      (e.g., admin)
 *   ADMIN_EMAIL         (e.g., Jmdemitra2022@gmail.com)
 *   ADMIN_PASSWORD      (strong password, min 8 chars)
 *   ADMIN_DISPLAY_NAME  (optional, e.g., Digital Suchna Admin)
 *
 * After running this function once, DELETE ADMIN_PASSWORD from Script Properties.
 */
function createInitialAdmin() {
  var props = PropertiesService.getScriptProperties();
  var username = String(props.getProperty('ADMIN_USERNAME') || '').trim();
  var email = String(props.getProperty('ADMIN_EMAIL') || '').trim();
  var password = String(props.getProperty('ADMIN_PASSWORD') || '');
  var displayName = String(props.getProperty('ADMIN_DISPLAY_NAME') || 'Administrator').trim();

  if (!username || !email || password.length < 8) {
    throw new Error('Set ADMIN_USERNAME, ADMIN_EMAIL, and ADMIN_PASSWORD (min 8 chars) in Script Properties before running createInitialAdmin().');
  }

  var existing = readAllRows_('Admins');
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].username).toLowerCase() === username.toLowerCase() ||
        String(existing[i].email).toLowerCase() === email.toLowerCase()) {
      throw new Error('An admin with that username or email already exists.');
    }
  }

  var salt = Utilities.getUuid().replace(/-/g, '');
  var passwordHash = hashPassword_(password, salt);
  var now = new Date().toISOString();

  var admin = upsertRow_('Admins', 'id', {
    id: 'adm-' + Utilities.getUuid().slice(0, 8),
    username: username,
    email: email,
    passwordHash: passwordHash,
    salt: salt,
    role: 'superadmin',
    displayName: displayName,
    status: 'Active',
    lastLogin: '',
    createdAt: now
  });

  // Remove plaintext password from Script Properties automatically
  props.deleteProperty('ADMIN_PASSWORD');

  logActivity_(username, 'CREATE_ADMIN', 'Admin', admin.id, 'Initial admin created via Setup.gs');
  Logger.log('Admin account "' + username + '" created successfully. ADMIN_PASSWORD property has been cleared.');
}

/**
 * Optional one-click helper: inserts the full Railway RRB Group D guide as a
 * real, editable article in the Articles worksheet (so it shows up inside
 * Admin Panel -> All Articles and can be edited anytime).
 */
function seedRailwayBlog() {
  var existing = readAllRows_('Articles').filter(function (a) {
    return String(a.slug) === 'railway-group-d-recruitment';
  });
  if (existing.length) {
    Logger.log('Article "railway-group-d-recruitment" already exists in Articles sheet.');
    return;
  }
  var now = new Date().toISOString();
  upsertRow_('Articles', 'id', {
    id: 'art-rrb-group-d',
    title: 'Railway RRB Group D (Level-1) Recruitment Guide: Vacancies, Eligibility, Exam Pattern, PET, Salary & FAQs',
    slug: 'railway-group-d-recruitment',
    categorySlug: 'latest-jobs',
    shortDescription: 'Complete guide to Indian Railways RRB Group D (Level-1) recruitment covering CEN 08/2024 (32,438 posts), CEN 09/2025 (22,195 posts), upcoming 35,600 approved posts update, eligibility, CBT exam pattern, PET standards, salary, and FAQs.',
    contentHtml: '<h2>1. Vacancy Overview &amp; Recent CEN Cycles</h2><table><thead><tr><th>Notification / Cycle</th><th>Total Vacancies</th><th>Application Window</th><th>Status</th></tr></thead><tbody><tr><td><strong>CEN 08/2024</strong></td><td>32,438 Posts</td><td>23 Jan 2025 – 22 Feb 2025</td><td>Previous cycle (closed)</td></tr><tr><td><strong>CEN 09/2025</strong></td><td>22,195 Posts</td><td>31 Jan 2026 – 09 Mar 2026</td><td>Recent cycle</td></tr><tr><td><strong>Upcoming Cycle (Reported Approval)</strong></td><td>35,600 Posts (15 categories)</td><td>To be announced via official CEN</td><td>Check rrb.indianrailways.gov.in</td></tr></tbody></table><h2>2. Educational Qualification &amp; Age Limit</h2><ul><li><strong>Qualification:</strong> Class 10th pass from a recognized board OR ITI (NCVT/SCVT) OR NAC granted by NCVT.</li><li><strong>Age Limit:</strong> 18–33 years (General/UR), +3 yrs OBC-NCL, +5 yrs SC/ST (verify cutoff date in official CEN).</li></ul><h2>3. Application Fee &amp; Refund</h2><ul><li><strong>UR / OBC / EWS:</strong> ₹500 (₹400 refunded after appearing in CBT, minus bank charges).</li><li><strong>SC / ST / Female / PwBD / Ex-SM / Minorities:</strong> ₹250 (refunded after appearing in CBT).</li></ul><h2>4. Selection Process &amp; CBT Exam Pattern</h2><p>Stages: <strong>1. Single-Stage CBT &rarr; 2. PET &rarr; 3. Document Verification &rarr; 4. Medical Exam</strong>.</p><p><img src="https://digitalsuchna.com/assets/images/rrb-group-d-process.jpg" alt="RRB Group D Selection Process"></p><table><thead><tr><th>Subject</th><th>Questions</th><th>Marks</th><th>Duration</th></tr></thead><tbody><tr><td>General Science</td><td>25</td><td>25</td><td>90 Minutes (1/3rd negative marking)</td></tr><tr><td>Mathematics</td><td>25</td><td>25</td><td>—</td></tr><tr><td>General Intelligence &amp; Reasoning</td><td>30</td><td>30</td><td>—</td></tr><tr><td>General Awareness &amp; Current Affairs</td><td>20</td><td>20</td><td>—</td></tr></tbody></table><h2>5. Physical Efficiency Test (PET)</h2><ul><li><strong>Male:</strong> Lift 35 kg for 100 m in 2 min; Run 1,000 m in 4 min 15 sec.</li><li><strong>Female:</strong> Lift 20 kg for 100 m in 2 min; Run 1,000 m in 5 min 40 sec.</li></ul><h2>6. Salary (7th CPC Level-1)</h2><p>Initial basic pay: <strong>₹18,000/month</strong> + DA, HRA, TA, and applicable allowances.</p><h2>7. Frequently Asked Questions</h2><details class="faq-item"><summary>What is the minimum qualification for RRB Group D?</summary><div class="faq-answer">Class 10th pass OR ITI / NAC certificate. Always check the official CEN PDF.</div></details><details class="faq-item"><summary>Is there negative marking in the CBT exam?</summary><div class="faq-answer">Yes, 1/3rd mark is deducted for each incorrect answer.</div></details><div class="info-box" lang="hi"><strong>हिन्दी सारांश:</strong> रेलवे भर्ती बोर्ड (RRB) लेवल-1 (ग्रुप डी) भर्ती के लिए किसी भी आवेदन से पहले आधिकारिक वेबसाइट (rrb.indianrailways.gov.in) पर नवीनतम अधिसूचना की पुष्टि अवश्य करें।</div>',
    featuredImage: 'https://digitalsuchna.com/assets/images/rrb-group-d-banner.svg',
    youtubeUrl: '',
    seoTitle: 'Railway RRB Group D Recruitment Guide: Vacancy, Eligibility, PET, Salary & FAQ | Digital Suchna',
    metaDescription: 'Complete Railway RRB Group D (Level-1) guide covering CEN 08/2024, CEN 09/2025, upcoming 35,600 approved posts, eligibility, CBT pattern, PET, salary & FAQs.',
    keywords: 'RRB Group D, Railway Group D vacancy, CEN 08/2024, CEN 09/2025, Digital Suchna',
    tags: 'Railway, Group D, Central Govt, Level-1',
    importantLinks: JSON.stringify([
      { label: 'Official Indian Railways RRB Portal', url: 'https://rrb.indianrailways.gov.in' },
      { label: 'National Portal of India', url: 'https://www.india.gov.in/' }
    ]),
    isFeatured: true,
    isBreaking: true,
    author: 'Digital Suchna Editorial',
    status: 'Published',
    scheduledAt: '',
    publishedAt: now,
    updatedAt: now
  });
  Logger.log('Seeded editable Railway RRB Group D blog into Articles sheet.');
}
