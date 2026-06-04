# SiteTraffic Insights v2.0 — Setup Guide

Get **real, accurate** traffic data in your browser extension using a free proxy server.

---

## What You'll Deploy

```
traffic-proxy/    ← Node.js server (deploy to Render.com for free)
traffic-extension-v2/  ← Updated Chrome extension
```

---

## Step 1 — Deploy the Proxy Server (Free)

### A) Create a GitHub repository
1. Go to **github.com** → click **New repository**
2. Name it `traffic-proxy`
3. Upload all files from the `traffic-proxy/` folder:
   - `server.js`
   - `package.json`
   - `render.yaml`
   - `.gitignore`

### B) Deploy to Render.com
1. Go to **render.com** → Sign up free (use GitHub login)
2. Click **New +** → **Web Service**
3. Connect your GitHub repo `traffic-proxy`
4. Render auto-detects settings from `render.yaml`
5. Click **Create Web Service**
6. Wait ~2 minutes for it to build and deploy

### C) Get your proxy URL
After deployment, Render gives you a URL like:
```
https://traffic-proxy.onrender.com
```
**Copy this URL** — you'll need it in Step 2.

### D) Test your proxy
Open this in your browser (replace with your URL):
```
https://traffic-proxy.onrender.com/traffic?domain=google.com
```
You should see JSON with traffic data. ✅

---

## Step 2 — Configure the Extension

1. Open `traffic-extension-v2/popup.js`
2. Find line 7:
   ```js
   const PROXY_URL = "https://YOUR-APP-NAME.onrender.com";
   ```
3. Replace it with your actual URL:
   ```js
   const PROXY_URL = "https://traffic-proxy.onrender.com";
   ```
4. Save the file.

---

## Step 3 — Install the Extension

1. Open Chrome → go to `chrome://extensions/`
2. Enable **Developer mode** (toggle top-right)
3. Click **Load unpacked**
4. Select the `traffic-extension-v2/` folder
5. Click the 📡 icon on any website!

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Proxy URL shows "YOUR-APP-NAME" | Update `PROXY_URL` in `popup.js` |
| Render app is sleeping | Free tier sleeps after 15min — first request takes ~30s to wake up |
| No data for a domain | SimilarWeb only tracks sites with significant traffic |
| Extension shows old data | Go to `chrome://extensions` → click the refresh icon |

## Notes

- **Free tier on Render** sleeps after 15 minutes of inactivity. The first request after sleep takes ~20-30 seconds. Subsequent requests are fast.
- Data comes from SimilarWeb estimates — accurate for most major sites.
- For sites with very low traffic, SimilarWeb may have no data.
