/** @file Hydrates hero, stats, about, contact and footer from the Profile and Stats tabs. */
import { CONFIG } from "../config.js";
import { logger } from "../utils/logger.js";
import {
  qs,
  qsa,
  escapeHTML,
  safeUrl,
  buildWhatsAppUrl,
  optimizeImageUrl,
} from "../utils/dom.js";

const icon = (paths) =>
  `<svg class="stat-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const ICONS = {
  belt: icon('<path d="M2 8h20v5H2zM10 7h4v7h-4zM11 14l-3 7M13 14l3 7"/>'),
  whistle: icon(
    '<circle cx="9" cy="14" r="6"/><path d="M9 8h12v4l-6 1M9 14h.01M13 3v2"/>',
  ),
  award: icon(
    '<circle cx="12" cy="9" r="6"/><path d="m9 14-2 8 5-3 5 3-2-8"/>',
  ),
  globe: icon(
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18"/>',
  ),
};

/** Social platforms. Sheet keys may be "facebook", "Facebook URL", "social_facebook_link", etc. */
const SOCIALS = [
  {
    id: "facebook",
    label: "Facebook",
    aliases: ["fb"],
    icon: '<path d="M14 21v-8h3l.5-4H14V7c0-1 .5-2 2-2h2V2h-3c-3 0-5 2-5 5v2H7v4h3v8"/>',
  },
  {
    id: "instagram",
    label: "Instagram",
    aliases: ["ig"],
    icon: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.500 6.500h.01"/>',
  },
  {
    id: "youtube",
    label: "YouTube",
    aliases: ["yt"],
    icon: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    aliases: [],
    icon: '<path d="M5 10v9M5 6.500v.01M10 19v-9M10 13a3.500 3.500 0 0 1 7 0v6"/>',
  },
  {
    id: "tiktok",
    label: "TikTok",
    aliases: ["tik_tok"],
    icon: '<path d="M14 3v11a3.500 3.500 0 1 1-3.500-3.500M14 3c.4 2.500 2.200 4.300 5 4.600"/>',
  },
  {
    id: "x",
    label: "X (Twitter)",
    aliases: ["twitter", "x_twitter"],
    icon: '<path d="M5 4l14 16M19 4 5 20"/>',
  },
];
const PLACEHOLDER =
  /(your[\s_-]?(name|page|handle|username|url|link|profile)|example\.|placeholder|paste|todo|tbd|username|xxx)/i;

/** "Facebook URL" / "social_facebook_link" -> "facebook". */
const socialKey = (key) =>
  String(key)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(social|follow)_/, "")
    .replace(/_(url|link|profile|page|handle|account)$/, "");

/** A real absolute http(s) profile URL, or '' for blanks, placeholders, relative links and bare domains. */
function socialUrl(value) {
  const text = String(value ?? "").trim();
  if (!/^https?:\/\//i.test(text) || PLACEHOLDER.test(text)) return "";
  try {
    const url = new URL(text);
    const real =
      url.hostname.includes(".") &&
      !/^(localhost|127\.)/.test(url.hostname) &&
      (url.pathname.length > 1 || url.search);
    return real ? text : "";
  } catch {
    return "";
  }
}

/**
 * Social links found in the Profile data, in a fixed platform order.
 * @param {Record<string,string>} profile
 * @returns {Array<{id:string, label:string, icon:string, url:string}>}
 */
export function socialLinks(profile = {}) {
  const found = new Map();
  Object.entries(profile).forEach(([key, value]) => {
    const base = socialKey(key);
    const item = SOCIALS.find((s) => s.id === base || s.aliases.includes(base));
    const url = item ? socialUrl(value) : "";
    if (url && !found.has(item.id)) found.set(item.id, url);
  });
  return SOCIALS.filter((s) => found.has(s.id)).map((s) => ({
    ...s,
    url: found.get(s.id),
  }));
}

/** Fills every [data-social] list; with no valid URLs the list stays hidden and takes no space. */
function renderSocial(profile) {
  const links = socialLinks(profile);
  qsa("[data-social]").forEach((list) => {
    list.hidden = !links.length;
    list.innerHTML = links
      .map(
        (
          s,
        ) => `<li><a href="${escapeHTML(s.url)}" target="_blank" rel="noopener noreferrer"
      aria-label="${escapeHTML(s.label)} (opens in a new tab)" title="${escapeHTML(s.label)}">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${s.icon}</svg></a></li>`,
      )
      .join("");
  });
}

/** First non-empty value among alternative sheet keys. */
const pick = (p, ...keys) => keys.map((k) => p[k]).find(Boolean) ?? "";

/** The WhatsApp number from the Profile tab, whichever key the sheet uses. */
/** Site contact details, used until (or unless) the Profile tab supplies valid ones. */
const DEFAULT_CONTACT = {
  phone: "+977 9841062274",
  whatsapp: "9779841062274",
  email: "hi@bablushiwakoti.com.np",
};
const digits = (value) => String(value ?? "").replace(/\D/g, "");

/** The WhatsApp number from the Profile tab (whatsapp, whatsapp_number or phone), else the default. */
export const whatsappNumber = (p = {}) => {
  const value = pick(p, "whatsapp", "whatsapp_number", "phone");
  return digits(value).length >= 8 && !/x{2,}/i.test(value)
    ? value
    : DEFAULT_CONTACT.whatsapp;
};

/** Sets text only when the sheet has a value, so static fallback copy survives. */
const setText = (selector, value) => {
  const el = qs(selector);
  if (el && value) el.textContent = value; // textContent is XSS-safe without escaping
};

/** Fills a figure with a responsive photo, or an editorial placeholder. */
function setPhoto(figure, url, alt, sizes) {
  const fallback = () => {
    figure.innerHTML = `<div class="photo-placeholder" role="img" aria-label="${escapeHTML(alt)}">BS</div>`;
  };
  const src = safeUrl(url);
  if (!src) return fallback();
  const { hero, widths } = CONFIG.IMAGEKIT_TRANSFORM;
  const img = new Image();
  img.alt = alt;
  img.decoding = "async";
  img.onerror = fallback;
  if (optimizeImageUrl(src, hero.width) !== src) {
    img.sizes = sizes;
    img.srcset = widths
      .map((w) => `${optimizeImageUrl(src, w)} ${w}w`)
      .join(", ");
  }
  img.src = optimizeImageUrl(src, hero.width);
  figure.replaceChildren(img);
}

function renderHero(p, name) {
  setText(".hero .eyebrow", p.rank);
  setText("#hero-title", p.full_name);
  setText(".brand", p.full_name);
  if (p.headline) {
    let el = qs(".hero__headline");
    if (!el) {
      el = document.createElement("p");
      el.className = "hero__headline";
      qs("#hero-title").after(el);
    }
    el.textContent = p.headline;
  }
  const portrait = qs(".hero .portrait");
  if (portrait)
    setPhoto(
      portrait,
      pick(p, "hero_image", "hero_image_url"),
      name,
      "(min-width: 50rem) 40vw, 100vw",
    );
}

function renderStats(stats) {
  const list = qs('[data-list="stats"]');
  if (!list) return;
  const rows = stats.filter((s) => s.label && s.value);
  if (!rows.length) {
    qsa(".skeleton", list).forEach((el) => el.closest("div").remove());
    return;
  }
  list.innerHTML = rows
    .map(
      (s) => `<div>
    <dt>${ICONS[String(s.icon).toLowerCase()] ?? ""}${escapeHTML(s.label)}</dt>
    <dd>${escapeHTML(s.value)}</dd></div>`,
    )
    .join("");
}

function renderAbout(p, name) {
  const column = qs("#about .about__bio");
  if (!column) return;
  const bio = pick(p, "bio_full", "bio"); // the About text; the hero no longer shows a bio
  if (bio) {
    qsa(".lead", column).forEach((el) => el.remove());
    column.insertAdjacentHTML(
      "beforeend",
      bio
        .split(/\n+/)
        .filter(Boolean)
        .map((text) => `<p class="lead">${escapeHTML(text)}</p>`)
        .join(""),
    );
  }
  let figure = qs("#about .portrait--about");
  if (!figure) {
    figure = document.createElement("figure");
    figure.className = "portrait portrait--about";
    qs("#about .about").append(figure);
  }
  setPhoto(
    figure,
    pick(p, "about_image", "about_image_url"),
    `${name} at the dojang`,
    "(min-width: 50rem) 32rem, 100vw",
  );

  const role = qs(".leadership p");
  if (role && p.dojang_name) {
    role.innerHTML =
      `<strong>Head Coach</strong><br>${escapeHTML(p.dojang_name)}` +
      (p.location ? `<br>${escapeHTML(p.location)}` : "");
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function renderContact(p) {
  setText(".dojang h3", p.dojang_name);
  const [address, links] = qsa(".dojang > p");
  const place = p.address || p.location;
  if (address && place) address.textContent = place;
  // Each value comes from the Profile tab when it is usable, otherwise from the site defaults.
  const sheetPhone = String(p.phone ?? "").trim();
  const phone =
    digits(sheetPhone).length >= 7 && !/x{2,}/i.test(sheetPhone)
      ? sheetPhone
      : DEFAULT_CONTACT.phone;
  const dial = phone.replace(/[^\d+]/g, "");
  const email = EMAIL_RE.test(String(p.email ?? "").trim())
    ? String(p.email).trim()
    : DEFAULT_CONTACT.email;
  if (links) {
    links.innerHTML = [
      `<a data-phone href="tel:${escapeHTML(dial)}">${escapeHTML(phone)}</a>`,
      `<a data-email href="mailto:${escapeHTML(encodeURI(email))}">${escapeHTML(email)}</a>`,
    ].join("<br>");
  }
  qsa("[data-phone]").forEach((a) => {
    // footer and contact stay in step
    a.href = `tel:${dial}`;
    a.textContent = phone;
  });
  qsa("[data-email]").forEach((a) => {
    a.href = `mailto:${encodeURI(email)}`;
    a.textContent = email;
  });

  const whatsapp =
    buildWhatsAppUrl(whatsappNumber(p), p.whatsapp_message) ||
    `https://wa.me/${DEFAULT_CONTACT.whatsapp}`;
  qsa(".hero [data-whatsapp], .dojang [data-whatsapp], .fab").forEach((a) => {
    a.hidden = false;
    a.href = whatsapp;
  });
}

