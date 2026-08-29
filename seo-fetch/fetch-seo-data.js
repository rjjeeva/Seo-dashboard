// fetch-seo-data.js
// ---------------------------------------------------------
// Fetches real data from:
//   1. Google Search Console API  -> clicks, impressions, CTR, avg position
//   2. PageSpeed Insights API     -> Core Web Vitals (LCP, INP, CLS)
// and writes it all to seo-data-fetched.json
//
// Run once for auth:   npm run auth
// Run to fetch data:   npm run fetch
// ---------------------------------------------------------

import fs from "fs";
import path from "path";
import readline from "readline";
import { google } from "googleapis";

const CREDENTIALS_PATH = path.resolve("./credentials.json"); // downloaded from Google Cloud Console
const TOKEN_PATH = path.resolve("./token.json");             // auto-created after first login
const SITES_PATH = path.resolve("./config/sites.json");
const OUTPUT_PATH = path.resolve("./seo-data-fetched.json");

// PageSpeed Insights API key (free, no OAuth needed for this one)
// Get one at: https://console.cloud.google.com/apis/credentials
// Or leave blank to use unauthenticated requests (lower rate limit, still works for small use)
const PAGESPEED_API_KEY = process.env.PAGESPEED_API_KEY || "AIzaSyACbcyGnD1TVeMT2Tu46QdoSAlaFwLI7hM";

const SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly"];

// ---------- AUTH ----------

async function authorize() {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    console.error(
      "\n❌ credentials.json not found.\n" +
      "Download it from Google Cloud Console > APIs & Services > Credentials\n" +
      "(OAuth client ID, type: Desktop app) and place it in this folder as credentials.json\n"
    );
    process.exit(1);
  }

  const { client_secret, client_id, redirect_uris } = JSON.parse(
    fs.readFileSync(CREDENTIALS_PATH)
  ).installed;

  const oAuth2Client = new google.auth.OAuth2(
    client_id,
    client_secret,
    redirect_uris[0]
  );

  if (fs.existsSync(TOKEN_PATH)) {
    const token = JSON.parse(fs.readFileSync(TOKEN_PATH));
    oAuth2Client.setCredentials(token);
    return oAuth2Client;
  }

  return getNewToken(oAuth2Client);
}

function getNewToken(oAuth2Client) {
  return new Promise((resolve, reject) => {
    const authUrl = oAuth2Client.generateAuthUrl({
      access_type: "offline",
      scope: SCOPES,
    });
    console.log("\n🔗 Open this URL in your browser and log in:\n");
    console.log(authUrl);
    console.log("\nAfter approving, copy the code shown and paste it below.\n");

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question("Paste the code here: ", (code) => {
      rl.close();
      oAuth2Client.getToken(code, (err, token) => {
        if (err) return reject(err);
        oAuth2Client.setCredentials(token);
        fs.writeFileSync(TOKEN_PATH, JSON.stringify(token));
        console.log("✅ Token saved to token.json — you won't need to log in again.\n");
        resolve(oAuth2Client);
      });
    });
  });
}

// ---------- SEARCH CONSOLE ----------

async function fetchSearchConsoleData(auth, siteUrl) {
  const searchconsole = google.searchconsole({ version: "v1", auth });

  const today = new Date();
  const endDate = new Date(today);
  endDate.setDate(endDate.getDate() - 3); // GSC data has ~2-3 day delay
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 27); // last 28 days

  const prevEndDate = new Date(startDate);
  prevEndDate.setDate(prevEndDate.getDate() - 1);
  const prevStartDate = new Date(prevEndDate);
  prevStartDate.setDate(prevStartDate.getDate() - 27); // previous 28 days

  const fmt = (d) => d.toISOString().split("T")[0];

  async function queryTotals(start, end) {
    try {
      const res = await searchconsole.searchanalytics.query({
        siteUrl,
        requestBody: {
          startDate: fmt(start),
          endDate: fmt(end),
        },
      });
      const row = res.data.rows?.[0];
      if (!row) return { clicks: 0, impressions: 0, ctr: 0, position: 0 };
      return {
        clicks: row.clicks || 0,
        impressions: row.impressions || 0,
        ctr: row.ctr || 0,
        position: row.position || 0,
      };
    } catch (err) {
      console.error(`   ⚠️  Search Console error for ${siteUrl}: ${err.message}`);
      return null;
    }
  }

  const current = await queryTotals(startDate, endDate);
  const previous = await queryTotals(prevStartDate, prevEndDate);

  if (!current) return null;

  const pctDelta = (curr, prev) => {
    if (!prev) return "+0%";
    const diff = ((curr - prev) / prev) * 100;
    return (diff >= 0 ? "+" : "") + diff.toFixed(1) + "%";
  };

  return {
    gscClicks: current.clicks.toLocaleString(),
    gscClicksDelta: pctDelta(current.clicks, previous?.clicks),
    gscImpr: formatCompact(current.impressions),
    gscImprDelta: pctDelta(current.impressions, previous?.impressions),
    gscCtr: (current.ctr * 100).toFixed(2) + "%",
    gscCtrDelta:
      (current.ctr - (previous?.ctr || 0) >= 0 ? "+" : "") +
      ((current.ctr - (previous?.ctr || 0)) * 100).toFixed(2) +
      "pt",
    gscPos: current.position.toFixed(1),
    gscPosDelta:
      ((previous?.position || current.position) - current.position >= 0
        ? "+"
        : "") +
      ((previous?.position || current.position) - current.position).toFixed(1),
  };
}

