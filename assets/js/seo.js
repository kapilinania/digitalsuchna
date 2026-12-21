/**
 * Digital Suchna - Dynamic SEO & Structured Data Helper
 */
(function (window) {
  'use strict';

  function setMeta(attrName, attrVal, content) {
    if (!content) return;
    var el = document.querySelector('meta[' + attrName + '="' + attrVal + '"]');
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrVal);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  }

  function setCanonical(url) {
    if (!url) return;
    var link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  function setJsonLd(id, data) {
    var existing = document.getElementById(id);
    if (existing) existing.remove();
    var script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = id;
    script.textContent = JSON.stringify(data);
    document.head.appendChild(script);
  }

  function applyPageSeo(opts) {
    opts = opts || {};
    var title = opts.title || 'Digital Suchna – Government Jobs, Results & Education Updates';
    var description = opts.description || 'Updates on Indian Government Jobs, Results, Admit Cards, Answer Keys, Admissions, Syllabus & Government Schemes.';
    var canonical = opts.canonical || (window.DS_CONFIG.SITE_DOMAIN + '/');
    var image = opts.image || (window.DS_CONFIG.SITE_DOMAIN + '/assets/images/og-image.png');
    var imageAlt = opts.imageAlt || title;

    document.title = title;
    setMeta('name', 'description', description);
    if (opts.keywords) setMeta('name', 'keywords', opts.keywords);
    setCanonical(canonical);

    setMeta('property', 'og:site_name', 'Digital Suchna');
    setMeta('property', 'og:locale', 'en_IN');
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:type', opts.ogType || 'website');
    setMeta('property', 'og:url', canonical);
    setMeta('property', 'og:image', image);
    setMeta('property', 'og:image:secure_url', image);
    setMeta('property', 'og:image:alt', imageAlt);
    if (/\.png(\?|$)/i.test(image)) {
      setMeta('property', 'og:image:type', 'image/png');
    }

    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    setMeta('name', 'twitter:image', image);
    setMeta('name', 'twitter:image:alt', imageAlt);
  }

  function addOrganizationSchema(settings) {
    settings = settings || {};
    var siteUrl = (settings.siteUrl || 'https://digitalsuchna.com').replace(/\/+$/, '');
    setJsonLd('ds-ld-org', {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: settings.siteName || 'Digital Suchna',
      alternateName: 'digitalsuchna.com',
      url: siteUrl + '/',
      logo: {
        '@type': 'ImageObject',
        url: siteUrl + '/assets/logo/logo.png',
        width: 512,
        height: 512
      },
      image: siteUrl + '/assets/images/og-image.png',
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+91-' + (settings.contactPhone || '9772395237'),
        email: settings.contactEmail || 'Jmdemitra2022@gmail.com',
        contactType: 'customer support',
        areaServed: 'IN',
        availableLanguage: ['en', 'hi']
      }
    });
  }

  function addWebsiteSchema(settings) {
    settings = settings || {};
    var siteUrl = (settings.siteUrl || 'https://digitalsuchna.com').replace(/\/+$/, '');
    setJsonLd('ds-ld-website', {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: settings.siteName || 'Digital Suchna',
      url: siteUrl + '/',
      inLanguage: ['en-IN', 'hi-IN'],
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: siteUrl + '/search.html?q={search_term_string}'
        },
        'query-input': 'required name=search_term_string'
      }
    });
  }

  function addBreadcrumbSchema(items) {
    setJsonLd('ds-ld-breadcrumb', {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items.map(function (it, idx) {
        return {
          '@type': 'ListItem',
          position: idx + 1,
          name: it.name,
          item: it.url
        };
      })
    });
  }

  function addArticleSchema(article) {
    if (!article) return;
    setJsonLd('ds-ld-article', {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.seoTitle || article.title,
      description: article.metaDescription || article.shortDescription || '',
      image: article.featuredImage || 'https://digitalsuchna.com/assets/images/og-image.png',
      datePublished: article.publishedAt || '',
      dateModified: article.updatedAt || article.publishedAt || '',
      author: { '@type': 'Organization', name: article.author || 'Digital Suchna' },
      publisher: {
        '@type': 'Organization',
        name: 'Digital Suchna',
        logo: { '@type': 'ImageObject', url: 'https://digitalsuchna.com/assets/logo/logo.png', width: 512, height: 512 }
      },
      mainEntityOfPage: window.DS_CONFIG.canonicalArticleUrl(article.slug)
    });
  }

  function addJobPostingSchema(job) {
    if (!job || job.isSample) return;
    setJsonLd('ds-ld-job', {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: job.postName || job.recruitmentName,
      description: job.importantInstructions || job.vacancyDetails || job.recruitmentName,
      datePosted: job.publishedAt || job.applicationStartDate || '',
      validThrough: job.applicationLastDate || '',
      hiringOrganization: {
        '@type': 'Organization',
        name: job.organizationName,
        sameAs: job.officialWebsiteUrl || 'https://digitalsuchna.com',
        logo: 'https://digitalsuchna.com/assets/logo/logo.png'
      },
      jobLocation: {
        '@type': 'Place',
        address: { '@type': 'PostalAddress', addressCountry: 'IN' }
      }
    });
  }

  window.DSSeo = {
    applyPageSeo: applyPageSeo,
    addOrganizationSchema: addOrganizationSchema,
    addWebsiteSchema: addWebsiteSchema,
    addBreadcrumbSchema: addBreadcrumbSchema,
    addArticleSchema: addArticleSchema,
    addJobPostingSchema: addJobPostingSchema
  };
})(window);
