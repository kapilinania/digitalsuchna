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
