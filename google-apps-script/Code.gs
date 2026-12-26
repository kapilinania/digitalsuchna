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
