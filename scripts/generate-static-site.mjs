/**
 * Digital Suchna - Automated Static SEO Page & Sitemap Generator
 * ---------------------------------------------------------------------------
 * Fetches published Articles and JobNotifications from your public Google
 * Apps Script Web App API and pre-renders standalone SEO-friendly HTML files
 * at /<slug>/index.html plus updates /sitemap.xml so every article is 100%
 * indexable by Google Search on GitHub Pages without relying solely on JS.
 *
 * Usage:
 *   DS_API_URL="https://script.google.com/macros/s/.../exec" node scripts/generate-static-site.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const API_URL = (process.env.DS_API_URL || '').trim();
const ROOT = process.cwd();
const DOMAIN = 'https://digitalsuchna.com';

if (!API_URL) {
  console.log('DS_API_URL not set. Skipping static SEO page generation.');
  process.exit(0);
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeUrl = (u) => {
  const s = String(u ?? '').trim();
  return /^(https?:\/\/|mailto:|tel:|\/|\.\/|\.\.\/)/i.test(s) ? s : '#';
};

// Strip <script>, <style>, <iframe>, and inline on* event handlers for safe static rendering
function cleanRichHtml(html) {
  return String(html || '')
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '#');
}

function safeSlugDir(slug) {
  const clean = String(slug || '').toLowerCase().trim().replace(/[^a-z0-9-]/g, '');
  const reserved = new Set(['admin', 'assets', 'images', 'jobs', 'results', 'admit-cards', 'answer-keys', 'admissions', 'syllabus', 'schemes', 'news', 'tools', 'article-template', 'scripts', 'google-apps-script']);
  if (!clean || reserved.has(clean)) return null;
  return clean;
}

const GTM_SNIPPET = `  <!-- Google Tag Manager / Analytics -->
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NHX3PFTJ"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
  </script>`;

const FAVICON_TAGS = `  <link rel="icon" type="image/png" sizes="48x48" href="../assets/logo/favicon-48x48.png">
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/logo/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="../assets/logo/favicon-16x16.png">
  <link rel="icon" type="image/png" sizes="192x192" href="../assets/logo/favicon.png">
  <link rel="shortcut icon" type="image/x-icon" href="../favicon.ico">
  <link rel="apple-touch-icon" sizes="180x180" href="../assets/logo/apple-touch-icon.png">
  <link rel="manifest" href="../site.webmanifest">
  <meta name="theme-color" content="#0b1f3a">`;

function renderArticlePage(article) {
  const canonical = `${DOMAIN}/${article.slug}/`;
  const title = article.seoTitle || `${article.title} | Digital Suchna`;
  const desc = article.metaDescription || article.shortDescription || '';
  const ogImage = article.featuredImage ? safeUrl(article.featuredImage) : `${DOMAIN}/assets/images/og-image.png`;
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description: desc,
    image: ogImage,
    datePublished: article.publishedAt || '',
    dateModified: article.updatedAt || article.publishedAt || '',
    author: { '@type': 'Organization', name: article.author || 'Digital Suchna' },
    publisher: {
      '@type': 'Organization',
      name: 'Digital Suchna',
      logo: { '@type': 'ImageObject', url: `${DOMAIN}/assets/logo/logo.png`, width: 512, height: 512 }
    },
    mainEntityOfPage: canonical
  }).replace(/</g, '\\u003c');

  let linksHtml = '';
  try {
    const links = typeof article.importantLinks === 'string'
      ? JSON.parse(article.importantLinks || '[]')
      : (article.importantLinks || []);
    if (Array.isArray(links) && links.length) {
      linksHtml = `<h2>Important Links</h2><table class="links-table"><thead><tr><th>Link Name</th><th>Action</th></tr></thead><tbody>${
        links.map((l) => `<tr><td>${esc(l.label)}</td><td><a class="btn btn-primary btn-sm" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">Open Link</a></td></tr>`).join('')
      }</tbody></table>`;
    }
  } catch {}

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${GTM_SNIPPET}
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  ${article.keywords ? `<meta name="keywords" content="${esc(article.keywords)}">` : ''}
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${esc(canonical)}">
${FAVICON_TAGS}
  <meta property="og:site_name" content="Digital Suchna">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta property="og:image:secure_url" content="${esc(ogImage)}">
  <meta property="og:image:alt" content="${esc(article.title)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${esc(ogImage)}">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" crossorigin="anonymous">
  <link rel="stylesheet" href="../assets/css/style.css?v=20261226a">
  <link rel="stylesheet" href="../assets/css/responsive.css">
  <script type="application/ld+json">${ld}</script>
</head>
<body>
  <div id="ds-header"></div>
  <main>
    <div class="container">
      <nav class="breadcrumb"><a href="../">Home</a><span class="sep">/</span><a href="../news/">Updates</a><span class="sep">/</span><span>${esc(article.title)}</span></nav>
      <article class="article-surface" style="margin-bottom:28px;">
        <span class="badge badge-navy">${esc(String(article.categorySlug || 'Update').replace(/-/g, ' '))}</span>
        <h1 class="article-title">${esc(article.title)}</h1>
        <div class="article-meta-bar">
          <span>Published: ${esc(String(article.publishedAt || '').slice(0, 10))}</span>
          <span>Updated: ${esc(String(article.updatedAt || article.publishedAt || '').slice(0, 10))}</span>
        </div>
        ${article.featuredImage ? `<img class="article-featured-img" src="${esc(safeUrl(article.featuredImage))}" alt="${esc(article.title)}">` : ''}
        ${article.shortDescription ? `<div class="article-summary-box"><strong>Quick Summary:</strong> ${esc(article.shortDescription)}</div>` : ''}
        <div class="article-content">${cleanRichHtml(article.contentHtml)}${linksHtml}</div>
        <div class="disclaimer-box"><strong>Official Source Note:</strong> Always verify details on the official website before taking action.</div>
      </article>
    </div>
  </main>
  <div id="ds-footer"></div>
  <script>window.DS_BASE_PATH = '../';</script>
  <script src="../assets/js/config.js"></script><script src="../assets/js/sanitize.js?v=20261226a"></script><script src="../assets/js/demo-data.js"></script><script src="../assets/js/api.js"></script><script src="../assets/js/seo.js"></script><script src="../assets/js/layout.js"></script>
  <script>document.addEventListener('DOMContentLoaded', function(){ window.DSLayout.initLayout(); });</script>
</body>
</html>
`;
}

function renderJobPage(job) {
  const canonical = `${DOMAIN}/${job.slug}/`;
  const title = `${job.recruitmentName || job.postName} | Digital Suchna`;
  const desc = `${job.organizationName} – ${job.postName || ''}. Vacancies: ${job.totalVacancies || 'Refer Notice'}. Last Date: ${job.applicationLastDate || 'Refer Notice'}.`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
${GTM_SNIPPET}
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${esc(canonical)}">
${FAVICON_TAGS}
  <meta property="og:site_name" content="Digital Suchna">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${DOMAIN}/assets/images/og-image.png">
  <meta property="og:image:secure_url" content="${DOMAIN}/assets/images/og-image.png">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(title)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${DOMAIN}/assets/images/og-image.png">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" crossorigin="anonymous">
  <link rel="stylesheet" href="../assets/css/style.css?v=20261226a">
  <link rel="stylesheet" href="../assets/css/responsive.css">
</head>
<body>
  <div id="ds-header"></div>
  <main>
    <div class="container">
      <nav class="breadcrumb"><a href="../">Home</a><span class="sep">/</span><a href="../jobs/">Latest Jobs</a><span class="sep">/</span><span>${esc(job.recruitmentName || job.postName)}</span></nav>
      <article class="article-surface" style="margin-bottom:28px;">
        <span class="badge badge-orange">Recruitment Notification</span>
        <h1 class="article-title">${esc(job.recruitmentName || job.postName)}</h1>
        <div class="article-meta-bar"><span>Organization: ${esc(job.organizationName)}</span><span>Last Date: ${esc(job.applicationLastDate)}</span></div>
        <table class="ds-table" style="border:1px solid #dce3ee;margin-bottom:18px;">
          <tbody>
            <tr><th>Organization</th><td>${esc(job.organizationName)}</td></tr>
            <tr><th>Post Name</th><td>${esc(job.postName)}</td></tr>
            <tr><th>Total Vacancies</th><td>${esc(job.totalVacancies)}</td></tr>
            <tr><th>Qualification</th><td>${esc(job.qualification)}</td></tr>
            <tr><th>Application Start</th><td>${esc(job.applicationStartDate)}</td></tr>
            <tr><th>Application Last Date</th><td>${esc(job.applicationLastDate)}</td></tr>
            <tr><th>Fee</th><td>${esc(job.applicationFee)}</td></tr>
            <tr><th>Age Limit</th><td>${esc(job.ageLimit)}</td></tr>
            <tr><th>Selection Process</th><td>${esc(job.selectionProcess)}</td></tr>
            <tr><th>Salary</th><td>${esc(job.salary)}</td></tr>
          </tbody>
        </table>
        <div class="article-content">
          <h2>Vacancy Details</h2><p>${esc(job.vacancyDetails)}</p>
          <h2>How to Apply</h2><p>${esc(job.howToApply)}</p>
          <h2>Required Documents</h2><p>${esc(job.requiredDocuments)}</p>
          <h2>Important Links</h2>
          <table class="links-table"><tbody>
            ${job.applyOnlineUrl ? `<tr><td>Apply Online</td><td><a class="btn btn-primary btn-sm" href="${esc(safeUrl(job.applyOnlineUrl))}" target="_blank" rel="noopener noreferrer">Apply Now</a></td></tr>` : ''}
            ${job.notificationPdfUrl ? `<tr><td>Official Notification PDF</td><td><a class="btn btn-navy btn-sm" href="${esc(safeUrl(job.notificationPdfUrl))}" target="_blank" rel="noopener noreferrer">Download PDF</a></td></tr>` : ''}
            ${job.officialWebsiteUrl ? `<tr><td>Official Website</td><td><a class="btn btn-outline btn-sm" href="${esc(safeUrl(job.officialWebsiteUrl))}" target="_blank" rel="noopener noreferrer">Visit Portal</a></td></tr>` : ''}
          </tbody></table>
        </div>
        <div class="disclaimer-box"><strong>Source Verification:</strong> Verify all details directly on the official portal before applying.</div>
      </article>
    </div>
  </main>
  <div id="ds-footer"></div>
  <script>window.DS_BASE_PATH = '../';</script>
  <script src="../assets/js/config.js"></script><script src="../assets/js/sanitize.js?v=20261226a"></script><script src="../assets/js/demo-data.js"></script><script src="../assets/js/api.js"></script><script src="../assets/js/seo.js"></script><script src="../assets/js/layout.js"></script>
  <script>document.addEventListener('DOMContentLoaded', function(){ window.DSLayout.initLayout(); });</script>
</body>
</html>
`;
}

async function main() {
  const sep = API_URL.includes('?') ? '&' : '?';
  const res = await fetch(`${API_URL}${sep}action=getBootstrap`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`API HTTP ${res.status}`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'API returned error');

  const { articles = [], jobs = [] } = json.data || {};
  const today = new Date().toISOString().slice(0, 10);
  const sitemapUrls = [
    { loc: `${DOMAIN}/`, lastmod: today, priority: '1.0' },
    ...['/jobs/', '/results/', '/admit-cards/', '/answer-keys/', '/admissions/', '/syllabus/', '/schemes/', '/news/', '/e-service-form/', '/tools/', '/tools/image-to-pdf/', '/tools/passport-photo-maker/'].map((p) => ({
      loc: `${DOMAIN}${p}`, lastmod: today, priority: '0.8'
    })),
    ...['/about.html', '/contact.html', '/privacy-policy.html', '/disclaimer.html', '/terms.html'].map((p) => ({
      loc: `${DOMAIN}${p}`, lastmod: today, priority: '0.5'
    }))
  ];

  let generated = 0;
  for (const art of articles) {
    const dirName = safeSlugDir(art.slug);
    if (!dirName) continue;
    const outDir = path.join(ROOT, dirName);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), renderArticlePage(art), 'utf8');
    sitemapUrls.push({ loc: `${DOMAIN}/${dirName}/`, lastmod: String(art.updatedAt || art.publishedAt || today).slice(0, 10), priority: '0.7' });
    generated++;
  }

  for (const job of jobs) {
    const dirName = safeSlugDir(job.slug);
    if (!dirName) continue;
    const outDir = path.join(ROOT, dirName);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), renderJobPage(job), 'utf8');
    sitemapUrls.push({ loc: `${DOMAIN}/${dirName}/`, lastmod: String(job.updatedAt || job.publishedAt || today).slice(0, 10), priority: '0.8' });
    generated++;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    sitemapUrls.map((u) => `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${esc(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')
  }\n</urlset>\n`;
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml, 'utf8');
  console.log(`Generated ${generated} static SEO pages and updated sitemap.xml (${sitemapUrls.length} URLs).`);
}

main().catch((err) => {
  console.error('Static generation failed:', err);
  process.exit(1);
});
