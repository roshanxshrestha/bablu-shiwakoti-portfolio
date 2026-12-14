/** @file Site-wide configuration. This is the only file you edit to connect real data. */

/** Recursively freezes an object so settings cannot be changed at runtime. */
const deepFreeze = (obj) => {
  Object.values(obj).forEach(
    (v) => v && typeof v === "object" && deepFreeze(v),
  );
  return Object.freeze(obj);
};

const PUB_BASE =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTfwJ3DrB64K_iJHsQXrWsim9_WM-soxIJYq3kYppkZbVEZyZfWFaOd3wLbSQBJtPof6yoF0KlRol__/pub";
const csvByGid = (gid) => `${PUB_BASE}?gid=${gid}&single=true&output=csv`;

export const CONFIG = deepFreeze({
  DEBUG: false, // set to false before production
  CACHE_TTL_MS: 5 * 60 * 1000,
  FETCH_TIMEOUT_MS: 8000,
  DEFAULT_COUNTRY_CODE: "977",
  /** Google Sheets: File > Share > Publish to web > (tab) > CSV */
  SHEETS: {
    profile: csvByGid("0"),
    stats: csvByGid("1439926159"),
    credentials: csvByGid("111260124"),
    coaching: csvByGid("1104620339"),
    media: csvByGid("650453827"),
    affiliations: csvByGid("837697409"), // columns: name, role, logo_url
  },
  FORMSPREE_ENDPOINT: "https://formspree.io/f/mdezevqq",
  IMAGEKIT_TRANSFORM: {
    hosts: ["ik.imagekit.io"], // add your custom ImageKit domain here, if any
    widths: [400, 800, 1200],
    card: { width: 800, quality: 80 },
    hero: { width: 1200, quality: 85 },
  },
});
