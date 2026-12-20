/**
 * Digital Suchna - Shared Layout Renderer (Header, Nav, Ticker, Footer)
 */
(function (window) {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var cfg = window.DS_CONFIG;

  var DEFAULT_NAV = [
    { label: 'Home', href: '', icon: 'fa-house', key: 'home' },
    { label: 'Latest Jobs', href: 'jobs/', icon: 'fa-briefcase', key: 'jobs' },
    { label: 'Results', href: 'results/', icon: 'fa-square-poll-vertical', key: 'results' },
    { label: 'Admit Cards', href: 'admit-cards/', icon: 'fa-id-card', key: 'admit-cards' },
    { label: 'Answer Keys', href: 'answer-keys/', icon: 'fa-key', key: 'answer-keys' },
    { label: 'Admissions', href: 'admissions/', icon: 'fa-graduation-cap', key: 'admissions' },
    { label: 'Syllabus', href: 'syllabus/', icon: 'fa-book-open', key: 'syllabus' },
    { label: 'Government Schemes', href: 'schemes/', icon: 'fa-hand-holding-heart', key: 'schemes' },
    { label: 'Contact Us', href: 'contact.html', icon: 'fa-envelope', key: 'contact' }
  ];

  function getActiveKey() {
    var path = (window.location.pathname || '').toLowerCase();
    if (path.indexOf('/jobs/') !== -1) return 'jobs';
    if (path.indexOf('/results/') !== -1) return 'results';
    if (path.indexOf('/admit-cards/') !== -1) return 'admit-cards';
    if (path.indexOf('/answer-keys/') !== -1) return 'answer-keys';
    if (path.indexOf('/admissions/') !== -1) return 'admissions';
    if (path.indexOf('/syllabus/') !== -1) return 'syllabus';
    if (path.indexOf('/schemes/') !== -1) return 'schemes';
    if (path.indexOf('/news/') !== -1) return 'news';
    if (path.indexOf('contact.html') !== -1) return 'contact';
    if (path.endsWith('/') || path.endsWith('/index.html')) {
      if (path.indexOf('/article-template/') === -1) return 'home';
    }
    return '';
  }

  function renderHeader(settings, announcements, categories, isDemo) {
    var container = document.getElementById('ds-header');
    if (!container) return;

    var siteName = (settings && settings.siteName) || cfg.SITE_NAME;
    var tagline = (settings && settings.siteTagline) || cfg.SITE_TAGLINE;
    var phone = (settings && settings.contactPhone) || cfg.CONTACT_PHONE;
    var logo = (settings && settings.logoUrl) ? safeUrl(cfg.url(settings.logoUrl)) : cfg.url(cfg.LOGO_PATH);
    var activeKey = getActiveKey();

    var annItems = (announcements || []).filter(function (a) { return a.status !== 'Draft'; });
    if (!annItems.length && settings && settings.homepageAnnouncement) {
      annItems = [{ title: settings.homepageAnnouncement, linkUrl: '' }];
    }
    if (!annItems.length) {
      annItems = [{ title: 'Welcome to Digital Suchna — Verify all notices on official government portals.', linkUrl: 'disclaimer.html' }];
    }
    var tickerHtml = annItems.concat(annItems).map(function (a) {
      var href = a.linkUrl ? safeUrl(cfg.url(a.linkUrl)) : '#';
      return '<a class="announcement-item" href="' + href + '"><span class="announcement-dot"></span>' + esc(a.title) + '</a>';
    }).join('');

    var demoHtml = isDemo
      ? '<div class="demo-banner"><div class="container"><span><i class="fa-solid fa-circle-info"></i> <strong>Preview Mode:</strong> Showing clearly labeled sample templates. Connect your Google Apps Script URL in <code>assets/js/config.js</code> to load live Google Sheets data.</span><a href="' + cfg.url('admin/') + '">Open Admin Panel &rarr;</a></div></div>'
      : '';

    // Merge default nav + any custom categories marked showInNav from Google Sheets
    var navItems = DEFAULT_NAV.slice();
    var existingLabels = {};
    navItems.forEach(function (n) { existingLabels[n.label.toLowerCase()] = true; });
    (categories || []).forEach(function (cat) {
      if (!cat.showInNav || String(cat.showInNav).toLowerCase() === 'false') return;
      var labelLower = String(cat.name || '').toLowerCase();
      if (existingLabels[labelLower]) return;
      var target = cat.pageUrl ? cfg.url(cat.pageUrl) : cfg.url('news/?category=' + encodeURIComponent(cat.slug));
      navItems.splice(navItems.length - 1, 0, {
        label: cat.name,
        href: target,
        icon: cat.icon || 'fa-folder',
        key: cat.slug,
        absolute: true
      });
    });

    var navHtml = navItems.map(function (n) {
      var href = n.absolute ? safeUrl(n.href) : cfg.url(n.href);
      var activeClass = n.key === activeKey ? 'active' : '';
      return '<li><a class="' + activeClass + '" href="' + href + '"><i class="fa-solid ' + esc(n.icon) + '"></i><span>' + esc(n.label) + '</span></a></li>';
    }).join('');

    var todayStr = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    var brandParts = siteName.split(' ');
    var brandDisplay = brandParts.length > 1
      ? esc(brandParts[0]) + ' <span>' + esc(brandParts.slice(1).join(' ')) + '</span>'
      : esc(siteName);

    var searchAction = cfg.url('search.html');

    container.innerHTML =
      demoHtml +
      '<div class="announcement-bar" role="region" aria-label="Breaking Updates">' +
        '<div class="container announcement-inner">' +
          '<span class="announcement-badge"><i class="fa-solid fa-bolt"></i> Updates</span>' +
          '<div class="announcement-viewport"><div class="announcement-track">' + tickerHtml + '</div></div>' +
          '<span class="announcement-date"><i class="fa-regular fa-calendar"></i> ' + esc(todayStr) + '</span>' +
        '</div>' +
      '</div>' +
      '<header class="site-header">' +
        '<div class="header-main">' +
          '<div class="container header-main-inner">' +
            '<a class="brand" href="' + cfg.url('') + '">' +
              '<span class="brand-logo-wrap"><img src="' + logo + '" alt="' + esc(siteName) + ' Logo" width="50" height="50"></span>' +
              '<span class="brand-text">' +
                '<span class="brand-name">' + brandDisplay + '</span>' +
                '<span class="brand-tagline">' + esc(tagline) + '</span>' +
              '</span>' +
            '</a>' +
            '<form class="header-search" action="' + searchAction + '" method="get" role="search">' +
              '<label class="sr-only" for="ds-search-desktop">Search jobs, results, admit cards</label>' +
              '<input id="ds-search-desktop" name="q" type="search" placeholder="Search Jobs, Results, Admit Cards, Schemes..." required>' +
              '<button type="submit"><i class="fa-solid fa-magnifying-glass"></i> Search</button>' +
            '</form>' +
            '<div class="header-actions">' +
              '<a class="header-contact-pill" href="tel:+91' + esc(phone) + '"><i class="fa-solid fa-phone"></i> ' + esc(phone) + '</a>' +
              '<a class="header-admin-btn" href="' + cfg.url('admin/') + '" title="Admin Dashboard"><i class="fa-solid fa-lock"></i><span>Admin</span></a>' +
              '<button class="mobile-menu-toggle" type="button" id="ds-mobile-toggle" aria-label="Toggle Menu" aria-expanded="false">' +
                '<i class="fa-solid fa-bars"></i>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="mobile-search-wrap">' +
          '<form class="header-search" action="' + searchAction + '" method="get" role="search">' +
            '<label class="sr-only" for="ds-search-mobile">Search Digital Suchna</label>' +
            '<input id="ds-search-mobile" name="q" type="search" placeholder="Search jobs, results, admit cards..." required>' +
            '<button type="submit" aria-label="Search"><i class="fa-solid fa-magnifying-glass"></i></button>' +
          '</form>' +
        '</div>' +
        '<nav class="main-nav" id="ds-main-nav" aria-label="Primary Navigation">' +
          '<div class="container"><ul class="nav-list">' + navHtml + '</ul></div>' +
        '</nav>' +
      '</header>';

    var toggle = document.getElementById('ds-mobile-toggle');
    var nav = document.getElementById('ds-main-nav');
    if (toggle && nav) {
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
      });
    }
  }

  function renderFooter(settings) {
    var container = document.getElementById('ds-footer');
    if (!container) return;

    var siteName = (settings && settings.siteName) || cfg.SITE_NAME;
    var phone = (settings && settings.contactPhone) || cfg.CONTACT_PHONE;
    var email = (settings && settings.contactEmail) || cfg.CONTACT_EMAIL;
    var logo = (settings && settings.logoUrl) ? safeUrl(cfg.url(settings.logoUrl)) : cfg.url(cfg.LOGO_PATH);
    var aboutText = (settings && settings.footerAbout) || 'Digital Suchna (digitalsuchna.com) is an independent Indian government job and education information portal.';
    var year = new Date().getFullYear();

    var socials = [
      { key: 'whatsappUrl', icon: 'fa-brands fa-whatsapp', label: 'WhatsApp' },
      { key: 'telegramUrl', icon: 'fa-brands fa-telegram', label: 'Telegram' },
      { key: 'youtubeUrl', icon: 'fa-brands fa-youtube', label: 'YouTube' },
      { key: 'facebookUrl', icon: 'fa-brands fa-facebook-f', label: 'Facebook' },
      { key: 'instagramUrl', icon: 'fa-brands fa-instagram', label: 'Instagram' }
    ];
    var socialHtml = socials.map(function (s) {
      var u = settings && settings[s.key];
      if (!u) return '';
      return '<a class="social-btn" href="' + safeUrl(u) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(s.label) + '"><i class="' + s.icon + '"></i></a>';
    }).join('');
    if (!socialHtml) {
      socialHtml = '<a class="social-btn" href="mailto:' + esc(email) + '" aria-label="Email"><i class="fa-solid fa-envelope"></i></a>' +
                   '<a class="social-btn" href="tel:+91' + esc(phone) + '" aria-label="Phone"><i class="fa-solid fa-phone"></i></a>';
    }

    container.innerHTML =
      '<footer class="site-footer">' +
        '<div class="container">' +
          '<div class="footer-grid">' +
            '<div class="footer-col">' +
              '<div class="footer-brand">' +
                '<img src="' + logo + '" alt="' + esc(siteName) + '" width="44" height="44" loading="lazy">' +
                '<div><strong>' + esc(siteName) + '</strong><small>digitalsuchna.com</small></div>' +
              '</div>' +
              '<p style="font-size:13.3px;line-height:1.55;">' + esc(aboutText) + '</p>' +
              '<div class="social-row">' + socialHtml + '</div>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Quick Links</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="' + cfg.url('jobs/') + '"><i class="fa-solid fa-angle-right"></i> Latest Jobs</a></li>' +
                '<li><a href="' + cfg.url('results/') + '"><i class="fa-solid fa-angle-right"></i> Results</a></li>' +
                '<li><a href="' + cfg.url('admit-cards/') + '"><i class="fa-solid fa-angle-right"></i> Admit Cards</a></li>' +
                '<li><a href="' + cfg.url('answer-keys/') + '"><i class="fa-solid fa-angle-right"></i> Answer Keys</a></li>' +
                '<li><a href="' + cfg.url('admissions/') + '"><i class="fa-solid fa-angle-right"></i> Admissions</a></li>' +
                '<li><a href="' + cfg.url('syllabus/') + '"><i class="fa-solid fa-angle-right"></i> Syllabus</a></li>' +
                '<li><a href="' + cfg.url('schemes/') + '"><i class="fa-solid fa-angle-right"></i> Government Schemes</a></li>' +
              '</ul>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Information</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="' + cfg.url('about.html') + '"><i class="fa-solid fa-angle-right"></i> About Digital Suchna</a></li>' +
                '<li><a href="' + cfg.url('contact.html') + '"><i class="fa-solid fa-angle-right"></i> Contact Us</a></li>' +
                '<li><a href="' + cfg.url('privacy-policy.html') + '"><i class="fa-solid fa-angle-right"></i> Privacy Policy</a></li>' +
                '<li><a href="' + cfg.url('disclaimer.html') + '"><i class="fa-solid fa-angle-right"></i> Disclaimer</a></li>' +
                '<li><a href="' + cfg.url('terms.html') + '"><i class="fa-solid fa-angle-right"></i> Terms &amp; Conditions</a></li>' +
                '<li><a href="' + cfg.url('sitemap.xml') + '"><i class="fa-solid fa-angle-right"></i> XML Sitemap</a></li>' +
              '</ul>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Contact Support</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="tel:+91' + esc(phone) + '"><i class="fa-solid fa-phone"></i> +91 ' + esc(phone) + '</a></li>' +
                '<li><a href="mailto:' + esc(email) + '"><i class="fa-solid fa-envelope"></i> ' + esc(email) + '</a></li>' +
                '<li><a href="' + cfg.url('news/') + '"><i class="fa-solid fa-newspaper"></i> Education News</a></li>' +
                '<li><a href="' + cfg.url('admin/') + '"><i class="fa-solid fa-shield-halved"></i> Admin Dashboard</a></li>' +
              '</ul>' +
            '</div>' +
          '</div>' +
          '<div class="footer-disclaimer">' +
            '<strong>Disclaimer:</strong> Digital Suchna is NOT a government website and is not affiliated with any central or state government department. ' +
            'We share information compiled from official sources for student convenience. Always verify dates, fees, and eligibility on the official website before applying.' +
          '</div>' +
        '</div>' +
        '<div class="footer-bottom">' +
          '<div class="container footer-bottom-inner">' +
            '<span>&copy; ' + year + ' <strong>' + esc(siteName) + '</strong> (digitalsuchna.com). All rights reserved.</span>' +
            '<span>Built for fast, accessible public information &bull; <a href="' + cfg.url('disclaimer.html') + '">Official Source Policy</a></span>' +
          '</div>' +
        '</div>' +
      '</footer>';
  }

  function applyAdSlots(settings) {
    var enabled = settings && String(settings.adsEnabled).toLowerCase() === 'true';
    document.querySelectorAll('.ad-slot').forEach(function (slot) {
      if (!enabled) {
        slot.hidden = true;
        return;
      }
      var codeKey = slot.getAttribute('data-ad-key');
      var adCode = codeKey && settings[codeKey];
      if (adCode) {
        slot.hidden = false;
        slot.innerHTML = adCode;
      } else {
        slot.hidden = true;
      }
    });
  }

  function initLayout() {
    // Immediate static chrome so there's zero blank header flash
    renderHeader(null, [], [], false);
    renderFooter(null);

    return window.DSApi.fetchBootstrap()
      .then(function (data) {
        renderHeader(data.settings, data.announcements, data.categories, data.isDemo);
        renderFooter(data.settings);
        applyAdSlots(data.settings);
        if (window.DSSeo) window.DSSeo.addOrganizationSchema(data.settings);
        return data;
      })
      .catch(function (err) {
        console.error('Digital Suchna API error:', err);
        var banner = document.getElementById('ds-api-error');
        if (banner) {
          banner.hidden = false;
          banner.textContent = 'Unable to load live updates right now. Please try refreshing in a moment.';
        }
        return { isDemo: false, settings: {}, categories: [], announcements: [], jobs: [], results: [], admitCards: [], answerKeys: [], admissions: [], articles: [] };
      });
  }

  window.DSLayout = {
    initLayout: initLayout,
    renderHeader: renderHeader,
    renderFooter: renderFooter
  };
})(window);
