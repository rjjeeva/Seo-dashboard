# SEO Dashboard — Real Data Fetcher

Idhu unga dashboard.html file-oda `clients` array-la irukura hardcoded sample
numbers-a, **real Google Search Console + PageSpeed data** vachu replace
pannradhukku.

Update aagura fields mattum: GSC clicks/impressions/CTR/position, and
Core Web Vitals (LCP/INP/CLS). Keywords, competitor data, AI mentions,
before/after — idhellam manual-a thaan add pannanum (adhukku free API illa).

---

## Setup (one-time)

### 1. Node dependencies install pannunga

```bash
cd seo-fetch
npm install
```

### 2. Google Cloud project + credentials (Search Console ku)

1. `https://console.cloud.google.com` poyi login pannunga
2. New project create pannunga
3. **APIs & Services → Library** → "Search Console API" search pannі **Enable**
   pannunga
4. **APIs & Services → Credentials** → **+ Create Credentials** →
   **OAuth client ID**
   - First time na "Configure Consent Screen" kேkkum → External select
     pannі, app name/email fill pannі save pannunga
   - Application type: **Desktop app**
   - Create pannina odane JSON file download aagum
5. Andha file-a `credentials.json` nu rename pannunga, appuram idha
   `seo-fetch` folder-la podunga (idhe folder-la `package.json` irukku)

### 3. PageSpeed Insights API key (optional but recommended)

1. Same Google Cloud project-la, **Library** → "PageSpeed Insights API"
   search pannі **Enable** pannunga
2. **Credentials** → **+ Create Credentials** → **API key**
3. Andha key-a copy pannі, terminal-la idha run pannunga (Windows
   PowerShell):
   ```powershell
   $env:PAGESPEED_API_KEY="YOUR_KEY_HERE"
   ```
   (Idha skip pannalaam — key illama-vும் work aagum, but rate limit
   konjam kammi-a irukkum.)

### 4. Sites config edit pannunga

`config/sites.json` file open pannunga — already unga 5 clients (Kingsley,
ISO-Cert, SkinRevision, EEY, ProSafe) sample-a add pannirukken. Ovvoru
site-oda `id` andha dashboard.html-la irukura client `id` mாதிri exact-a
match aaganum (already match aагுmpadi vachiruken).

`siteUrl` field mуkkiyam — idhu Search Console-la neenga verify pannirukura
property exact-a irukkanum:
- Domain property na: `"sc-domain:example.com"`
- URL-prefix property na: `"https://example.com/"`

Neenga andha domain Search Console la verify pannirukkeengala nu confirm
pannikonga (`search.google.com/search-console`).

---

## Run pannradhu

### First time — login pannunga

```bash
npm run auth
```

Idhu oru URL kудுkkum → browser-la open pannі login pannunga → andha
"code" copy pannі terminal-la paste pannunga. Idhu `token.json` create
pannும் — appuram every time login pannna vேணum.

### Data fetch pannunga

```bash
npm run fetch
```

Idhu ellame sites ku Search Console + PageSpeed data fetch pannі
`seo-data-fetched.json` nu save pannும்.

### Dashboard update pannunga

```bash
node update-dashboard.js dashboard.html
```

Idhu `dashboard.html` file-oda `clients` array-la fetched real numbers-a
merge pannும் (other fields touch pannaadhu).

---

## Repeat panradhu (weekly/monthly)

Just `npm run fetch` appuram `node update-dashboard.js dashboard.html`
run pannina podhum — `token.json` already irukkardhaal, mறுpadi login
pannna vேணum.

---

## Troubleshooting

- **"credentials.json not found"** → Step 2 follow pannunga
- **Search Console error: "User does not have sufficient permission"**
  → Andha Google account-la andha site Search Console-la add pannirukkeengala
  nu check pannunga
- **PageSpeed error** → key illama try pannunga (blank vittuduنga), illana
  key correct-a set aagirukka nu check pannunga
- **"Could not find const clients array"** → dashboard.html file-la
  `const clients = [` exact-a andha spelling la irukkanum (script idha
  search pannும்)
