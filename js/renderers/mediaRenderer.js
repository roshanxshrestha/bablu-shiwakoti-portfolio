/** @file News, media and certification grid. */
import { CONFIG } from "../config.js";
import {
  qs,
  qsa,
  escapeHTML,
  safeUrl,
  optimizeImageUrl,
  buildSrcSet,
} from "../utils/dom.js";
import { wireFilters } from "./credentialsRenderer.js";

function toCategory(type) {
  const value = String(type ?? "")
    .trim()
    .toLowerCase();
  if (value.startsWith("cert")) return "certification";
  if (value.startsWith("apprec")) return "appreciation";
  return value || "news";
}

const placeholder = (label) =>
  `<div class="media__frame photo-placeholder" aria-hidden="true">${escapeHTML(label)}</div>`;

function card(item, index) {
  const image = safeUrl(item.image_url);
  const link = safeUrl(item.link_url);
  const title = escapeHTML(item.title);
  const type = escapeHTML(item.type || "News");
  const srcset = image ? buildSrcSet(image) : "";
  const thumb = image
    ? `<img class="media__frame" src="${escapeHTML(optimizeImageUrl(image, CONFIG.IMAGEKIT_TRANSFORM.card.width))}"
        ${srcset ? `srcset="${escapeHTML(srcset)}" sizes="(min-width: 50rem) 24rem, 100vw"` : ""}
        alt="${title}" loading="lazy" decoding="async" data-label="${type}">`
    : placeholder(item.type || "News");
  const meta = [item.type, item.source_or_issuer, item.date]
    .filter(Boolean)
    .map(escapeHTML)
    .join(", ");
  return `<article class="media" data-category="${escapeHTML(toCategory(item.type))}"${image ? ` data-index="${index}"` : ""}>
    ${thumb}
    <h3>${image ? `<button type="button" aria-haspopup="dialog">${title}</button>` : title}</h3>
    ${meta ? `<p class="meta">${meta}</p>` : ""}
    ${item.summary ? `<p>${escapeHTML(item.summary)}</p>` : ""}
    ${link ? `<a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" aria-label="View source: ${title}">View Source</a>` : ""}
  </article>`;
}

/**
 * @param {Array<Record<string,string>>} [rows]
 * @param {(item: Record<string,string>) => void} [onOpenLightbox] receives the row,
 *   with image_url validated and sized for full-screen viewing
 */
export function renderMedia(rows = [], onOpenLightbox = () => {}) {
  const list = qs('[data-list="media"]');
  if (!list) return;
  const items = rows.filter((r) => r.title);
  list.innerHTML = items.map(card).join("");

  qsa("img", list).forEach((img) =>
    img.addEventListener(
      "error",
      () => {
        img.outerHTML = placeholder(img.dataset.label);
      },
      { once: true },
    ),
  );

  // One delegated handler covers mouse, touch and the keyboard-focusable title button.
  list.onclick = (event) => {
    if (event.target.closest("a")) return;
    const el = event.target.closest(".media[data-index]");
    if (!el) return;
    const item = items[Number(el.dataset.index)];
    onOpenLightbox({
      ...item,
      image_url: optimizeImageUrl(safeUrl(item.image_url), 1600),
    });
  };
  wireFilters("media", {
    pageSize: { desktop: 6, mobile: 3 },
    anchor: "#media-title",
  });
}
