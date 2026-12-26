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