/**
 * @param {Record<string,string>} [profile]
 * @param {Array<{label:string, value:string, icon:string}>} [stats]
 */
export function renderProfile(profile = {}, stats = []) {
  const name = profile.full_name || "Bablu Shiwakoti";
  renderStats(stats);
  // An empty profile means the tab failed or is blank: keep the static page and its contact details.
  if (!Object.keys(profile).length) {
    qsa("[data-social]").forEach((list) => {
      list.hidden = true;
    });
    const portrait = qs(".hero .portrait");
    if (portrait) setPhoto(portrait, "", name);
    return;
  }
  renderHero(profile, name);
  renderAbout(profile, name);
  renderContact(profile);
  renderSocial(profile);
  setText(".site-footer p", `© ${new Date().getFullYear()} ${name}`);
}

/** Case-insensitive column lookup, so "Name", "name " and "NAME" all work. */
const column = (row, key) =>
  String(
    Object.entries(row).find(([k]) => k.trim().toLowerCase() === key)?.[1] ??
      "",
  ).trim();

/** A real http(s) logo URL, or '' for blanks and placeholders such as "(ImageKit URL)". */
function logoUrl(value) {
  const url = String(value ?? "").trim();
  if (!/^https?:\/\//i.test(url) || !safeUrl(url)) return "";
  return /(placeholder|paste|example\.|your[\s_-]?(logo|url|link))/i.test(url)
    ? ""
    : url;
}

/**
 * An organization website: trimmed, blanks and placeholders ignored, "www.nta.org.np" gets https://.
 * Other protocols (javascript:, mailto:) and anything that is not a real domain are rejected.
 */
function websiteUrl(value) {
  let url = String(value ?? "").trim();
  if (
    !url ||
    url.startsWith("(") ||
    /(placeholder|paste|example\.|your[\s_-]?(site|website|url|link)|todo|tbd)/i.test(
      url,
    )
  )
    return "";
  if (!/^https?:\/\//i.test(url)) {
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url)) return ""; // some other protocol
    if (!/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#].*)?$/i.test(url))
      return "";
    url = `https://${url}`;
  }
  try {
    return new URL(url).hostname.includes(".") ? url : "";
  } catch {
    return "";
  }
}

