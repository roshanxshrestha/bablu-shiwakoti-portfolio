/** @file Small, safe DOM and URL helpers. */
import { CONFIG } from "../config.js";

/** @returns {Element|null} */
export const qs = (selector, parent = document) =>
  parent.querySelector(selector);

/** @returns {Element[]} */
export const qsa = (selector, parent = document) => [
  ...parent.querySelectorAll(selector),
];

const ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes text for HTML content and quoted attributes.
 * It does not validate URLs: pass those through safeUrl() first.
 */
export const escapeHTML = (str) =>
  String(str ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** Returns the URL only if it is http(s) or relative, otherwise ''. Blocks `javascript:` links. */
export function safeUrl(url) {
  const value = String(url ?? "").trim();
  if (!value) return "";
  try {
    return ["http:", "https:"].includes(
      new URL(value, document.baseURI).protocol,
    )
      ? value
      : "";
  } catch {
    return "";
  }
}

/**
 * @param {string|number} phone any formatting; bare 10-digit Nepal mobiles get +977
 * @param {string} [message]
 * @returns {string} wa.me link, or '' when the number is unusable
 */
export function buildWhatsAppUrl(phone, message = "") {
  let digits = String(phone ?? "")
    .replace(/\D/g, "")
    .replace(/^00/, "");
  if (/^9[678]\d{8}$/.test(digits))
    digits = CONFIG.DEFAULT_COUNTRY_CODE + digits;
  if (digits.length < 8 || digits.length > 15) return "";
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${query}`;
}

/**
 * Adds ImageKit resize/format transforms. Other URLs, signed URLs and URLs
 * that already carry a transform are returned unchanged.
 * @param {string} url
 * @param {number} [width]
 */
export function optimizeImageUrl(
  url,
  width = CONFIG.IMAGEKIT_TRANSFORM.card.width,
) {
  const { hosts, card, hero } = CONFIG.IMAGEKIT_TRANSFORM;
  try {
    const parsed = new URL(url);
    if (
      !hosts.includes(parsed.hostname) ||
      parsed.searchParams.has("tr") ||
      parsed.searchParams.has("ik-s") ||
      parsed.pathname.includes("/tr:")
    )
      return url;
    const quality = width >= hero.width ? hero.quality : card.quality;
    const [base, hash] = url.split("#");
    const joiner = parsed.search ? "&" : "?";
    return `${base}${joiner}tr=w-${Math.round(width)},f-auto,q-${quality}${hash ? `#${hash}` : ""}`;
  } catch {
    return url;
  }
}

/** Builds a `srcset` value for ImageKit images; '' for any other URL. */
export function buildSrcSet(url, widths = CONFIG.IMAGEKIT_TRANSFORM.widths) {
  if (optimizeImageUrl(url) === url) return "";
  return widths.map((w) => `${optimizeImageUrl(url, w)} ${w}w`).join(", ");
}
