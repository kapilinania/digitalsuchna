/**
 * Digital Suchna - Comprehensive Backend Unit & Integration Test Suite
 * Executes the real Google Apps Script files (Database.gs, Auth.gs, Code.gs, Setup.gs)
 * against an in-memory Apps Script runtime shim in Node.js.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function createMockGasEnv() {
  const sheets = new Map();
  const props = new Map();
  const cache = new Map();
  const logs = [];

  class MockRange {
    constructor(sheet, r, c, numR, numC) {
      this.sheet = sheet; this.r = r; this.c = c; this.numR = numR; this.numC = numC;
    }
    getValues() {
      const out = [];
      for (let i = 0; i < this.numR; i++) {
        const row = this.sheet.rows[this.r - 1 + i] || [];
        const slice = [];
        for (let j = 0; j < this.numC; j++) {
          slice.push(row[this.c - 1 + j] ?? '');
        }
        out.push(slice);
      }
      return out;
    }
    setValues(values) {
      for (let i = 0; i < values.length; i++) {
        const ri = this.r - 1 + i;
        while (this.sheet.rows.length <= ri) this.sheet.rows.push([]);
        for (let j = 0; j < values[i].length; j++) {
          this.sheet.rows[ri][this.c - 1 + j] = values[i][j];
        }
      }
    }
  }

  class MockSheet {
    constructor(name) { this.name = name; this.rows = []; this.frozenRows = 0; }
    getLastRow() { return this.rows.length; }
    setFrozenRows(n) { this.frozenRows = n; }
    getRange(r, c, numR = 1, numC = 1) { return new MockRange(this, r, c, numR, numC); }
    appendRow(arr) { this.rows.push(arr.slice()); }
    deleteRow(rowNum) { this.rows.splice(rowNum - 1, 1); }
  }

  const ss = {
    getSheetByName: (name) => sheets.get(name) || null,
    insertSheet: (name) => { const s = new MockSheet(name); sheets.set(name, s); return s; }
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    isNaN,
    encodeURIComponent,
    SpreadsheetApp: {
      openById: () => ss,
      getActiveSpreadsheet: () => ss
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => props.set(k, String(v)),
        deleteProperty: (k) => props.delete(k)
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => cache.set(k, String(v)),
        remove: (k) => cache.delete(k)
      })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({
        _text: text,
        setMimeType() { return this; },
        getContent() { return this._text; }
      })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, str) => {
        const buf = crypto.createHash('sha256').update(String(str), 'utf8').digest();
        return Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
      },
      base64Decode: (b64) => Buffer.from(b64, 'base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name })
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFolderById: () => ({ createFile: (blob) => ({ getId: () => 'drv123', getName: () => blob.name, getUrl: () => 'https://drive.google.com/file/d/drv123/view', setSharing() {} }) }),
      getRootFolder: () => ({ createFile: (blob) => ({ getId: () => 'drv123', getName: () => blob.name, getUrl: () => 'https://drive.google.com/file/d/drv123/view', setSharing() {} }) })
    },
    Logger: { log: (msg) => logs.push(msg) }
  };

  vm.createContext(sandbox);
  const gasDir = path.join(process.cwd(), 'google-apps-script');
  for (const file of ['Database.gs', 'Auth.gs', 'Code.gs', 'Setup.gs']) {
    const code = fs.readFileSync(path.join(gasDir, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  }

  const get = (params) => JSON.parse(sandbox.doGet({ parameter: params }).getContent());
  const post = (body) => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());

  return { sandbox, sheets, props, cache, get, post };
}

function runTests() {
  let passed = 0;
  const check = (name, fn) => {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  };

  const env = createMockGasEnv();

  check('initializeDatabase creates all 15 worksheets, 12 categories, and default settings', () => {
    env.sandbox.initializeDatabase();
    assert.equal(env.sheets.size, 15);
    assert.equal(env.get({ action: 'getCategories' }).data.categories.length, 12);
    assert.equal(env.get({ action: 'getSettings' }).data.settings.siteName, 'Digital Suchna');
  });

  check('createInitialAdmin hashes password and clears plaintext Script Property', () => {
    env.props.set('ADMIN_USERNAME', 'owner');
    env.props.set('ADMIN_EMAIL', 'Jmdemitra2022@gmail.com');
    env.props.set('ADMIN_PASSWORD', 'StrongPass#2026');
    env.sandbox.createInitialAdmin();
    assert.equal(env.props.get('ADMIN_PASSWORD'), undefined);
    const adminRow = env.sheets.get('Admins').rows[1];
    assert.ok(!adminRow.includes('StrongPass#2026'), 'Plaintext password must never be stored in Admins sheet');
  });

  check('public visitors cannot access protected admin APIs', () => {
    for (const action of ['listArticles', 'saveArticle', 'deleteArticle', 'getAdminSettings', 'saveSettings', 'listContactMessages']) {
      const res = env.post({ action, data: {} });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'UNAUTHORIZED');
    }
  });

  check('ping & public getBootstrap succeed and never leak driveFolderId', () => {
    assert.equal(env.get({ action: 'ping' }).data.status, 'online');
    const bs = env.get({ action: 'getBootstrap' });
    assert.equal(bs.ok, true);
    assert.equal(bs.data.settings.driveFolderId, undefined);
  });

  check('invalid login is rejected', () => {
    const res = env.post({ action: 'login', data: { username: 'owner', password: 'WrongPassword!' } });
    assert.equal(res.ok, false);
  });

  let token = '';
  check('valid login returns session token and /me succeeds', () => {
    const res = env.post({ action: 'login', data: { username: 'owner', password: 'StrongPass#2026' } });
    assert.equal(res.ok, true);
    assert.ok(res.data.token.length >= 32);
    token = res.data.token;
    const me = env.post({ action: 'me', token });
    assert.equal(me.ok, true);
    assert.equal(me.data.user.username, 'owner');
  });

  let draftArtId = '';
  let pubArtId = '';
  check('article CRUD: Draft hidden publicly, Published visible publicly, unique slug enforced', () => {
    const d1 = env.post({
      action: 'saveArticle', token,
      data: { title: 'Test Scheme Guide', categorySlug: 'government-schemes', shortDescription: 'Summary', contentHtml: '<p>Hindi नमस्ते</p>', status: 'Draft' }
    });
    assert.equal(d1.ok, true);
    draftArtId = d1.data.article.id;
    assert.equal(env.get({ action: 'getArticles' }).data.articles.length, 0);

    const p1 = env.post({
      action: 'saveArticle', token,
      data: { title: 'Test Scheme Guide', categorySlug: 'government-schemes', shortDescription: 'Published guide', contentHtml: '<p>Live</p>', status: 'Published', isBreaking: true }
    });
    assert.equal(p1.ok, true);
    pubArtId = p1.data.article.id;
    assert.equal(p1.data.article.slug, 'test-scheme-guide-2', 'Duplicate slug must auto-suffix');
    assert.equal(env.get({ action: 'getArticles' }).data.articles.length, 1);

    // Search works
    const sr = env.get({ action: 'search', q: 'scheme' });
    assert.equal(sr.data.results.length, 1);

    // Edit article status: publish draft
    const st = env.post({ action: 'updateArticleStatus', token, data: { id: draftArtId, status: 'Published' } });
    assert.equal(st.data.article.status, 'Published');
    assert.equal(env.get({ action: 'getArticles' }).data.articles.length, 2);

    // Delete draft
    const del = env.post({ action: 'deleteArticle', token, data: { id: draftArtId } });
    assert.equal(del.data.deleted, true);
    assert.equal(env.get({ action: 'getArticles' }).data.articles.length, 1);
  });

  check('category CRUD works dynamically', () => {
    const c = env.post({ action: 'saveCategory', token, data: { name: 'Railway Jobs', icon: 'fa-train', showInNav: true, showOnHome: true } });
    assert.equal(c.ok, true);
    assert.equal(env.get({ action: 'getCategories' }).data.categories.length, 13);
    const del = env.post({ action: 'deleteCategory', token, data: { id: c.data.category.id } });
    assert.equal(del.data.deleted, true);
    assert.equal(env.get({ action: 'getCategories' }).data.categories.length, 12);
  });

  check('job notification CRUD, scope/state filtering & formula injection neutralization', () => {
    const j = env.post({
      action: 'saveJob', token,
      data: {
        organizationName: 'Test Board',
        recruitmentName: 'Test Recruitment 2026',
        postName: '=SUM(A1:A5)',
        jobScope: 'State',
        state: 'Rajasthan',
        totalVacancies: '100',
        qualification: 'Graduate',
        applicationLastDate: '2026-12-31',
        officialWebsiteUrl: 'https://www.india.gov.in/',
        status: 'Published'
      }
    });
    assert.equal(j.ok, true);
    const rawRow = env.sheets.get('JobNotifications').rows[1];
    assert.ok(rawRow.includes("'=SUM(A1:A5)"), 'Formula injection must be neutralized with leading quote');
    const fetched = env.get({ action: 'getJob', slug: j.data.job.slug });
    assert.equal(fetched.data.job.organizationName, 'Test Board');
    assert.equal(fetched.data.job.state, 'Rajasthan');
    assert.equal(env.get({ action: 'getJobs', scope: 'State', state: 'Rajasthan' }).data.jobs.length, 1);
    assert.equal(env.get({ action: 'getJobs', scope: 'Central' }).data.jobs.length, 0);
  });

  check('simple update modules (Results, AdmitCards, AnswerKeys, Admissions, Announcements, Videos, Advertisements)', () => {
    for (const sheet of ['Results', 'AdmitCards', 'AnswerKeys', 'Admissions', 'Announcements']) {
      const saved = env.post({ action: 'saveSimpleItem', token, data: { sheet, title: `Test ${sheet}`, status: 'Published' } });
      assert.equal(saved.ok, true);
      const list = env.post({ action: 'listSimpleItems', token, data: { sheet } });
      assert.equal(list.data.items.length, 1);
    }
    const vid = env.post({ action: 'saveSimpleItem', token, data: { sheet: 'Videos', title: 'RRB Guide Video', youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ', category: 'Job Update', status: 'Published' } });
    assert.equal(vid.ok, true);
    assert.equal(env.get({ action: 'getVideos' }).data.videos.length, 1);
    const ad = env.post({ action: 'saveSimpleItem', token, data: { sheet: 'Advertisements', title: 'Promo Banner', adType: 'Custom Banner', linkUrl: 'https://digitalsuchna.com', placement: 'Home - Top (Below Hero)', targetCategory: 'all', buttonText: 'Open', status: 'Published' } });
    assert.equal(ad.ok, true);
    const embedAd = env.post({ action: 'saveSimpleItem', token, data: { sheet: 'Advertisements', title: 'Meta Ad Unit', adType: 'Embed Code', embedCode: '<div class="meta-unit">Ad</div>', placement: 'Blog - Middle (Inside Content)', targetCategory: 'latest-jobs', status: 'Published' } });
    assert.equal(embedAd.ok, true);
    assert.equal(env.get({ action: 'getAdvertisements' }).data.advertisements.length, 2);
    assert.equal(env.get({ action: 'getBootstrap' }).data.videos.length, 1);
    assert.equal(env.get({ action: 'getBootstrap' }).data.advertisements.length, 2);
  });

  check('seedRailwayBlog creates editable article inside Articles sheet', () => {
    env.sandbox.seedRailwayBlog();
    const list = env.post({ action: 'listArticles', token }).data.articles;
    assert.ok(list.some((a) => a.slug === 'railway-group-d-recruitment'));
  });

  check('public contact submission & admin inbox management', () => {
    const sub = env.post({ action: 'submitContact', data: { name: 'Ravi', email: 'ravi@example.com', message: 'Hello Digital Suchna!' } });
    assert.equal(sub.ok, true);
    const inbox = env.post({ action: 'listContactMessages', token });
    assert.equal(inbox.data.messages.length, 1);
    const upd = env.post({ action: 'updateContactStatus', token, data: { id: sub.data.id, status: 'Read' } });
    assert.equal(upd.data.message.status, 'Read');
  });

  check('settings hide private driveFolderId and allow colorTheme updates', () => {
    env.post({ action: 'saveSettings', token, data: { settings: { driveFolderId: 'SECRET_FOLDER_ID', contactPhone: '9772395237', colorTheme: 'emerald-gold' } } });
    assert.equal(env.post({ action: 'getAdminSettings', token }).data.settings.driveFolderId, 'SECRET_FOLDER_ID');
    assert.equal(env.get({ action: 'getSettings' }).data.settings.driveFolderId, undefined);
    assert.equal(env.get({ action: 'getSettings' }).data.settings.colorTheme, 'emerald-gold');
  });

  check('dashboard stats & dynamic XML sitemap include published records', () => {
    const stats = env.post({ action: 'getDashboardStats', token });
    assert.equal(stats.data.stats.publishedArticles, 2);
    assert.equal(stats.data.stats.latestJobs, 1);
    assert.ok(stats.data.recentActivity.length > 0);
    const sm = env.post({ action: 'exportSitemapXml', token });
    assert.ok(sm.data.xml.includes('https://digitalsuchna.com/test-scheme-guide-2/'));
    assert.ok(sm.data.xml.includes('https://digitalsuchna.com/railway-group-d-recruitment/'));
    assert.ok(sm.data.xml.includes('https://digitalsuchna.com/test-recruitment-2026/'));
  });

  check('password change & logout revoke old session and password', () => {
    const cp = env.post({ action: 'changePassword', token, data: { currentPassword: 'StrongPass#2026', newPassword: 'NewStrongPass#2027' } });
    assert.equal(cp.data.updated, true);
    env.post({ action: 'logout', token });
    const afterLogout = env.post({ action: 'listArticles', token });
    assert.equal(afterLogout.ok, false);
    assert.equal(afterLogout.code, 'UNAUTHORIZED');
    assert.equal(env.post({ action: 'login', data: { username: 'owner', password: 'StrongPass#2026' } }).ok, false);
    assert.equal(env.post({ action: 'login', data: { username: 'owner', password: 'NewStrongPass#2027' } }).ok, true);
  });

  check('login brute-force lockout triggers after repeated failures', () => {
    for (let i = 0; i < 6; i++) {
      env.post({ action: 'login', data: { username: 'owner', password: 'bad' } });
    }
    const locked = env.post({ action: 'login', data: { username: 'owner', password: 'NewStrongPass#2027' } });
    assert.equal(locked.ok, false);
    assert.ok(locked.error.toLowerCase().includes('too many failed'));
  });

  console.log(`\nAll ${passed} Digital Suchna backend tests passed!`);
}

runTests();
