# Google Apps Script Backend Deployment Guide (Digital Suchna)

Follow these steps to connect your live **Google Sheets** database and **Google Apps Script** API to **digitalsuchna.com** for free.

## Step 1: Create the Google Sheet
1. Open [Google Sheets](https://sheets.google.com) and create a **Blank spreadsheet**.
2. Rename it to **`Digital Suchna Database`**.
3. Copy the **Spreadsheet ID** from the URL (`https://docs.google.com/spreadsheets/d/THIS_PART/edit`) if you want to reference it explicitly (optional for bound scripts).

## Step 2: Add the Apps Script Code (Easiest: Single File)
1. Inside the Google Sheet, click **Extensions → Apps Script**.
2. Delete everything inside the default `Code.gs`.
3. Copy and paste the **entire** contents of **`google-apps-script/ALL_IN_ONE_Code.gs`** into `Code.gs`.
   - *(This avoids `ReferenceError: DS_SHEETS is not defined` because it already combines `Database.gs`, `Auth.gs`, `Code.gs`, and `Setup.gs` in one file.)*
   - *(Alternative: if you prefer separate files, you must add ALL FOUR files — `Database`, `Auth`, `Code`, and `Setup` — using the **+** button next to Files in Apps Script.)*
4. *(Optional)* Open **Project Settings** (gear icon), enable **"Show 'appsscript.json' manifest file in editor"**, and replace it with `google-apps-script/appsscript.json`.
5. Click **Save** (`Ctrl+S`).

## Step 3: Initialize All 13 Worksheets
1. In the Apps Script toolbar, select **`initializeDatabase`** from the function dropdown.
2. Click **Run** and authorize the script permissions when prompted (click *Review Permissions → Advanced → Go to Digital Suchna*).
3. Return to your Google Sheet and verify all 13 tabs exist:
   - `Admins`, `Sessions`, `Articles`, `Categories`, `JobNotifications`, `Results`, `AdmitCards`, `AnswerKeys`, `Admissions`, `Announcements`, `SiteSettings`, `ContactMessages`, `ActivityLogs`.

## Step 4: Create Your Admin Account Securely
1. In Apps Script, open **Project Settings → Script Properties → Add script property**.
2. Add these properties:
   - `ADMIN_USERNAME` → e.g. `admin`
   - `ADMIN_EMAIL` → `Jmdemitra2022@gmail.com`
   - `ADMIN_PASSWORD` → choose a **strong password** (minimum 8 characters)
   - `ADMIN_DISPLAY_NAME` → `Digital Suchna Admin`
   - *(Optional)* `DRIVE_FOLDER_ID` → ID of a Google Drive folder for uploaded images/PDFs
3. Switch back to the **Editor**, select **`createInitialAdmin`** from the dropdown, and click **Run**.
4. The script hashes your password using a random salt + iterated SHA-256 and **automatically deletes `ADMIN_PASSWORD`** from Script Properties afterward.

> **Security Tip:** Never put your password in frontend JavaScript or commit it to GitHub.

## Step 5: Deploy as Web App
1. Click **Deploy → New deployment**.
2. Click the gear icon beside *Select type* and choose **Web app**.
3. Configure:
   - **Description:** `Digital Suchna API v1`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Click **Deploy**.
5. Copy the **Web app URL** (looks like `https://script.google.com/macros/s/AKfycb.../exec`).

## Step 6: Connect the Frontend
1. Open `assets/js/config.js`.
2. Paste your Web App URL into `API_URL`:
   ```js
   API_URL: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
   ```
3. Commit and push to GitHub. Your live portal and `/admin/` dashboard are now connected!

## Step 7: Verify the API
Open your Web App URL in a browser with `?action=ping`:
```
https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec?action=ping
```
You should see:
```json
{"ok":true,"data":{"status":"online","service":"Digital Suchna API","time":"..."}}
```

## Updating Later
Whenever you edit `.gs` code, deploy via **Deploy → Manage deployments → Edit → Version: New version → Deploy** so the existing Web App URL stays unchanged.
