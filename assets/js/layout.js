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
    { label: 'E - Service Form', href: 'e-service-form/', key: 'e-service-form' },
    {
      label: 'Tools',
      href: 'tools/',
      key: 'tools',
      icon: 'fa-solid fa-wand-magic-sparkles',
      children: [
        { label: 'Image to PDF', desc: 'JPG, PNG, WebP to PDF fast', href: 'tools/image-to-pdf/', icon: 'fa-solid fa-file-pdf' },
        { label: 'Passport Photo Maker', desc: 'Auto size & printable sheet', href: 'tools/passport-photo-maker/', icon: 'fa-solid fa-id-badge' },
        { label: 'All Free Tools', desc: 'Browse all online utilities', href: 'tools/', icon: 'fa-solid fa-grid-2' }
      ]
    },
    { label: 'Videos', href: 'index.html#videos', key: 'videos' }
  ];

  function getActiveKey() {
    var path = (window.location.pathname || '').toLowerCase();
    var qs = (window.location.search || '').toLowerCase();
    if (path.indexOf('/tools/') !== -1) return 'tools';
    if (path.indexOf('/e-service-form/') !== -1) return 'e-service-form';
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

  function renderHeader(settings, announcements, categories, isDemo, articles) {
    var container = document.getElementById('ds-header');
    if (!container) return;

    var siteName = (settings && settings.siteName) || cfg.SITE_NAME;
    var tagline = (settings && settings.siteTagline) || 'Rajasthan & Central Jobs';
    var logo = (settings && settings.logoUrl) ? safeUrl(cfg.url(settings.logoUrl)) : cfg.url(cfg.LOGO_PATH);
    var activeKey = getActiveKey();

    // Build Latest Blogs + Active Announcements Marquee (placed directly BELOW navbar!)
    var tickerEntries = [];
    (articles || []).filter(function (a) { return String(a.status || 'Published').toLowerCase() === 'published'; }).slice(0, 8).forEach(function (a) {
      tickerEntries.push({
        title: a.title,
        linkUrl: cfg.articleUrl(a.slug, false),
        isBlog: true
      });
    });
    (announcements || []).filter(function (a) { return a.status !== 'Draft'; }).forEach(function (a) {
      tickerEntries.push({
        title: a.title,
        linkUrl: a.linkUrl ? cfg.url(a.linkUrl) : '#',
        isBlog: false
      });
    });
    // Always include featured guide in marquee if not already added from Sheets
    if (!tickerEntries.some(function (t) { return String(t.linkUrl).indexOf('railway-group-d-recruitment') !== -1; })) {
      tickerEntries.push({
        title: 'Railway RRB Group D (Level-1) Guide: Vacancy, Pattern, PET, Salary & FAQs',
        linkUrl: cfg.url('railway-group-d-recruitment/'),
        isBlog: true
      });
    }

    var tickerBarHtml = '';
    if (tickerEntries.length) {
      var tickerHtml = tickerEntries.concat(tickerEntries).map(function (t) {
        return '<a class="announcement-item" href="' + safeUrl(t.linkUrl) + '">' +
                 '<span class="announcement-dot"></span>' + esc(t.title) +
               '</a>';
      }).join('');
      tickerBarHtml =
        '<div class="announcement-bar" role="region" aria-label="Latest Blogs Marquee">' +
          '<div class="container announcement-inner">' +
            '<span class="announcement-badge"><i class="fa-solid fa-fire"></i> Latest Blogs</span>' +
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
      if (n.children && n.children.length) {
        var subHtml = n.children.map(function (c) {
          var cIcon = c.icon === 'fa-solid fa-grid-2' ? 'fa-solid fa-grip' : c.icon;
          return '<a class="nav-dropdown-item" href="' + cfg.url(c.href) + '">' +
                   '<span class="nav-dd-icon"><i class="' + esc(cIcon) + '"></i></span>' +
                   '<span class="nav-dd-text"><strong>' + esc(c.label) + '</strong><small>' + esc(c.desc || '') + '</small></span>' +
                 '</a>';
        }).join('');
        return '<li class="nav-has-dropdown">' +
                 '<button type="button" class="nav-dropdown-trigger ' + activeClass + '" aria-expanded="false" aria-haspopup="true">' +
                   (n.icon ? '<i class="' + esc(n.icon) + '" style="font-size:12px;"></i> ' : '') +
                   esc(n.label) + ' <i class="fa-solid fa-chevron-down nav-caret"></i>' +
                 '</button>' +
                 '<div class="nav-dropdown" role="menu">' + subHtml + '</div>' +
               '</li>';
      }
      return '<li><a class="' + activeClass + '" href="' + href + '">' + esc(n.label) + '</a></li>';
    }).join('');

    var brandParts = siteName.split(' ');
    var brandDisplay = brandParts.length > 1
      ? esc(brandParts[0]) + ' <span>' + esc(brandParts.slice(1).join(' ')) + '</span>'
      : esc(siteName);

    container.innerHTML =
      demoHtml +
      '<header class="site-header">' +
        '<div class="container header-inner">' +
          '<a class="brand" href="' + cfg.url('') + '">' +
            '<span class="brand-logo-wrap"><img src="' + logo + '" alt="' + esc(siteName) + '" width="44" height="44"></span>' +
            '<span>' +
              '<span class="brand-name">' + brandDisplay + '</span>' +
              '<span class="brand-tagline">' + esc(tagline.length > 40 ? 'Rajasthan & Central Jobs' : tagline) + '</span>' +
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
      '</header>' +
      tickerBarHtml;

    var toggle = document.getElementById('ds-mobile-toggle');
    var nav = document.getElementById('ds-main-nav');
    if (toggle && nav) {
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
      });
    }

    container.querySelectorAll('.nav-has-dropdown').forEach(function (dd) {
      var trigger = dd.querySelector('.nav-dropdown-trigger');
      if (!trigger) return;
      trigger.addEventListener('click', function (e) {
        e.stopPropagation();
        var willOpen = !dd.classList.contains('open');
        container.querySelectorAll('.nav-has-dropdown.open').forEach(function (other) {
          other.classList.remove('open');
          var t = other.querySelector('.nav-dropdown-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
        dd.classList.toggle('open', willOpen);
        trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
    });

    if (!window.__dsNavOutsideBound) {
      window.__dsNavOutsideBound = true;
      document.addEventListener('click', function () {
        document.querySelectorAll('.nav-has-dropdown.open').forEach(function (dd) {
          dd.classList.remove('open');
          var t = dd.querySelector('.nav-dropdown-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          document.querySelectorAll('.nav-has-dropdown.open').forEach(function (dd) {
            dd.classList.remove('open');
            var t = dd.querySelector('.nav-dropdown-trigger');
            if (t) t.setAttribute('aria-expanded', 'false');
          });
        }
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
              '<h3>Free Online Tools</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="' + cfg.url('tools/') + '">All Free Tools</a></li>' +
                '<li><a href="' + cfg.url('tools/image-to-pdf/') + '">Image to PDF Converter</a></li>' +
                '<li><a href="' + cfg.url('tools/passport-photo-maker/') + '">Passport Photo Maker</a></li>' +
                '<li><a href="' + cfg.url('e-service-form/') + '">E - Service Form</a></li>' +
                '<li><a href="' + cfg.url('admissions/') + '">Admissions</a></li>' +
                '<li><a href="' + cfg.url('syllabus/') + '">Syllabus</a></li>' +
                '<li><a href="' + cfg.url('schemes/') + '">Government Schemes</a></li>' +
              '</ul>' +
            '</div>' +
            '<div class="footer-col">' +
              '<h3>Contact &amp; Legal</h3>' +
              '<ul class="footer-links">' +
                '<li><a href="tel:+91' + esc(phone) + '"><i class="fa-solid fa-phone"></i> +91 ' + esc(phone) + '</a></li>' +
                '<li><a href="mailto:' + esc(email) + '"><i class="fa-solid fa-envelope"></i> ' + esc(email) + '</a></li>' +
                '<li><a href="' + cfg.url('contact.html') + '"><i class="fa-solid fa-message"></i> Contact Form</a></li>' +
                '<li><a href="' + cfg.url('about.html') + '">About Us</a></li>' +
                '<li><a href="' + cfg.url('privacy-policy.html') + '">Privacy Policy</a></li>' +
                '<li><a href="' + cfg.url('disclaimer.html') + '">Disclaimer</a></li>' +
                '<li><a href="' + cfg.url('terms.html') + '">Terms &amp; Conditions</a></li>' +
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

  function isAdInSchedule(ad) {
    var today = new Date().toISOString().slice(0, 10);
    if (ad.startDate && String(ad.startDate).slice(0, 10) > today) return false;
    if (ad.endDate && String(ad.endDate).slice(0, 10) < today) return false;
    return true;
  }

  function injectHtmlWithScripts(container, html) {
    container.innerHTML = html;
    container.querySelectorAll('script').forEach(function (oldScript) {
      var s = document.createElement('script');
      for (var i = 0; i < oldScript.attributes.length; i++) {
        s.setAttribute(oldScript.attributes[i].name, oldScript.attributes[i].value);
      }
      s.textContent = oldScript.textContent;
      oldScript.parentNode.replaceChild(s, oldScript);
    });
  }

  function renderPromoAds(ads, containerEl, placement, categorySlug) {
    if (!containerEl) return;
    var matching = (ads || []).filter(function (a) {
      if (String(a.status || 'Published').toLowerCase() !== 'published') return false;
      if (!isAdInSchedule(a)) return false;
      var pl = String(a.placement || 'Home - Top (Below Hero)');
      if (pl !== placement) return false;
      var targetCat = String(a.targetCategory || 'all').toLowerCase();
      if (targetCat !== 'all' && categorySlug && targetCat !== String(categorySlug).toLowerCase()) return false;
      return a.adType === 'Embed Code' ? Boolean(a.embedCode) : Boolean(a.linkUrl);
    });
    if (!matching.length) {
      containerEl.hidden = true;
      containerEl.innerHTML = '';
      return;
    }
    var ad = matching[0];
    containerEl.hidden = false;
    if (ad.adType === 'Embed Code' && ad.embedCode) {
      containerEl.innerHTML = '<div class="promo-ad-card" style="display:block;padding:12px;"><div style="margin-bottom:6px;"><span class="promo-ad-label inline">Sponsored</span></div><div class="promo-embed-slot"></div></div>';
      injectHtmlWithScripts(containerEl.querySelector('.promo-embed-slot'), ad.embedCode);
      return;
    }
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

  function injectTrackingAndHeadScripts(settings) {
    if (!settings) return;
    // Meta Pixel ID (WordPress-style plug-and-play)
    var pixelId = String(settings.metaPixelId || '').replace(/[^0-9]/g, '');
    if (pixelId && !window.__dsPixelLoaded) {
      window.__dsPixelLoaded = true;
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', pixelId);
      window.fbq('track', 'PageView');
    }
    // Google Analytics 4 (G-XXXXXXXXXX)
    var gaId = String(settings.gaMeasurementId || '').trim();
    if (/^G-[A-Z0-9]+$/i.test(gaId) && !window.__dsGaLoaded) {
      window.__dsGaLoaded = true;
      var gaScript = document.createElement('script');
      gaScript.async = true;
      gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
      document.head.appendChild(gaScript);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', gaId);
    }
    // Custom global <head> code (AdSense Auto-Ads / Meta domain verification)
    if (settings.headCustomCode && !window.__dsHeadCustomLoaded) {
      window.__dsHeadCustomLoaded = true;
      var holder = document.createElement('div');
      injectHtmlWithScripts(holder, settings.headCustomCode);
      while (holder.firstChild) document.head.appendChild(holder.firstChild);
    }
  }

  var shellRendered = false;
  var lastHeaderSig = '';
  var lastFooterSig = '';

  function quickSig(obj) {
    try { return JSON.stringify(obj); } catch (e) { return String(Date.now()); }
  }

  function initShell() {
    if (shellRendered) return;
    shellRendered = true;
    renderHeader(null, [], [], false, []);
    renderFooter(null);
  }

  function applyBootstrapExtras(data) {
    var settings = data.settings || {};
    var ads = data.advertisements || [];
    applyAdSlots(settings);
    renderPromoAds(ads, document.getElementById('ds-ad-home-top'), 'Home - Top (Below Hero)');
    renderPromoAds(ads, document.getElementById('ds-ad-home-after-jobs'), 'Home - After Jobs');
    renderPromoAds(ads, document.getElementById('ds-ad-home-mid'), 'Home - Middle (Before Yojanas)');
    renderPromoAds(ads, document.getElementById('ds-ad-footer'), 'Home - Before Footer');
    if (document.getElementById('ds-ad-footer') && document.getElementById('ds-ad-footer').hidden) {
      renderPromoAds(ads, document.getElementById('ds-ad-footer'), 'All Pages (Global Footer)');
    }
    document.querySelectorAll('[data-promo-placement]').forEach(function (el) {
      renderPromoAds(ads, el, el.getAttribute('data-promo-placement'));
    });
    if (window.DSSeo) {
      window.DSSeo.addOrganizationSchema(settings);
      if (window.DSSeo.addWebsiteSchema) window.DSSeo.addWebsiteSchema(settings);
    }
    injectTrackingAndHeadScripts(settings);
  }

  function applyBootstrapData(data, deferExtras) {
    if (window.DSThemes && data.settings && data.settings.colorTheme) {
      window.DSThemes.applyTheme(data.settings.colorTheme, true);
    }
    var hSig = quickSig([data.settings && data.settings.siteName, data.settings && data.settings.siteTagline, data.settings && data.settings.logoUrl, data.isDemo, (data.announcements || []).length, (data.categories || []).length, (data.articles || []).slice(0, 8).map(function (a) { return a.slug + a.title; })]);
    if (hSig !== lastHeaderSig) {
      lastHeaderSig = hSig;
      renderHeader(data.settings, data.announcements, data.categories, data.isDemo, data.articles);
    }
    var fSig = quickSig(data.settings || {});
    if (fSig !== lastFooterSig) {
      lastFooterSig = fSig;
      renderFooter(data.settings);
    }

    var runExtras = function () { applyBootstrapExtras(data); };
    if (deferExtras && window.DSPerf && window.DSPerf.whenIdle) {
      window.DSPerf.whenIdle(runExtras, 1400);
    } else if (deferExtras) {
      window.setTimeout(runExtras, 160);
    } else {
      runExtras();
    }
  }

  function initLayout(opts) {
    opts = opts || {};
    var deferExtras = opts.deferExtras !== false;
    initShell();
    return window.DSApi.fetchBootstrap({
      onUpdate: function (fresh) {
        applyBootstrapData(fresh, true);
        if (typeof opts.onUpdate === 'function') opts.onUpdate(fresh);
      }
    })
      .then(function (data) {
        applyBootstrapData(data, deferExtras);
        return data;
      })
      .catch(function (err) {
        console.error('Digital Suchna API error:', err);
        var banner = document.getElementById('ds-api-error');
        if (banner) {
          banner.hidden = false;
          banner.textContent = 'Unable to load live updates right now. Please try refreshing in a moment.';
        }
        return { isDemo: false, settings: {}, categories: [], announcements: [], jobs: [], results: [], admitCards: [], answerKeys: [], admissions: [], articles: [], forms: [] };
      });
  }

  window.DSLayout = {
    initShell: initShell,
    initLayout: initLayout,
    renderHeader: renderHeader,
    renderFooter: renderFooter,
    renderPromoAds: renderPromoAds
  };
})(window);
