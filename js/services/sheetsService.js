/** @file Fetches, caches and parses the five published Google Sheets CSVs. */
import { CONFIG } from "../config.js";
import { logger } from "../utils/logger.js";
import { parseCSV, parseKeyValueSheet } from "../utils/csvParser.js";

const cacheKey = (name) => `bp:sheet:${name}`;

/** @returns {{time:number, url:string, rows:object[]}|null} */
function readCache(name, url) {
  try {
    const entry = JSON.parse(sessionStorage.getItem(cacheKey(name)));
    return entry?.url === url && Array.isArray(entry.rows) ? entry : null;
  } catch {
    return null;
  }
}

function writeCache(name, url, rows) {
  try {
    sessionStorage.setItem(
      cacheKey(name),
      JSON.stringify({ time: Date.now(), url, rows }),
    );
  } catch (err) {
    logger.warn(`Could not cache "${name}"`, err);
  }
}

async function download(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.trimStart().startsWith("<")) {
      throw new Error(
        "Received HTML, not CSV. Check the tab is published as CSV.",
      );
    }
    return parseCSV(text);
  } finally {
    clearTimeout(timer);
  }
}

/** Loads one tab: fresh cache, then network, then expired cache as a last resort. */
async function loadSheet(name, url, bypass) {
  const start = performance.now();
  const done = (rows, source) => {
    logger.info(
      `${name}: ${rows.length} rows from ${source} in ${(performance.now() - start).toFixed(0)} ms`,
    );
    return rows;
  };
  if (!/^https:\/\//.test(url))
    throw new Error("CSV URL not configured in config.js");

  const cached = readCache(name, url);
  if (!bypass && cached && Date.now() - cached.time < CONFIG.CACHE_TTL_MS) {
    return done(cached.rows, "cache");
  }
  try {
    const rows = await download(url);
    writeCache(name, url, rows);
    return done(rows, "network");
  } catch (err) {
    if (!cached) throw err;
    logger.warn(`${name}: fetch failed, using expired cache.`, err.message);
    return done(cached.rows, "stale cache");
  }
}

/**
 * Loads every tab concurrently. Never rejects because of a failed tab: that
 * tab comes back empty and is listed in `errors`.
 * Add `?nocache=1` to the page URL to skip the cache.
 * @returns {Promise<{profile:Record<string,string>, stats:object[], credentials:object[],
 *   coaching:object[], media:object[], errors:Array<{sheet:string, message:string}>}>}
 */
export async function fetchAllSheetData() {
  const start = performance.now();
  const bypass =
    new URLSearchParams(window.location.search).get("nocache") === "1";
  const entries = Object.entries(CONFIG.SHEETS);
  const results = await Promise.allSettled(
    entries.map(([name, url]) => loadSheet(name, url, bypass)),
  );

  const data = { errors: [] };
  results.forEach((result, i) => {
    const [name] = entries[i];
    if (result.status === "fulfilled") {
      data[name] = result.value;
    } else {
      data[name] = [];
      data.errors.push({ sheet: name, message: result.reason.message });
      logger.error(`${name}: ${result.reason.message}`);
    }
  });
  data.profile = parseKeyValueSheet(data.profile);

  logger.group(
    `Sheets loaded in ${(performance.now() - start).toFixed(0)} ms`,
    () => {
      entries.forEach(([name]) => {
        const failed = data.errors.some((e) => e.sheet === name);
        const count =
          name === "profile"
            ? Object.keys(data.profile).length
            : data[name].length;
        logger.info(`${name}: ${failed ? "FAILED" : count}`);
      });
    },
  );
  return data;
}
