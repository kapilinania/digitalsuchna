/**
 * Digital Suchna - Clean Shared Header, Nav, Ticker & Footer Renderer
 */
(function (window) {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var safeUrl = window.DSSanitize.sanitizeUrl;
  var cfg = window.DS_CONFIG;

  var DEFAULT_NAV = [
    { label: 'Home', href: '', key: 'home' },
    { label: 'Rajasthan Jobs', href: 'jobs/?scope=Rajasthan', key: 'rajasthan-jobs' },
    { label: 'Central Jobs', href: 'jobs/?scope=Central', key: 'central-jobs' },
    { label: 'Yojanas', href: 'schemes/', key: 'schemes' },
    { label: 'Admissions', href: 'admissions/', key: 'admissions' },
    { label: 'Results', href: 'results/', key: 'results' },
    { label: 'Admit Cards', href: 'admit-cards/', key: 'admit-cards' },
    { label: 'Videos', href: 'index.html#videos', key: 'videos' }
  ];

  function getActiveKey() {
    var path = (window.location.pathname || '').toLowerCase();
    var qs = (window.location.search || '').toLowerCase();
    if (path.indexOf('/jobs/') !== -1) {
      if (qs.indexOf('central') !== -1) return 'central-jobs';
      return 'rajasthan-jobs';
    }
    if (path.indexOf('/results/') !== -1) return 'results';
    if (path.indexOf('/admit-cards/') !== -1) return 'admit-cards';
    if (path.indexOf('/answer-keys/') !== -1) return 'answer-keys';
    if (path.indexOf('/admissions/') !== -1) return 'admissions';
    if (path.indexOf('/syllabus/') !== -1) return 'syllabus';
    if (path.indexOf('/schemes/') !== -1) return 'schemes';
    if (path.indexOf('/news/') !== -1) return 'news';
    if (path.endsWith('/') || path.endsWith('/index.html')) {
      if (path.indexOf('/article-template/') === -1) return 'home';
    }
    return '';
  }

  function renderHeader(settings, announcements, categories, isDemo) {
    var container = document.getElementById('ds-header');
    if (!container) return;

    var siteName = (settings && settings.siteName) || cfg.SITE_NAME;
    var tagline = (settings && settings.siteTagline) || 'Central & State Jobs Portal';
    var logo = (settings && settings.logoUrl) ? safeUrl(cfg.url(settings.logoUrl)) : cfg.url(cfg.LOGO_PATH);
    var activeKey = getActiveKey();

    var annItems = (announcements || []).filter(function (a) { return a.status !== 'Draft'; });
    var tickerBarHtml = '';
    if (annItems.length) {
      var tickerHtml = annItems.concat(annItems).map(function (a) {
        var href = a.linkUrl ? safeUrl(cfg.url(a.linkUrl)) : '#';
        return '<a class="announcement-item" href="' + href + '"><span class="announcement-dot"></span>' + esc(a.title) + '</a>';
      }).join('');
      tickerBarHtml =
        '<div class="announcement-bar" role="region" aria-label="Latest Updates">' +
          '<div class="container announcement-inner">' +
            '<span class="announcement-badge"><i class="fa-solid fa-bolt"></i> Live</span>' +
            '<div class="announcement-viewport"><div class="announcement-track">' + tickerHtml + '</div></div>' +
          '</div>' +
        '</div>';
    }

    var demoHtml = isDemo
      ? '<div class="demo-banner"><div class="container"><span><i class="fa-solid fa-circle-info"></i> <strong>Preview Mode:</strong> Showing sample templates only. Connect your Google Sheet URL in <code>assets/js/config.js</code> for live data.</span><a href="' + cfg.url('admin/') + '">Open Admin &rarr;</a></div></div>'
      : '';

    var navItems = DEFAULT_NAV.slice();
    var existingLabels = {};
    navItems.forEach(function (n) { existingLabels[n.label.toLowerCase()] = true; });
    var skipDuplicates = { 'latest jobs': true, 'government schemes': true, 'syllabus': true };
    (categories || []).forEach(function (cat) {
      if (!cat.showInNav || String(cat.showInNav).toLowerCase() === 'false') return;
      var labelLower = String(cat.name || '').toLowerCase();
      if (existingLabels[labelLower] || skipDuplicates[labelLower]) return;
      if (navItems.length >= 9) return; // keep header clean & uncluttered
      var target = cat.pageUrl ? cfg.url(cat.pageUrl) : cfg.url('news/?category=' + encodeURIComponent(cat.slug));
      navItems.push({ label: cat.name, href: target, key: cat.slug, absolute: true });
    });

    var navHtml = navItems.map(function (n) {
      var href = n.absolute ? safeUrl(n.href) : cfg.url(n.href);
      var activeClass = n.key === activeKey ? 'active' : '';
      return '<li><a class="' + activeClass + '" href="' + href + '">' + esc(n.label) + '</a></li>';
    }).join('');

    var brandParts = siteName.split(' ');
    var brandDisplay = brandParts.length > 1
      ? esc(brandParts[0]) + ' <span>' + esc(brandParts.slice(1).join(' ')) + '</span>'
      : esc(siteName);

    container.innerHTML =
      demoHtml +
      tickerBarHtml +
      '<header class="site-header">' +
        '<div class="container header-inner">' +
          '<a class="brand" href="' + cfg.url('') + '">' +
            '<span class="brand-logo-wrap"><img src="' + logo + '" alt="' + esc(siteName) + '" width="44" height="44"></span>' +
            '<span>' +
              '<span class="brand-name">' + brandDisplay + '</span>' +
              '<span class="brand-tagline">' + esc(tagline.length > 40 ? 'Central & State Jobs Portal' : tagline) + '</span>' +
            '</span>' +
          '</a>' +
          '<nav class="main-nav" id="ds-main-nav" aria-label="Primary Navigation">' +
            '<ul class="nav-list">' + navHtml + '</ul>' +
          '</nav>' +
          '<div class="header-actions">' +
            '<a class="header-icon-btn" href="' + cfg.url('search.html') + '" aria-label="Search"><i class="fa-solid fa-magnifying-glass"></i></a>' +
            '<a class="header-admin-btn" href="' + cfg.url('admin/') + '" title="Admin Panel"><i class="fa-solid fa-lock"></i><span>Admin</span></a>' +
            '<button class="mobile-menu-toggle" type="button" id="ds-mobile-toggle" aria-label="Toggle Menu" aria-expanded="false">' +
              '<i class="fa-solid fa-bars"></i>' +
            '</button>' +
          '</div>' +
        '</div>' +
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
                '<img src="' + logo + '" alt="' + esc(siteName) + '" width="42" height="42" loading="lazy">' +
                '<div><strong>' + esc(siteName) + '</strong><small>digitalsuchna.com</small></div>' +
              '</div>' +
              '<p style="font-size:13.3px;line-height:1.55;">' + esc(aboutText) + '</p>' +
              '<div class="social-row">' + socialHtml + '</div>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Explore Jobs</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="' + cfg.url('jobs/') + '">All Latest Jobs</a></li>' +
                '<li><a href="' + cfg.url('jobs/?scope=Central') + '">Central Govt Jobs</a></li>' +
                '<li><a href="' + cfg.url('jobs/?scope=State') + '">State-wise Jobs</a></li>' +
                '<li><a href="' + cfg.url('results/') + '">Results</a></li>' +
                '<li><a href="' + cfg.url('admit-cards/') + '">Admit Cards</a></li>' +
                '<li><a href="' + cfg.url('answer-keys/') + '">Answer Keys</a></li>' +
              '</ul>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Information</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="' + cfg.url('admissions/') + '">Admissions</a></li>' +
                '<li><a href="' + cfg.url('syllabus/') + '">Syllabus</a></li>' +
                '<li><a href="' + cfg.url('schemes/') + '">Government Schemes</a></li>' +
                '<li><a href="' + cfg.url('about.html') + '">About Us</a></li>' +
                '<li><a href="' + cfg.url('privacy-policy.html') + '">Privacy Policy</a></li>' +
                '<li><a href="' + cfg.url('disclaimer.html') + '">Disclaimer</a></li>' +
                '<li><a href="' + cfg.url('terms.html') + '">Terms &amp; Conditions</a></li>' +
              '</ul>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Contact Support</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="tel:+91' + esc(phone) + '"><i class="fa-solid fa-phone"></i> +91 ' + esc(phone) + '</a></li>' +
                '<li><a href="mailto:' + esc(email) + '"><i class="fa-solid fa-envelope"></i> ' + esc(email) + '</a></li>' +
                '<li><a href="' + cfg.url('contact.html') + '"><i class="fa-solid fa-message"></i> Contact Form</a></li>' +
                '<li><a href="' + cfg.url('admin/') + '"><i class="fa-solid fa-shield-halved"></i> Admin Dashboard</a></li>' +
              '</ul>' +
            '</div>' +
          '</div>' +
          '<div class="footer-disclaimer">' +
            '<strong>Disclaimer:</strong> Digital Suchna is NOT a government website. Always verify dates, fees, and eligibility on the official department portal before applying.' +
          '</div>' +
        '</div>' +
        '<div class="footer-bottom">' +
          '<div class="container footer-bottom-inner">' +
            '<span>&copy; ' + year + ' <strong>' + esc(siteName) + '</strong>. All rights reserved.</span>' +
            '<span><a href="' + cfg.url('sitemap.xml') + '">XML Sitemap</a> &bull; <a href="' + cfg.url('disclaimer.html') + '">Official Source Policy</a></span>' +
          '</div>' +
        '</div>' +
      '</footer>';
  }

  function applyAdSlots(settings) {
    var enabled = settings && String(settings.adsEnabled).toLowerCase() === 'true';
    document.querySelectorAll('.ad-slot').forEach(function (slot) {
      if (!enabled) { slot.hidden = true; return; }
      var codeKey = slot.getAttribute('data-ad-key');
      var adCode = codeKey && settings[codeKey];
      if (adCode) { slot.hidden = false; slot.innerHTML = adCode; } else { slot.hidden = true; }
    });
  }

  function renderPromoAds(ads, containerEl, placement) {
    if (!containerEl) return;
    var matching = (ads || []).filter(function (a) {
      return String(a.status || 'Published').toLowerCase() === 'published' &&
             String(a.placement || 'Home Top Banner') === placement &&
             a.linkUrl;
    });
    if (!matching.length) {
      containerEl.hidden = true;
      containerEl.innerHTML = '';
      return;
    }
    var ad = matching[0];
    containerEl.hidden = false;
    if (ad.imageUrl) {
      containerEl.innerHTML =
        '<a class="promo-ad-card has-banner" href="' + safeUrl(ad.linkUrl) + '" target="_blank" rel="noopener noreferrer sponsored">' +
          '<span class="promo-ad-label">Sponsored</span>' +
          '<img src="' + safeUrl(ad.imageUrl) + '" alt="' + esc(ad.title || 'Advertisement') + '" loading="lazy">' +
        '</a>';
    } else {
      containerEl.innerHTML =
        '<div class="promo-ad-card">' +
          '<div class="promo-ad-text">' +
            '<h4><span class="promo-ad-label inline">Sponsored</span>' + esc(ad.title) + '</h4>' +
            (ad.description ? '<p>' + esc(ad.description) + '</p>' : '') +
          '</div>' +
          '<a class="btn btn-primary btn-sm" href="' + safeUrl(ad.linkUrl) + '" target="_blank" rel="noopener noreferrer sponsored">' + esc(ad.buttonText || 'Learn More') + ' <i class="fa-solid fa-up-right-from-square"></i></a>' +
        '</div>';
    }
  }

  function initLayout() {
    renderHeader(null, [], [], false);
    renderFooter(null);
    return window.DSApi.fetchBootstrap()
      .then(function (data) {
        if (window.DSThemes && data.settings && data.settings.colorTheme) {
          window.DSThemes.applyTheme(data.settings.colorTheme, true);
        }
        renderHeader(data.settings, data.announcements, data.categories, data.isDemo);
        renderFooter(data.settings);
        applyAdSlots(data.settings);
        renderPromoAds(data.advertisements || [], document.getElementById('ds-ad-home-top'), 'Home Top Banner');
        renderPromoAds(data.advertisements || [], document.getElementById('ds-ad-home-mid'), 'Home Middle Banner');
        renderPromoAds(data.advertisements || [], document.getElementById('ds-ad-footer'), 'Footer Banner');
        document.querySelectorAll('[data-promo-placement="Sidebar / Article"]').forEach(function (el) {
          renderPromoAds(data.advertisements || [], el, 'Sidebar / Article');
        });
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
    renderFooter: renderFooter,
    renderPromoAds: renderPromoAds
  };
})(window);
