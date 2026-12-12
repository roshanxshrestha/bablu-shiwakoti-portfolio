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

/** First non-empty value among alternative sheet keys. */
const pick = (p, ...keys) => keys.map((k) => p[k]).find(Boolean) ?? "";

/** The WhatsApp number from the Profile tab, whichever key the sheet uses. */
export const whatsappNumber = (p = {}) =>
  pick(p, "whatsapp", "whatsapp_number", "phone");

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
  setText(".hero .lead", p.bio_short);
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
  if (p.bio_full) {
    qsa(".lead", column).forEach((el) => el.remove());
    column.insertAdjacentHTML(
      "beforeend",
      p.bio_full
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

function renderContact(p) {
  setText(".dojang h3", p.dojang_name);
  const [address, links] = qsa(".dojang > p");
  const place = p.address || p.location;
  if (address && place) address.textContent = place;
  if (links && (p.phone || p.email)) {
    const dial = String(p.phone ?? "").replace(/[^\d+]/g, "");
    links.innerHTML = [
      dial && `<a href="tel:${escapeHTML(dial)}">${escapeHTML(p.phone)}</a>`,
      p.email &&
        `<a href="mailto:${escapeHTML(encodeURI(p.email))}">${escapeHTML(p.email)}</a>`,
    ]
      .filter(Boolean)
      .join("<br>");
  }

  const whatsapp = buildWhatsAppUrl(whatsappNumber(p), p.whatsapp_message);
  if (!whatsapp)
    logger.warn(
      "No usable WhatsApp number in Profile (keys: whatsapp, whatsapp_number, phone); WhatsApp buttons hidden.",
    );
  qsa(".hero [data-whatsapp], .dojang [data-whatsapp], .fab").forEach((a) => {
    a.hidden = !whatsapp;
    if (whatsapp) a.href = whatsapp;
  });

  qsa(".social a").forEach((a) => {
    const url = safeUrl(p[a.getAttribute("aria-label").toLowerCase()]);
    a.closest("li").hidden = !url;
    if (url)
      Object.assign(a, {
        href: url,
        target: "_blank",
        rel: "noopener noreferrer",
      });
  });
}

/**
 * @param {Record<string,string>} [profile]
 * @param {Array<{label:string, value:string, icon:string}>} [stats]
 */
export function renderProfile(profile = {}, stats = []) {
  const name = profile.full_name || "Bablu Shiwakoti";
  renderStats(stats);
  // An empty profile means the tab failed or is blank: keep the static page.
  if (!Object.keys(profile).length) {
    qsa(".hero [data-whatsapp], .dojang [data-whatsapp], .fab").forEach((a) => {
      a.hidden = true;
    });
    qsa(".social li").forEach((li) => {
      li.hidden = true;
    });
    const portrait = qs(".hero .portrait");
    if (portrait) setPhoto(portrait, "", name);
    return;
  }
  renderHero(profile, name);
  renderAbout(profile, name);
  renderContact(profile);
  setText(".site-footer p", `© ${new Date().getFullYear()} ${name}`);
}
