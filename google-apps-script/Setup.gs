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