function formatCompact(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
  if (num >= 1000) return (num / 1000).toFixed(0) + "K";
  return String(num);
}

// ---------- PAGESPEED INSIGHTS ----------

async function fetchPageSpeedData(testUrl) {
  const keyParam = PAGESPEED_API_KEY ? `&key=${PAGESPEED_API_KEY}` : "";
  const url = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
    testUrl
  )}&strategy=mobile&category=performance${keyParam}`;

  try {
    const res = await fetch(url);
    const data = await res.json();

    if (data.error) {
      console.error(`   ⚠️  PageSpeed error for ${testUrl}: ${data.error.message}`);
      return null;
    }

    // Prefer real-world field data (CrUX) if available, else fall back to lab data
    const fieldMetrics = data.loadingExperience?.metrics;
    const labAudits = data.lighthouseResult?.audits;

    const lcp = fieldMetrics?.LARGEST_CONTENTFUL_PAINT_MS
      ? (fieldMetrics.LARGEST_CONTENTFUL_PAINT_MS.percentile / 1000).toFixed(1) + "s"
      : labAudits?.["largest-contentful-paint"]?.displayValue || "N/A";

    const inp = fieldMetrics?.INTERACTION_TO_NEXT_PAINT
      ? fieldMetrics.INTERACTION_TO_NEXT_PAINT.percentile + "ms"
      : labAudits?.["interactive"]?.displayValue || "N/A";

    const cls = fieldMetrics?.CUMULATIVE_LAYOUT_SHIFT_SCORE
      ? (fieldMetrics.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100).toFixed(2)
      : labAudits?.["cumulative-layout-shift"]?.displayValue || "N/A";

    const overallCategory = data.loadingExperience?.overall_category; // FAST / AVERAGE / SLOW
    const cwv = overallCategory === "FAST" ? "PASS" : "WARN";

    // Rough 0-100 bar-fill percentages for the dashboard bars (based on Google's thresholds)
    const lcpSeconds = parseFloat(lcp) || 4;
    const inpMs = parseInt(inp) || 500;
    const clsScore = parseFloat(cls) || 0.25;

    const lcpPct = Math.max(0, Math.min(100, 100 - (lcpSeconds - 1) * 30));
    const inpPct = Math.max(0, Math.min(100, 100 - (inpMs - 100) / 5));
    const clsPct = Math.max(0, Math.min(100, 100 - clsScore * 400));

    return {
      cwv,
      lcp,
      lcpPct: Math.round(lcpPct),
      inp,
      inpPct: Math.round(inpPct),
      cls,
      clsPct: Math.round(clsPct),
    };
  } catch (err) {
    console.error(`   ⚠️  PageSpeed fetch failed for ${testUrl}: ${err.message}`);
    return null;
  }
}

// ---------- MAIN ----------

async function main() {
  const authOnly = process.argv.includes("--auth-only");
  const auth = await authorize();
  if (authOnly) {
    console.log("Auth complete. Run `npm run fetch` to pull data.");
    return;
  }

  const sites = JSON.parse(fs.readFileSync(SITES_PATH));
  const results = {};

  for (const site of sites) {
    console.log(`\nFetching data for ${site.name} (${site.domain})...`);

    const gscData = await fetchSearchConsoleData(auth, site.siteUrl);
    const psiData = await fetchPageSpeedData(site.testUrl);

    results[site.id] = {
      ...(gscData || {}),
      ...(psiData || {}),
      fetchedAt: new Date().toISOString(),
    };

    console.log(`   ✅ Done.`);
  }

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(results, null, 2));
  console.log(`\n✅ All data saved to ${OUTPUT_PATH}`);
  console.log(`   Next step: npm run update  (to inject this into the dashboard HTML)\n`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
