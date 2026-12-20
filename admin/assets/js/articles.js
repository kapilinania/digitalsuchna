(function () {
  'use strict';

  var esc = window.DSSanitize.escapeHtml;
  var fmtDate = window.DSSanitize.formatDate;
  var allArticles = [];
  var allCategories = [];

  function renderTable() {
    var q = (document.getElementById('art-search').value || '').trim().toLowerCase();
    var cat = document.getElementById('art-cat-filter').value || 'all';
    var st = document.getElementById('art-status-filter').value || 'all';
    var tbody = document.getElementById('articles-tbody');

    var filtered = allArticles.filter(function (a) {
      if (cat !== 'all' && String(a.categorySlug || '') !== cat) return false;
      if (st !== 'all' && String(a.status || '') !== st) return false;
      if (q) {
        return [a.title, a.slug, a.tags, a.keywords].join(' ').toLowerCase().indexOf(q) !== -1;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:24px;">No matching articles found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (a) {
      var stLow = String(a.status || 'Draft').toLowerCase();
      var badgeCls = stLow === 'published' ? 'badge-published' : (stLow === 'scheduled' ? 'badge-scheduled' : 'badge-draft');
      return '<tr>' +
        '<td><strong>' + esc(a.title) + '</strong><br><small style="color:#64748b;">/' + esc(a.slug) + '/</small></td>' +
        '<td><span class="badge badge-navy">' + esc(a.categorySlug) + '</span></td>' +
        '<td><span class="badge ' + badgeCls + '">' + esc(a.status) + '</span></td>' +
        '<td>' +
          ((String(a.isFeatured).toLowerCase() === 'true' || a.isFeatured === true) ? '<span class="badge badge-orange">Featured</span> ' : '') +
          ((String(a.isBreaking).toLowerCase() === 'true' || a.isBreaking === true) ? '<span class="badge badge-new">Breaking</span>' : '') +
        '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(a.updatedAt || a.publishedAt) + '</td>' +
        '<td style="white-space:nowrap;">' +
          '<a class="btn btn-navy btn-sm" href="add-article.html?id=' + encodeURIComponent(a.id) + '" title="Edit"><i class="fa-solid fa-pen"></i></a> ' +
          (stLow === 'published'
            ? '<button class="btn btn-outline btn-sm" data-act="status" data-id="' + esc(a.id) + '" data-next="Draft" title="Move to Draft"><i class="fa-solid fa-eye-slash"></i></button> '
            : '<button class="btn btn-success btn-sm" data-act="status" data-id="' + esc(a.id) + '" data-next="Published" title="Publish"><i class="fa-solid fa-check"></i></button> ') +
          '<button class="btn btn-outline btn-sm" data-act="export" data-id="' + esc(a.id) + '" title="Export Static SEO HTML"><i class="fa-solid fa-file-code"></i></button> ' +
          '<button class="btn btn-danger btn-sm" data-act="delete" data-id="' + esc(a.id) + '" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function loadAll() {
    Promise.all([
      window.DSAdminApi.call('listArticles', {}),
      window.DSAdminApi.call('listCategories', {})
    ]).then(function (res) {
      allArticles = res[0].articles || [];
      allCategories = res[1].categories || [];
      var sel = document.getElementById('art-cat-filter');
      sel.innerHTML = '<option value="all">All Categories</option>' + allCategories.map(function (c) {
        return '<option value="' + esc(c.slug) + '">' + esc(c.name) + '</option>';
      }).join('');
      renderTable();
    }).catch(function (err) {
      window.DSAdminUI.toast('Failed to load articles: ' + err.message, 'error');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.DSAdminUI.mountShell('articles', 'Manage Articles');

    document.getElementById('art-search').addEventListener('input', renderTable);
    document.getElementById('art-cat-filter').addEventListener('change', renderTable);
    document.getElementById('art-status-filter').addEventListener('change', renderTable);

    var importRrbBtn = document.getElementById('btn-import-rrb');
    if (importRrbBtn) {
      importRrbBtn.addEventListener('click', function () {
        var exists = allArticles.some(function (a) { return a.slug === 'railway-group-d-recruitment'; });
        if (exists) {
          window.DSAdminUI.toast('Railway RRB Group D blog is already in your Articles list! Click Edit to modify it.', 'success');
          return;
        }
        importRrbBtn.disabled = true;
        window.DSAdminApi.call('saveArticle', {
          id: 'art-rrb-group-d',
          title: 'Railway RRB Group D (Level-1) Recruitment Guide: Vacancies, Eligibility, Exam Pattern, PET, Salary & FAQs',
          slug: 'railway-group-d-recruitment',
          categorySlug: 'latest-jobs',
          shortDescription: 'Complete guide to Indian Railways RRB Group D (Level-1) recruitment covering CEN 08/2024 (32,438 posts), CEN 09/2025 (22,195 posts), upcoming 35,600 approved posts update, eligibility, CBT pattern, PET standards, salary, and FAQs.',
          contentHtml: '<h2>1. Vacancy Overview &amp; Recent CEN Cycles</h2><table><thead><tr><th>Cycle</th><th>Vacancies</th><th>Apply Window</th><th>Status</th></tr></thead><tbody><tr><td><strong>CEN 08/2024</strong></td><td>32,438 Posts</td><td>23 Jan 2025 – 22 Feb 2025</td><td>Closed</td></tr><tr><td><strong>CEN 09/2025</strong></td><td>22,195 Posts</td><td>31 Jan 2026 – 09 Mar 2026</td><td>Recent cycle</td></tr><tr><td><strong>Upcoming (Reported Approval)</strong></td><td>35,600 Posts</td><td>TBA via official CEN</td><td>Check rrb.indianrailways.gov.in</td></tr></tbody></table><h2>2. Qualification &amp; Age Limit</h2><ul><li><strong>Qualification:</strong> Class 10th pass OR ITI (NCVT/SCVT) OR NAC.</li><li><strong>Age Limit:</strong> 18–33 years (UR), +3 yrs OBC-NCL, +5 yrs SC/ST.</li></ul><h2>3. Fee &amp; Refund</h2><ul><li><strong>UR/OBC/EWS:</strong> ₹500 (₹400 refunded after CBT).</li><li><strong>SC/ST/Female/PwBD/Ex-SM:</strong> ₹250 (refunded after CBT).</li></ul><h2>4. Selection Process &amp; CBT Pattern</h2><p><strong>CBT &rarr; PET &rarr; Document Verification &rarr; Medical Exam</strong></p><p><img src="https://digitalsuchna.com/assets/images/rrb-group-d-process.jpg" alt="RRB Group D Selection Process"></p><table><thead><tr><th>Subject</th><th>Questions</th><th>Marks</th></tr></thead><tbody><tr><td>General Science</td><td>25</td><td>25</td></tr><tr><td>Mathematics</td><td>25</td><td>25</td></tr><tr><td>General Intelligence &amp; Reasoning</td><td>30</td><td>30</td></tr><tr><td>General Awareness &amp; Current Affairs</td><td>20</td><td>20</td></tr></tbody></table><p>Duration: 90 Minutes &bull; Negative Marking: 1/3rd mark.</p><h2>5. Physical Efficiency Test (PET)</h2><ul><li><strong>Male:</strong> 35 kg for 100 m in 2 min; 1,000 m run in 4 min 15 sec.</li><li><strong>Female:</strong> 20 kg for 100 m in 2 min; 1,000 m run in 5 min 40 sec.</li></ul><h2>6. Salary (7th CPC Level-1)</h2><p>Initial basic pay <strong>₹18,000/month</strong> + DA, HRA, TA.</p><h2>7. FAQs</h2><details class="faq-item"><summary>What is the minimum qualification for RRB Group D?</summary><div class="faq-answer">Class 10th pass OR ITI / NAC certificate. Verify post rules in official CEN PDF.</div></details><details class="faq-item"><summary>Is there negative marking in CBT?</summary><div class="faq-answer">Yes, 1/3rd mark is deducted for each incorrect answer.</div></details><div class="info-box" lang="hi"><strong>हिन्दी सारांश:</strong> किसी भी आवेदन से पहले आधिकारिक वेबसाइट (rrb.indianrailways.gov.in) पर नवीनतम CEN अधिसूचना की पुष्टि अवश्य करें।</div>',
          featuredImage: 'https://digitalsuchna.com/assets/images/rrb-group-d-banner.svg',
          youtubeUrl: '',
          seoTitle: 'Railway RRB Group D Recruitment Guide: Vacancy, Eligibility, PET, Salary & FAQ | Digital Suchna',
          metaDescription: 'Complete Railway RRB Group D (Level-1) guide covering CEN 08/2024, CEN 09/2025, upcoming 35,600 approved posts, eligibility, CBT pattern, PET, salary & FAQs.',
          keywords: 'RRB Group D, Railway Group D vacancy, CEN 08/2024, CEN 09/2025',
          tags: 'Railway, Group D, Central Govt, Level-1',
          importantLinks: JSON.stringify([{ label: 'Official Indian Railways RRB Portal', url: 'https://rrb.indianrailways.gov.in' }]),
          isFeatured: true,
          isBreaking: true,
          author: 'Digital Suchna Editorial',
          status: 'Published'
        }).then(function () {
          window.DSAdminUI.toast('Railway RRB Group D blog imported! You can now edit it anytime.', 'success');
          loadAll();
        }).catch(function (err) {
          window.DSAdminUI.toast(err.message, 'error');
        }).finally(function () { importRrbBtn.disabled = false; });
      });
    }

    document.getElementById('articles-tbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var id = btn.getAttribute('data-id');
      var article = allArticles.find(function (a) { return a.id === id; });

      if (act === 'status') {
        var nextStatus = btn.getAttribute('data-next');
        window.DSAdminApi.call('updateArticleStatus', { id: id, status: nextStatus })
          .then(function () {
            window.DSAdminUI.toast('Article set to ' + nextStatus + '.', 'success');
            loadAll();
          })
          .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      } else if (act === 'export' && article) {
        var html = window.DSAdminAuth.generateStaticArticleHtml(article);
        window.DSAdminAuth.downloadFile(article.slug + '-index.html', html, 'text/html;charset=utf-8');
        window.DSAdminUI.toast('Static SEO page downloaded! Place at /' + article.slug + '/index.html in GitHub.', 'success');
      } else if (act === 'delete' && article) {
        if (!window.confirm('Delete article "' + article.title + '"? This cannot be undone.')) return;
        window.DSAdminApi.call('deleteArticle', { id: id })
          .then(function () {
            window.DSAdminUI.toast('Article deleted.', 'success');
            loadAll();
          })
          .catch(function (err) { window.DSAdminUI.toast(err.message, 'error'); });
      }
    });

    window.DSAdminAuth.requireAuth(function (ctx) {
      if (ctx.unconfigured) {
        document.getElementById('articles-tbody').innerHTML =
          '<tr><td colspan="6" style="text-align:center;color:#92400e;padding:22px;">Configure Google Apps Script URL in <code>assets/js/config.js</code> to manage articles.</td></tr>';
        return;
      }
      loadAll();
    });
  });
})();
