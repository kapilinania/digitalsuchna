/**
 * Digital Suchna - Illustrative Demo Preview Dataset
 * ---------------------------------------------------------------------------
 * IMPORTANT: This data is displayed ONLY when DS_CONFIG.API_URL is empty,
 * so the site owner can preview the complete layout before connecting their
 * live Google Sheet. All entries are clearly labeled as Sample/Demo templates
 * with placeholder links—no fabricated live government claims are asserted.
 */
(function (window) {
  'use strict';

  var CATEGORIES = [
    { id: 'cat-latest-jobs', name: 'Latest Jobs', slug: 'latest-jobs', pageUrl: 'jobs/', icon: 'fa-briefcase', description: 'Recent government recruitment templates & vacancies.', showInNav: true, showOnHome: true, sortOrder: 1 },
    { id: 'cat-govt-jobs', name: 'Government Jobs', slug: 'government-jobs', pageUrl: 'jobs/', icon: 'fa-building-columns', description: 'State & central public sector job notifications.', showInNav: false, showOnHome: false, sortOrder: 2 },
    { id: 'cat-rajasthan-jobs', name: 'Rajasthan Jobs', slug: 'rajasthan-jobs', pageUrl: 'jobs/?filter=rajasthan', icon: 'fa-location-dot', description: 'Rajasthan state recruitment updates and notices.', showInNav: false, showOnHome: false, sortOrder: 3 },
    { id: 'cat-central-jobs', name: 'Central Government Jobs', slug: 'central-government-jobs', pageUrl: 'jobs/?filter=central', icon: 'fa-landmark', description: 'All-India SSC, Railway, Banking & UPSC updates.', showInNav: false, showOnHome: false, sortOrder: 4 },
    { id: 'cat-results', name: 'Results', slug: 'results', pageUrl: 'results/', icon: 'fa-square-poll-vertical', description: 'Examination results, merit lists and scorecards.', showInNav: true, showOnHome: true, sortOrder: 5 },
    { id: 'cat-admit-cards', name: 'Admit Cards', slug: 'admit-cards', pageUrl: 'admit-cards/', icon: 'fa-id-card', description: 'Hall tickets, exam city slips and call letters.', showInNav: true, showOnHome: true, sortOrder: 6 },
    { id: 'cat-answer-keys', name: 'Answer Keys', slug: 'answer-keys', pageUrl: 'answer-keys/', icon: 'fa-key', description: 'Provisional and final answer keys with objection dates.', showInNav: true, showOnHome: true, sortOrder: 7 },
    { id: 'cat-admissions', name: 'Admissions', slug: 'admissions', pageUrl: 'admissions/', icon: 'fa-graduation-cap', description: 'University, college, school & entrance admissions.', showInNav: true, showOnHome: true, sortOrder: 8 },
    { id: 'cat-syllabus', name: 'Syllabus', slug: 'syllabus', pageUrl: 'syllabus/', icon: 'fa-book-open', description: 'Exam patterns, subject-wise syllabus & prep guides.', showInNav: true, showOnHome: true, sortOrder: 9 },
    { id: 'cat-schemes', name: 'Government Schemes', slug: 'government-schemes', pageUrl: 'schemes/', icon: 'fa-hand-holding-heart', description: 'Welfare yojanas, scholarships & citizen services.', showInNav: true, showOnHome: true, sortOrder: 10 },
    { id: 'cat-news', name: 'Education News', slug: 'education-news', pageUrl: 'news/', icon: 'fa-newspaper', description: 'Board updates, exam calendars & important notices.', showInNav: false, showOnHome: true, sortOrder: 11 },
    { id: 'cat-notifications', name: 'Important Notifications', slug: 'important-notifications', pageUrl: 'news/', icon: 'fa-bell', description: 'Urgent circulars, corrigendums & date extensions.', showInNav: false, showOnHome: false, sortOrder: 12 }
  ];

  var SETTINGS = {
    siteName: 'Digital Suchna',
    siteTagline: 'Government Jobs, Results, Admit Cards & Education Updates',
    siteUrl: 'https://digitalsuchna.com',
    logoUrl: 'assets/logo/logo.webp',
    faviconUrl: 'assets/logo/favicon.png',
    contactPhone: '9772395237',
    contactEmail: 'Jmdemitra2022@gmail.com',
    footerAbout: 'Digital Suchna (digitalsuchna.com) is an independent informational portal sharing structured updates on government jobs, exam results, admit cards, answer keys, admissions, syllabus, and public welfare schemes.',
    homepageAnnouncement: 'Welcome to Digital Suchna! Connect your Google Sheet Web App URL in assets/js/config.js to publish live official updates.',
    seoDefaultTitle: 'Digital Suchna – Government Jobs, Results, Admit Cards & Education Updates',
    seoDefaultDescription: 'Digital Suchna provides organized updates on Indian Government Jobs, Rajasthan & Central Recruitments, Results, Admit Cards, Answer Keys, Admissions, Syllabus, and Government Schemes.',
    whatsappUrl: '',
    telegramUrl: '',
    youtubeUrl: '',
    facebookUrl: '',
    instagramUrl: '',
    adsEnabled: 'false',
    adHeaderCode: '',
    adInArticleCode: ''
  };

  var ANNOUNCEMENTS = [
    { id: 'ann-1', title: '[Demo Notice] Configure Google Apps Script URL in config.js to load live Google Sheets updates.', linkUrl: 'admin/', priority: 'High', status: 'Published', createdAt: '2026-12-20' },
    { id: 'ann-2', title: '[Sample Template] Government Job Notification layout ready — always verify details on official portals.', linkUrl: 'jobs/', priority: 'Normal', status: 'Published', createdAt: '2026-12-19' },
    { id: 'ann-3', title: '[Hindi Support] हिन्दी और अंग्रेज़ी दोनों भाषाओं में सामग्री प्रकाशित करने के लिए तैयार।', linkUrl: 'schemes/', priority: 'Normal', status: 'Published', createdAt: '2026-12-18' }
  ];

  var JOBS = [
    {
      id: 'job-sample-1',
      slug: 'sample-rajasthan-recruitment-template',
      organizationName: '[Sample] State Recruitment Board',
      recruitmentName: 'Sample Rajasthan Recruitment Notification Template',
      postName: 'Constable / Junior Clerk (Demo Entry)',
      jobScope: 'State',
      state: 'Rajasthan',
      totalVacancies: 'TBD (Sample)',
      qualification: '12th Pass / Graduate',
      applicationStartDate: '2026-12-01',
      applicationLastDate: '2026-12-31',
      applicationFee: 'General / OBC: As per official notice\nSC / ST / Reserved: As per official notice',
      ageLimit: '18 – 40 Years (Check official relaxation rules)',
      selectionProcess: '1. Written Examination\n2. Skill / Physical Test (if applicable)\n3. Document Verification & Medical',
      salary: 'As per Pay Matrix Level notified by department',
      importantDates: 'Notification Release: Replace with official date\nOnline Form Start: Replace with official date\nLast Date to Apply: Replace with official date\nExam Date: To be notified officially',
      vacancyDetails: 'Category-wise posts table should be added from the official recruitment PDF via Admin Panel.',
      howToApply: '1. Visit the official recruitment portal listed below.\n2. Read the complete official notification PDF carefully.\n3. Register using valid email & mobile number.\n4. Fill application details, upload photo/signature, and pay fee.\n5. Download and print the submitted confirmation page.',
      requiredDocuments: 'Recent passport photo, Signature scan, Educational certificates, Category/Domicile certificate (if applicable), Valid Government Photo ID.',
      notificationPdfUrl: '',
      applyOnlineUrl: '',
      officialWebsiteUrl: 'https://www.india.gov.in/',
      importantInstructions: 'DEMO TEMPLATE ONLY: Replace every field in the Admin Panel with verified details from the official department notification before publishing.',
      categorySlug: 'rajasthan-jobs',
      isFeatured: true,
      isBreaking: true,
      isSample: true,
      status: 'Published',
      publishedAt: '2026-12-20',
      updatedAt: '2026-12-20'
    },
    {
      id: 'job-sample-2',
      slug: 'sample-central-govt-recruitment-template',
      organizationName: '[Sample] Central Commission',
      recruitmentName: 'Sample Central Government Recruitment Template',
      postName: 'Multi-Tasking / Assistant Post (Demo Entry)',
      jobScope: 'Central',
      state: 'All India',
      totalVacancies: 'TBD (Sample)',
      qualification: '10th / 12th / Degree',
      applicationStartDate: '2026-12-05',
      applicationLastDate: '2027-01-10',
      applicationFee: 'Refer to Official Notification PDF',
      ageLimit: '18 – 32 Years (Refer to Official Notification)',
      selectionProcess: 'Computer-Based Examination + Document Verification',
      salary: 'As per 7th CPC Pay Level notified officially',
      importantDates: 'Apply Online Start: Add official date\nLast Date: Add official date',
      vacancyDetails: 'Add zone/category-wise vacancy breakup directly from official notice.',
      howToApply: 'Apply exclusively through the official commission website once confirmed.',
      requiredDocuments: 'ID Proof, Qualification Marksheets, Photograph, Signature.',
      notificationPdfUrl: '',
      applyOnlineUrl: '',
      officialWebsiteUrl: 'https://www.india.gov.in/',
      importantInstructions: 'DEMO TEMPLATE ONLY: Never publish unverified dates or unofficial payment links.',
      categorySlug: 'central-government-jobs',
      isFeatured: true,
      isBreaking: false,
      isSample: true,
      status: 'Published',
      publishedAt: '2026-12-18',
      updatedAt: '2026-12-19'
    },
    {
      id: 'job-sample-3',
      slug: 'sample-up-state-recruitment-template',
      organizationName: '[Sample] UP State Board',
      recruitmentName: 'Sample Uttar Pradesh Recruitment Template',
      postName: 'Junior Assistant / Lekhpal (Demo Entry)',
      jobScope: 'State',
      state: 'Uttar Pradesh',
      totalVacancies: 'TBD (Sample)',
      qualification: '12th Pass / Graduate',
      applicationStartDate: '2026-12-10',
      applicationLastDate: '2027-01-15',
      applicationFee: 'Refer to Official Notification PDF',
      ageLimit: '18 – 40 Years (Refer to Official Notification)',
      selectionProcess: 'Written Examination + Document Verification',
      salary: 'As per State Pay Matrix',
      importantDates: 'Add verified dates from official portal.',
      vacancyDetails: 'Replace with official district/category breakup.',
      howToApply: 'Apply only via the official state recruitment portal.',
      requiredDocuments: 'Photo, Signature, Marksheets, Valid ID.',
      notificationPdfUrl: '',
      applyOnlineUrl: '',
      officialWebsiteUrl: 'https://www.india.gov.in/',
      importantInstructions: 'DEMO TEMPLATE ONLY: Replace with verified official details in Admin Panel.',
      categorySlug: 'latest-jobs',
      isFeatured: false,
      isBreaking: false,
      isSample: true,
      status: 'Published',
      publishedAt: '2026-12-17',
      updatedAt: '2026-12-17'
    },
    {
      id: 'job-sample-4',
      slug: 'sample-maharashtra-recruitment-template',
      organizationName: '[Sample] Maharashtra Dept',
      recruitmentName: 'Sample Maharashtra State Recruitment Template',
      postName: 'Clerk / Officer Trainee (Demo Entry)',
      jobScope: 'State',
      state: 'Maharashtra',
      totalVacancies: 'TBD (Sample)',
      qualification: 'Any Graduate',
      applicationStartDate: '2026-12-12',
      applicationLastDate: '2027-01-20',
      applicationFee: 'Refer to Official Notification PDF',
      ageLimit: '18 – 38 Years (Refer to Official Notification)',
      selectionProcess: 'Online Test + Interview / DV',
      salary: 'As per State Pay Rules',
      importantDates: 'Add verified dates from official portal.',
      vacancyDetails: 'Replace with official vacancy table.',
      howToApply: 'Submit application on the official department portal.',
      requiredDocuments: 'Photo, Signature, Degree Certificate, ID Proof.',
      notificationPdfUrl: '',
      applyOnlineUrl: '',
      officialWebsiteUrl: 'https://www.india.gov.in/',
      importantInstructions: 'DEMO TEMPLATE ONLY: Replace with verified official details in Admin Panel.',
      categorySlug: 'latest-jobs',
      isFeatured: false,
      isBreaking: false,
      isSample: true,
      status: 'Published',
      publishedAt: '2026-12-16',
      updatedAt: '2026-12-16'
    }
  ];

  var RESULTS = [
    { id: 'res-sample-1', title: '[Sample] State Recruitment Exam Result & Merit List Template', organization: 'Replace with Official Board', examDate: 'TBD', resultDate: '2026-12-19', officialUrl: 'https://www.india.gov.in/', status: 'Published', isSample: true }
  ];

  var ADMIT_CARDS = [
    { id: 'adm-sample-1', title: '[Sample] Written Exam Admit Card / Hall Ticket Download Template', organization: 'Replace with Official Board', examDate: 'TBD', releaseDate: '2026-12-18', officialUrl: 'https://www.india.gov.in/', status: 'Published', isSample: true }
  ];

  var ANSWER_KEYS = [
    { id: 'key-sample-1', title: '[Sample] Provisional Answer Key & Objection Link Template', organization: 'Replace with Official Commission', objectionLastDate: 'TBD', releaseDate: '2026-12-17', officialUrl: 'https://www.india.gov.in/', status: 'Published', isSample: true }
  ];

  var ADMISSIONS = [
    { id: 'ads-sample-1', title: '[Sample] University UG / PG Admission Form Template', organization: 'Replace with University Name', lastDate: 'TBD', releaseDate: '2026-12-16', officialUrl: 'https://www.india.gov.in/', status: 'Published', isSample: true }
  ];

  var ARTICLES = [
    {
      id: 'art-sample-1',
      title: '[Sample] How to Verify Any Government Job Notification Safely',
      slug: 'how-to-verify-government-job-notification',
      categorySlug: 'education-news',
      shortDescription: 'A practical checklist for Indian students and job seekers to verify official recruitment PDFs, domain names (.gov.in / .nic.in), fees, and deadlines.',
      contentHtml: '<h2>Why Official Verification Matters</h2><p>Before submitting any online application or fee, always confirm the notification directly on the concerned department or commission portal.</p><h3>Quick Verification Checklist</h3><ul><li>Check that the website ends with <strong>.gov.in</strong>, <strong>.nic.in</strong>, or an officially designated university/PSU domain.</li><li>Match the Advertisement Number and Post Code with the official PDF notice.</li><li>Review eligibility criteria, age relaxation rules, and closing time carefully.</li><li>Keep a printed copy of the submitted application form and fee receipt.</li></ul><div class="info-box"><strong>Note:</strong> Digital Suchna is an informational portal and is not affiliated with any government department. Always rely on official notifications for final decisions.</div>',
      featuredImage: '',
      seoTitle: 'How to Verify Government Job Notifications Safely | Digital Suchna',
      metaDescription: 'Checklist for students to verify Indian government recruitment notices, official portals, fees, and dates safely.',
      keywords: 'verify government job, official portal checklist, digital suchna guide',
      tags: 'Guide, Verification, Students',
      importantLinks: '[{"label":"National Portal of India","url":"https://www.india.gov.in/"},{"label":"Digital Suchna Disclaimer","url":"disclaimer.html"}]',
      isFeatured: true,
      isBreaking: false,
      isSample: true,
      author: 'Digital Suchna Editorial',
      status: 'Published',
      publishedAt: '2026-12-20',
      updatedAt: '2026-12-20'
    },
    {
      id: 'art-sample-2',
      title: '[Sample] सरकारी नौकरी और योजनाओं की जानकारी – हिन्दी सहायता गाइड',
      slug: 'hindi-guide-government-schemes-template',
      categorySlug: 'government-schemes',
      shortDescription: 'सरकारी योजनाओं, छात्रवृत्ति और भर्ती सूचनाओं के लिए हिन्दी व अंग्रेज़ी में प्रकाशित नमूना लेख टेम्पलेट।',
      contentHtml: '<h2>डिजिटल सूचना पर हिन्दी सामग्री समर्थन</h2><p>यह लेख दर्शाता है कि पोर्टल पर हिन्दी (देवनागरी) और अंग्रेज़ी दोनों भाषाओं की सूचनाएँ स्पष्ट एवं पठनीय रूप में प्रदर्शित होती हैं।</p><h3>योजना आवेदन के सामान्य दस्तावेज़</h3><ol><li>वैध पहचान पत्र (आधार / आधिकारिक आईडी)</li><li>पात्रता व शैक्षणिक प्रमाण-पत्र</li><li>निवास / आय / श्रेणी प्रमाण-पत्र (जहाँ लागू हो)</li><li>बैंक खाता विवरण एवं पासपोर्ट फोटो</li></ol><div class="info-box"><strong>सूचना:</strong> किसी भी योजना में आवेदन से पूर्व संबंधित आधिकारिक पोर्टल पर पात्रता व अंतिम तिथि की पुष्टि अवश्य करें।</div>',
      featuredImage: '',
      seoTitle: 'Hindi Government Schemes Guide Template | Digital Suchna',
      metaDescription: 'Sample Hindi article template demonstrating Devanagari typography on Digital Suchna.',
      keywords: 'sarkari yojana, hindi guide, digital suchna',
      tags: 'Hindi, Schemes, Template',
      importantLinks: '[{"label":"India.gov.in Official Portal","url":"https://www.india.gov.in/"}]',
      isFeatured: false,
      isBreaking: true,
      isSample: true,
      author: 'Digital Suchna Editorial',
      status: 'Published',
      publishedAt: '2026-12-18',
      updatedAt: '2026-12-18'
    },
    {
      id: 'art-sample-3',
      title: '[Sample] Exam Syllabus & Preparation Strategy Template',
      slug: 'sample-exam-syllabus-template',
      categorySlug: 'syllabus',
      shortDescription: 'Example syllabus article demonstrating structured tables for exam patterns, subjects, marks, and duration.',
      contentHtml: '<h2>Sample Exam Pattern Table</h2><table><thead><tr><th>Subject / Section</th><th>Questions</th><th>Marks</th><th>Duration</th></tr></thead><tbody><tr><td>General Knowledge &amp; Current Affairs</td><td>50</td><td>50</td><td rowspan="3">Replace with Official Duration</td></tr><tr><td>Reasoning &amp; Quantitative Aptitude</td><td>25</td><td>25</td></tr><tr><td>Language (Hindi / English)</td><td>25</td><td>25</td></tr></tbody></table><p>Use the Quill.js editor in <strong>Admin Panel &rarr; Add Article</strong> to publish real subject-wise syllabus articles with downloadable official PDF links.</p>',
      featuredImage: '',
      seoTitle: 'Exam Syllabus Template | Digital Suchna',
      metaDescription: 'Sample structured syllabus template for competitive exams.',
      keywords: 'exam syllabus, exam pattern, digital suchna',
      tags: 'Syllabus, Exam Pattern, Template',
      importantLinks: '[{"label":"Browse All Latest Jobs","url":"jobs/"}]',
      isFeatured: false,
      isBreaking: false,
      isSample: true,
      author: 'Digital Suchna Editorial',
      status: 'Published',
      publishedAt: '2026-12-15',
      updatedAt: '2026-12-15'
    }
  ];

  window.DS_DEMO_DATA = {
    isDemo: true,
    settings: SETTINGS,
    categories: CATEGORIES,
    announcements: ANNOUNCEMENTS,
    jobs: JOBS,
    results: RESULTS,
    admitCards: ADMIT_CARDS,
    answerKeys: ANSWER_KEYS,
    admissions: ADMISSIONS,
    articles: ARTICLES,
    forms: []
  };
})(window);
