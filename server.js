const express = require('express');
const cron = require('node-cron');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
// const BASE_URL = `http://localhost:${PORT}`;
const BASE_URL= process.env.BASE_URL;

const NAV_URL = 'https://portal.amfiindia.com/spages/NAVAll.txt';

// Health check endpoint — lightweight
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    message: 'AMFI NAV API is running'
  });
});

// /nav — fetches and streams NAV data fresh on each request
app.get('/nav', async (req, res) => {
  try {
    // Fetch live from AMFI
    const response = await fetch(NAV_URL, {
      timeout: 10000,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const text = await response.text();

    // Serve as plain text, preserving original encoding
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.status(200).send(text);

  } catch (err) {
    console.error('[NAV] Fetch failed:', err.message);

    try {
      // Fallback: read local nav.txt file
      const fallbackPath = path.join(__dirname, 'nav.txt');
      const fallbackText = await fs.readFile(fallbackPath, 'utf-8');

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.status(200).send(fallbackText);
    } catch (fallbackErr) {
      console.error('[NAV] Fallback to nav.txt also failed:', fallbackErr.message);
      res.status(502).send(`Failed to fetch NAV data and fallback unavailable: ${err.message}`);
    }
  }
});

// Start server
const server = app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
  console.log(`➡️  GET /nav    → live NAV data (passthrough)`);
  console.log(`❤️  GET /health → health check`);
});

// ✅ Cron job: Every 14 minutes, call /health (e.g., for uptime monitoring or keep-alive)
// Runs at minutes: 0, 14, 28, 42 of every hour
cron.schedule('*/14 * * * *', async () => {
  const healthUrl = `${BASE_URL}/health`;
  console.log(`[CRON] Calling health check: ${healthUrl}`);
  try {
    const res = await fetch(healthUrl, { 
      timeout: 5000,
    });
    const status = res.status;
    const body = await res.json().catch(() => ({}));
    console.log(`[CRON] Health check response: ${status}`, body.status || '');
  } catch (err) {
    console.warn(`[CRON] Health check failed:`, err.message);
  }
}, {
  scheduled: true,
  timezone: 'Asia/Kolkata' // Optional: adjust as needed
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received: shutting down...');
  server.close(() => process.exit(0));
});