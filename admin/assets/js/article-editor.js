(function () {
  'use strict';

  var quill;
  var editingId = '';
  var links = [];
  var slugTouched = false;

  function renderLinksRows() {
    var box = document.getElementById('important-links-list');
    if (!links.length) {
      box.innerHTML = '<p class="form-hint">No important links added yet.</p>';
      return;
    }
    box.innerHTML = links.map(function (l, i) {
      return '<div class="form-grid-2" style="margin-bottom:8px;align-items:center;grid-template-columns:1fr 1.2fr auto;">' +
        '<input type="text" class="form-control" data-idx="' + i + '" data-k="label" value="' + window.DSSanitize.escapeHtml(l.label) + '" placeholder="Label (e.g. Official PDF)">' +
        '<input type="url" class="form-control" data-idx="' + i + '" data-k="url" value="' + window.DSSanitize.escapeHtml(l.url) + '" placeholder="https://...">' +
        '<button type="button" class="btn btn-danger btn-sm" data-rm="' + i + '"><i class="fa-solid fa-xmark"></i></button>' +
      '</div>';
    }).join('');
  }

  function collectFormPayload(overrideStatus) {
    var title = document.getElementById('art-title').value.trim();
    var slug = document.getElementById('art-slug').value.trim() || window.DSSanitize.slugify(title);
    var status = overrideStatus || document.getElementById('art-status').value;
    var cleanLinks = links.filter(function (l) { return l.label.trim() && l.url.trim(); });

    return {
      id: editingId,
      title: title,
      slug: slug,
      categorySlug: document.getElementById('art-category').value,
      shortDescription: document.getElementById('art-excerpt').value.trim(),
      contentHtml: quill ? quill.root.innerHTML : '',
      featuredImage: document.getElementById('art-image').value.trim(),
      youtubeUrl: (document.getElementById('art-youtube') || {}).value ? document.getElementById('art-youtube').value.trim() : '',
      seoTitle: document.getElementById('art-seo-title').value.trim(),
      metaDescription: document.getElementById('art-meta-desc').value.trim(),
      keywords: document.getElementById('art-keywords').value.trim(),
      tags: document.getElementById('art-tags').value.trim(),
      importantLinks: JSON.stringify(cleanLinks),
      isFeatured: document.getElementById('art-featured').checked,
      isBreaking: document.getElementById('art-breaking').checked,
      author: document.getElementById('art-author').value.trim() || 'Digital Suchna',
      status: status,
      scheduledAt: document.getElementById('art-scheduled').value
    };
  }

  function saveArticle(overrideStatus) {
    var payload = collectFormPayload(overrideStatus);
    if (!payload.title) {
      window.DSAdminUI.toast('Please enter an article title.', 'error');
      return;
    }
    if (!window.DSAdminApi.isConfigured()) {
      window.DSAdminUI.toast('Connect Google Apps Script URL in assets/js/config.js first.', 'error');
      return;
    }

    window.DSAdminApi.call('saveArticle', payload)
      .then(function (data) {
        editingId = data.article.id;
        document.getElementById('art-slug').value = data.article.slug;
        document.getElementById('art-status').value = data.article.status;
        window.DSAdminUI.toast('Article saved (' + data.article.status + ')!', 'success');
      })
      .catch(function (err) {
        window.DSAdminUI.toast('Save failed: ' + err.message, 'error');
      });
  }

  function populateEditor(a) {
    editingId = a.id || '';
    document.getElementById('art-title').value = a.title || '';
    document.getElementById('art-slug').value = a.slug || '';
    slugTouched = true;
    document.getElementById('art-category').value = a.categorySlug || 'education-news';
    document.getElementById('art-excerpt').value = a.shortDescription || '';
    if (quill) quill.clipboard.dangerouslyPasteHTML(window.DSSanitize.sanitizeHtml(a.contentHtml || ''));
    document.getElementById('art-image').value = a.featuredImage || '';
    var ytEl = document.getElementById('art-youtube');
    if (ytEl) ytEl.value = a.youtubeUrl || '';
    document.getElementById('art-seo-title').value = a.seoTitle || '';
    document.getElementById('art-meta-desc').value = a.metaDescription || '';
    document.getElementById('art-keywords').value = a.keywords || '';
    document.getElementById('art-tags').value = a.tags || '';
    document.getElementById('art-author').value = a.author || 'Digital Suchna';
    document.getElementById('art-status').value = a.status || 'Draft';
    document.getElementById('art-scheduled').value = a.scheduledAt ? String(a.scheduledAt).slice(0, 16) : '';
    document.getElementById('art-featured').checked = a.isFeatured === true || String(a.isFeatured).toLowerCase() === 'true';
    document.getElementById('art-breaking').checked = a.isBreaking === true || String(a.isBreaking).toLowerCase() === 'true';
    try { links = JSON.parse(a.importantLinks || '[]'); } catch (e) { links = []; }
    if (!Array.isArray(links)) links = [];
    renderLinksRows();
  }

  function insertSnippet(html) {
    if (!quill) return;
    var range = quill.getSelection(true) || { index: quill.getLength(), length: 0 };
    quill.clipboard.dangerouslyPasteHTML(range.index, html);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var params = new URLSearchParams(window.location.search);
    var idParam = params.get('id') || '';
    window.DSAdminUI.mountShell('add-article', idParam ? 'Edit Article' : 'Add New Article');

    if (window.Quill) {
      quill = new window.Quill('#quill-editor', {
        theme: 'snow',
        placeholder: 'Write full article content in English or Hindi...',
        modules: {
          toolbar: [
            [{ header: [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ list: 'ordered' }, { list: 'bullet' }],
            ['blockquote', 'link', 'image'],
            ['clean']
          ]
        }
      });
    }

    document.getElementById('art-title').addEventListener('input', function () {
      if (!slugTouched) {
        document.getElementById('art-slug').value = window.DSSanitize.slugify(this.value);
      }
    });
    document.getElementById('art-slug').addEventListener('input', function () {
      slugTouched = Boolean(this.value.trim());
    });

    function extractYtId(url) {
      var m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      return m ? m[1] : '';
    }

    // Quick Rich Content Helpers (WordPress-style)
    document.getElementById('btn-ins-yt').addEventListener('click', function () {
      var u = window.prompt('Paste YouTube Video URL (youtube.com/watch?v=... or youtu.be/...):', 'https://');
      var id = extractYtId(u);
      if (!id) { if (u) window.DSAdminUI.toast('Please enter a valid YouTube link.', 'error'); return; }
      insertSnippet('<p><div class="video-embed-wrap"><iframe src="https://www.youtube.com/embed/' + id + '" allowfullscreen loading="lazy"></iframe></div></p><p><br></p>');
    });
    document.getElementById('btn-ins-faq').addEventListener('click', function () {
      var q = window.prompt('FAQ Question:', 'What is the last date to apply?');
      var a = window.prompt('FAQ Answer:', 'Please check the official notification PDF for verified dates.');
      if (q && a) {
        insertSnippet('<details class="faq-item"><summary>' + window.DSSanitize.escapeHtml(q) + '</summary><div class="faq-answer">' + window.DSSanitize.escapeHtml(a) + '</div></details><p><br></p>');
      }
    });
    document.getElementById('btn-ins-hindi').addEventListener('click', function () {
      insertSnippet('<div class="info-box" lang="hi"><strong>हिन्दी सारांश:</strong> यहाँ महत्वपूर्ण जानकारी हिन्दी में लिखें।</div><p><br></p>');
    });
    document.getElementById('btn-ins-table').addEventListener('click', function () {
      insertSnippet('<table><thead><tr><th>Detail</th><th>Information</th></tr></thead><tbody><tr><td>Organization</td><td>Enter Value</td></tr><tr><td>Last Date</td><td>Enter Value</td></tr></tbody></table><p><br></p>');
    });
    document.getElementById('btn-ins-info').addEventListener('click', function () {
      insertSnippet('<div class="info-box"><strong>Important Information:</strong> Enter highlighted notice details here.</div><p><br></p>');
    });
    document.getElementById('btn-ins-btn').addEventListener('click', function () {
      var u = window.prompt('Enter official URL (https://...):', 'https://');
      var lbl = window.prompt('Enter button label:', 'Download Official PDF');
      if (u && lbl) {
        insertSnippet('<p><a class="btn btn-primary" href="' + window.DSSanitize.sanitizeUrl(u) + '" target="_blank" rel="noopener noreferrer">' + window.DSSanitize.escapeHtml(lbl) + '</a></p>');
      }
    });

    // Important Links Builder
    document.getElementById('btn-add-link').addEventListener('click', function () {
      links.push({ label: '', url: '' });
      renderLinksRows();
    });
    document.getElementById('important-links-list').addEventListener('input', function (e) {
      var i = e.target.getAttribute('data-idx');
      var k = e.target.getAttribute('data-k');
      if (i !== null && k) links[Number(i)][k] = e.target.value;
    });
    document.getElementById('important-links-list').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-rm]');
      if (!btn) return;
      links.splice(Number(btn.getAttribute('data-rm')), 1);
      renderLinksRows();
    });

    // Image Drive Upload
    document.getElementById('btn-upload-image').addEventListener('click', function () {
      window.DSAdminUI.uploadFileToDrive(
        document.getElementById('art-image-file'),
        document.getElementById('art-image'),
        this
      );
    });

    // Save / Publish / Preview / Static SEO Export
    document.getElementById('btn-save-draft').addEventListener('click', function () { saveArticle('Draft'); });
    document.getElementById('btn-publish').addEventListener('click', function () { saveArticle('Published'); });
    document.getElementById('btn-save-status').addEventListener('click', function () { saveArticle(); });

    document.getElementById('btn-preview').addEventListener('click', function () {
      var p = collectFormPayload();
      document.getElementById('preview-title').textContent = p.title || 'Untitled Article';
      document.getElementById('preview-body').innerHTML =
        (p.shortDescription ? '<p><em>' + window.DSSanitize.escapeHtml(p.shortDescription) + '</em></p>' : '') +
        window.DSSanitize.sanitizeHtml(p.contentHtml);
      document.getElementById('preview-modal').hidden = false;
    });
    document.getElementById('btn-close-preview').addEventListener('click', function () {
      document.getElementById('preview-modal').hidden = true;
    });

    document.getElementById('btn-export-html').addEventListener('click', function () {
      var p = collectFormPayload();
      if (!p.title || !p.slug) {
        window.DSAdminUI.toast('Enter a title and slug first.', 'error');
        return;
      }
      var html = window.DSAdminAuth.generateStaticArticleHtml(p);
      window.DSAdminAuth.downloadFile(p.slug + '-index.html', html, 'text/html;charset=utf-8');
      window.DSAdminUI.toast('Static SEO HTML downloaded! Commit as /' + p.slug + '/index.html.', 'success');
    });

    renderLinksRows();

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (ctx.unconfigured) return;
      window.DSAdminApi.call('listCategories', {}).then(function (cRes) {
        var cats = cRes.categories || [];
        var sel = document.getElementById('art-category');
        if (cats.length) {
          sel.innerHTML = cats.map(function (c) {
            return '<option value="' + window.DSSanitize.escapeHtml(c.slug) + '">' + window.DSSanitize.escapeHtml(c.name) + '</option>';
          }).join('');
        }
        if (idParam) {
          window.DSAdminApi.call('listArticles', {}).then(function (aRes) {
            var found = (aRes.articles || []).find(function (a) { return a.id === idParam; });
            if (found) populateEditor(found);
          });
        }
      });
    });
  });
})();
