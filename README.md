# Digital Suchna (`digitalsuchna.com`)

A fast, responsive, SEO-friendly **Indian Government Job & Education Information Portal** hosted statically on **GitHub Pages**, powered dynamically by **Google Sheets** (database), **Google Apps Script** (backend API), and **Google Drive** (optional file storage).

> **Support Contact:** `9772395237` • `Jmdemitra2022@gmail.com`

---

## Features Built

- **Modern Responsive Portal UI** (Dark Navy `#0b1f3a`, White, Orange `#ea580c`, Light Grey `#f1f4f9`, English + Hindi Devanagari typography via `Noto Sans Devanagari`)
- **Homepage Sections:** Breaking announcement ticker, logo & search bar, hero quick stats, highlight pills, important category cards, structured Latest Jobs table, 3-column Results / Admit Cards / Answer Keys grid, Admissions, Schemes & Key Alerts, Important Updates cards, and full footer.
- **Dedicated Section Pages:** `jobs/`, `results/`, `admit-cards/`, `answer-keys/`, `admissions/`, `syllabus/`, `schemes/`, `news/`, `search.html`, plus `about.html`, `contact.html`, `privacy-policy.html`, `disclaimer.html`, and `terms.html`.
- **Dedicated Article & Government Job Templates:** `article-template/index.html` and `article-template/job-notification.html` with structured tables, Apply Online / Notification PDF / Official Website buttons, official source verification notices, and JSON-LD structured data.
- **Secure Admin Panel (`/admin/`):**
  - Zero hardcoded passwords in frontend JS.
  - Server-side Google Apps Script authentication (`salted iterated SHA-256` + constant-time compare + brute-force lockout + revocable hashed session tokens).
  - Dashboard statistics & recent activity logs.
  - **Quill.js** Rich Text Article Editor (headings, bold/italic, lists, links, tables, info boxes, download buttons, featured image + Drive upload, SEO title/meta/keywords/tags, important links builder, Featured/Breaking toggles, Draft/Published/Scheduled, Live Preview).
  - Full CRUD for **Job Notifications**, **Categories**, **Results**, **Admit Cards**, **Answer Keys**, **Admissions**, **Announcements Ticker**, **Contact Messages**, and **Website Settings** (including AdSense placement slots, social links, and admin password change).
- **SEO Strategy for GitHub Pages:**
  1. Dynamic clean-URL fallback router in `404.html` (`digitalsuchna.com/<slug>/`).
  2. One-click **Export Static SEO HTML** (`<slug>/index.html`) and **Export `sitemap.xml`** inside the Admin Panel.
  3. Zero-cost automated **GitHub Actions workflow** (`.github/workflows/deploy-static-seo.yml` + `scripts/generate-static-site.mjs`) that pre-renders every published article & job into static HTML and updates `sitemap.xml` automatically.

---

## Step-by-Step Setup & Deployment

### 1. Create Google Sheet & Deploy Google Apps Script Backend
Follow **[google-apps-script/DEPLOYMENT.md](google-apps-script/DEPLOYMENT.md)** to:
1. Create a blank Google Sheet named `Digital Suchna Database`.
2. Add `Database.gs`, `Auth.gs`, `Code.gs`, `Setup.gs`, and `appsscript.json`.
3. Run `initializeDatabase()` once to create all **13 worksheets** (`Admins`, `Sessions`, `Articles`, `Categories`, `JobNotifications`, `Results`, `AdmitCards`, `AnswerKeys`, `Admissions`, `Announcements`, `SiteSettings`, `ContactMessages`, `ActivityLogs`).
4. Set `ADMIN_USERNAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in **Project Settings → Script Properties** and run `createInitialAdmin()` once (it automatically deletes the plaintext password after hashing).
5. Deploy as a **Web app** (`Execute as: Me`, `Who has access: Anyone`) and copy the `/exec` URL.

### 2. Connect Frontend to Your Google Apps Script API
Open `assets/js/config.js` and paste your Web App URL:
```js
API_URL: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
```
> **Note:** Until `API_URL` is configured, the site displays clearly labeled `[Sample]` preview entries with an amber banner so you can inspect every layout safely without fabricated live government claims.

### 3. Upload to GitHub & Host on GitHub Pages
1. Create a new GitHub repository (e.g. `digitalsuchna`).
2. Push this project:
   ```bash
   git init
   git add .
   git commit -m "Initial Digital Suchna portal"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/digitalsuchna.git
   git push -u origin main
   ```
3. In GitHub → **Settings → Pages**:
   - Under **Build and deployment**, select **GitHub Actions** (recommended for automatic static SEO generation) *or* **Deploy from a branch (`main` / root)**.
   - *(Optional for automatic SEO builds)* Add repository secret **`DS_API_URL`** containing your Apps Script `/exec` URL under **Settings → Secrets and variables → Actions**.

### 4. Connect Custom Domain `digitalsuchna.com`
`CNAME` is already included with `digitalsuchna.com`. At your DNS provider, configure:
- Four **A records** pointing `@` to GitHub Pages IPs:
  - `185.199.108.153`
  - `185.199.109.153`
  - `185.199.110.153`
  - `185.199.111.153`
- One **CNAME record** pointing `www` to `YOUR_USERNAME.github.io`
- Enable **Enforce HTTPS** in GitHub Pages settings once DNS propagates.

### 5. Publishing New Articles & Job Notifications
1. Open `https://digitalsuchna.com/admin/`.
2. Sign in with the admin account you created in Step 1.
3. Click **Add / Edit Article** (for guides, schemes, syllabus, news) or **Job Notifications** (for recruitment notices).
4. Fill in verified details and official source links, then click **Publish Now**.
5. Articles immediately appear dynamically on the portal — and either run the **Build & Deploy** GitHub Action or click **Export Static SEO HTML** to publish pre-rendered `/<slug>/index.html` files for search engines.

---

## Automated Backend Verification
Run the included test suite to verify Google Apps Script auth, CRUD, permissions, sanitization, search, and sitemap generation locally using Node.js:
```bash
node scripts/test-backend.mjs
```

---

## Disclaimer
Digital Suchna is an independent informational portal and is not affiliated with any government agency. Always verify recruitment notices, deadlines, and fees directly on official `.gov.in` / `.nic.in` portals.