/**
 * Rows from the Affiliations tab (name, role, logo_url, optional website_url): rows without a real name are dropped,
 * and a placeholder logo becomes '' so the organization still shows without a logo.
 * @param {Array<Record<string,string>>} [rows]
 * @returns {Array<{name:string, role:string, logo:string, url:string}>}
 */
export function parseAffiliations(rows = []) {
  return rows
    .map((row) => ({
      name: column(row, "name"),
      role: column(row, "role"),
      logo: logoUrl(column(row, "logo_url")),
      url: websiteUrl(column(row, "website_url")),
    }))
    .filter((a) => a.name && !a.name.startsWith("("));
}

/**
 * Replaces the static affiliation pills in the hero with the sheet's rows.
 * With no valid rows (sheet empty or failed) the static fallback stays.
 */
export function renderAffiliations(rows = []) {
  const box = qs("#hero-affiliations");
  const items = parseAffiliations(rows);
  if (!box || !items.length) return;
  box.innerHTML = items
    .map((a) => {
      // Small logos: resize through ImageKit, except SVGs, which are already light.
      const src =
        a.logo && !/\.svg(\?|$)/i.test(a.logo)
          ? optimizeImageUrl(a.logo, 96)
          : a.logo;
      const inner = `${src ? `<img class="affiliation__logo" src="${escapeHTML(src)}" alt="${escapeHTML(a.name)} logo" width="32" height="32" loading="eager" decoding="async">` : ""}
      <span class="affiliation__text"><span class="affiliation__name">${escapeHTML(a.name)}</span>${a.role ? `<span class="affiliation__role">${escapeHTML(a.role)}</span>` : ""}</span>`;
      // With a website the pill is a link with a small arrow; without one it is a plain, static pill.
      return a.url
        ? `<a class="affiliation-pill is-link" href="${escapeHTML(a.url)}" target="_blank" rel="noopener noreferrer" aria-label="Visit ${escapeHTML(a.name)} website">${inner}<span class="affiliation__arrow" aria-hidden="true">↗</span></a>`
        : `<div class="affiliation-pill">${inner}</div>`;
    })
    .join("");
  // A logo that fails to load is removed; the name and role stay.
  qsa(".affiliation__logo", box).forEach((img) => {
    const drop = () => img.remove();
    img.addEventListener("error", drop, { once: true });
    if (img.complete && img.naturalWidth === 0) drop();
  });
}
