/**
 * SiteTraffic Insights — Proxy Server
 * Fetches real traffic data from SimilarWeb for the Chrome Extension
 * Deploy for free on Render.com
 */

const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
const PORT = process.env.PORT || 3000;

// Allow requests from Chrome extensions and localhost
app.use(cors({
  origin: "*",
  methods: ["GET"],
}));

app.use(express.json());

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatNumber(n) {
  if (!n) return null;
  const num = parseFloat(n);
  if (isNaN(num)) return null;
  return num;
}

// Rotate user agents to avoid blocks
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

// ─── SimilarWeb Scraper ──────────────────────────────────────────────────────

async function fetchSimilarWeb(domain) {
  const url = `https://www.similarweb.com/website/${domain}/`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": randomUA(),
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Accept-Encoding": "gzip, deflate, br",
      "Cache-Control": "no-cache",
      "Referer": "https://www.google.com/",
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
      "sec-fetch-site": "cross-site",
    },
    redirect: "follow",
    timeout: 15000,
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  return parseSimilarWeb(html, domain);
}

function parseSimilarWeb(html, domain) {
  const data = { domain, source: "similarweb", live: true };

  // ── Total visits ──
  const visitsPatterns = [
    /"totalVisits"\s*:\s*([\d.]+)/,
    /Total Visits[^>]*>([0-9,.]+[MBK]?)/i,
    /"visits"\s*:\s*([\d.]+)/,
  ];
  for (const p of visitsPatterns) {
    const m = html.match(p);
    if (m) { data.totalVisits = parseVisitString(m[1]); break; }
  }

  // ── Global rank ──
  const rankPatterns = [
    /"globalRank"\s*:\s*\{[^}]*"rank"\s*:\s*(\d+)/,
    /"globalRank"\s*:\s*(\d+)/,
    /Global Rank[^#]*#([\d,]+)/i,
  ];
  for (const p of rankPatterns) {
    const m = html.match(p);
    if (m) { data.globalRank = parseInt(m[1].replace(/,/g, "")); break; }
  }

  // ── Bounce rate ──
  const bouncePatterns = [
    /"bounceRate"\s*:\s*([\d.]+)/,
    /Bounce Rate[^%]*?([\d.]+)%/i,
  ];
  for (const p of bouncePatterns) {
    const m = html.match(p);
    if (m) { data.bounceRate = parseFloat(m[1]) / (parseFloat(m[1]) > 1 ? 100 : 1); break; }
  }

  // ── Avg visit duration (seconds) ──
  const durationPatterns = [
    /"avgVisitDuration"\s*:\s*([\d.]+)/,
    /Avg\. Visit Duration[^0-9]*(\d+):(\d+)/i,
    /Visit Duration[^0-9]*(\d+):(\d+)/i,
  ];
  for (const p of durationPatterns) {
    const m = html.match(p);
    if (m) {
      if (m[2] !== undefined) {
        data.avgDuration = parseInt(m[1]) * 60 + parseInt(m[2]);
      } else {
        data.avgDuration = Math.round(parseFloat(m[1]));
      }
      break;
    }
  }

  // ── Pages per visit ──
  const pagesPatterns = [
    /"pagesPerVisit"\s*:\s*([\d.]+)/,
    /Pages (?:per|\/)\s*Visit[^0-9]*([\d.]+)/i,
  ];
  for (const p of pagesPatterns) {
    const m = html.match(p);
    if (m) { data.pagesPerVisit = parseFloat(m[1]).toFixed(1); break; }
  }

  // ── Monthly change ──
  const changePatterns = [
    /"monthlyVisitsChange"\s*:\s*([-\d.]+)/,
    /"visitsChange"\s*:\s*([-\d.]+)/,
  ];
  for (const p of changePatterns) {
    const m = html.match(p);
    if (m) { data.monthlyChange = parseFloat(m[1]); break; }
  }

  // ── Traffic sources ──
  const srcMatch = html.match(/"trafficSources"\s*:\s*(\{[^{}]+\})/);
  if (srcMatch) {
    try { data.sources = JSON.parse(srcMatch[1]); } catch {}
  }

  // Fallback: look for individual source percentages
  if (!data.sources) {
    const sourceNames = ["Direct", "Organic Search", "Social", "Referrals", "Mail", "Paid Search"];
    const sourceData = {};
    let found = false;
    for (const name of sourceNames) {
      const re = new RegExp(name + '[^%0-9]*([\d.]+)%', 'i');
      const m = html.match(re);
      if (m) { sourceData[name] = parseFloat(m[1]) / 100; found = true; }
    }
    if (found) data.sources = sourceData;
  }

  // ── Top countries ──
  const countriesMatch = html.match(/"topCountries"\s*:\s*(\[[^\]]{10,}\])/);
  if (countriesMatch) {
    try { data.countries = JSON.parse(countriesMatch[1]); } catch {}
  }

  // ── Category rank ──
  const catMatch = html.match(/"categoryRank"\s*:\s*\{[^}]*"rank"\s*:\s*(\d+)/);
  if (catMatch) data.categoryRank = parseInt(catMatch[1]);

  const catNameMatch = html.match(/"category"\s*:\s*"([^"]+)"/);
  if (catNameMatch) data.category = catNameMatch[1];

  // Check if we got meaningful data
  const hasData = data.totalVisits || data.globalRank || data.bounceRate;
  if (!hasData) return null;

  return data;
}

// Parse "1.2M", "300K", "1.5B", raw numbers
function parseVisitString(s) {
  if (!s) return null;
  const str = String(s).replace(/,/g, "").trim();
  const num = parseFloat(str);
  if (str.endsWith("B") || str.endsWith("b")) return Math.round(num * 1_000_000_000);
  if (str.endsWith("M") || str.endsWith("m")) return Math.round(num * 1_000_000);
  if (str.endsWith("K") || str.endsWith("k")) return Math.round(num * 1_000);
  return Math.round(num);
}

// ─── Routes ─────────────────────────────────────────────────────────────────

// Health check
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "SiteTraffic Insights Proxy",
    version: "1.0.0",
    usage: "GET /traffic?domain=example.com",
  });
});

// Main traffic endpoint
app.get("/traffic", async (req, res) => {
  const { domain } = req.query;

  if (!domain) {
    return res.status(400).json({ error: "Missing ?domain= parameter" });
  }

  // Sanitize domain
  const cleanDomain = domain
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .toLowerCase()
    .trim();

  if (!cleanDomain || cleanDomain.length < 3) {
    return res.status(400).json({ error: "Invalid domain" });
  }

  console.log(`[${new Date().toISOString()}] Fetching: ${cleanDomain}`);

  try {
    const data = await fetchSimilarWeb(cleanDomain);

    if (!data) {
      return res.status(404).json({
        error: "No data found",
        domain: cleanDomain,
        hint: "SimilarWeb may not have data for this domain, or it blocked the request.",
      });
    }

    return res.json(data);

  } catch (err) {
    console.error(`Error fetching ${cleanDomain}:`, err.message);
    return res.status(500).json({
      error: "Failed to fetch data",
      message: err.message,
      domain: cleanDomain,
    });
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.listen(PORT, () => {
  console.log(`✅ SiteTraffic Proxy running on port ${PORT}`);
  console.log(`   Test: http://localhost:${PORT}/traffic?domain=google.com`);
});
