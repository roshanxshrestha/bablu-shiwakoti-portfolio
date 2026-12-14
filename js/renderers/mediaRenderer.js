/** @file News, media and certification grid, with an optional multi-photo slider per card. */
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

const AUTO_MS = 4500; // time between automatic slides
const SWIPE_PX = 40; // minimum horizontal travel for a swipe
const PLACEHOLDER =
  /(placeholder|paste|example\.|your[\s_-]?(image|url|link)|todo|tbd)/i;
const SIZES = "(min-width: 64rem) 24rem, (min-width: 48rem) 50vw, 100vw";
const CHEVRON = {
  prev: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
};
let destroyers = []; // cleanup callbacks for the sliders currently on the page

/**
 * Splits the image_url cell on pipes, new lines, or commas between URLs, and keeps
 * only real, unique http(s) URLs. Commas inside a URL (ImageKit "tr=w-800,f-auto") survive.
 * @param {string} value
 * @returns {string[]}
 */
export function parseImageUrls(value) {
  const seen = new Set();
  return String(value ?? "")
    .split(/\s*[|\n\r]+\s*|\s*,(?:\s+|(?=https?:\/\/))/i)
    .map((url) => url.trim())
    .filter(
      (url) =>
        /^https?:\/\//i.test(url) &&
        !PLACEHOLDER.test(url) &&
        safeUrl(url) &&
        !seen.has(url) &&
        seen.add(url),
    );
}

function toCategory(type) {
  const value = String(type ?? "")
    .trim()
    .toLowerCase();
  if (value.startsWith("cert")) return "certification";
  if (value.startsWith("apprec")) return "appreciation";
  return value || "news";
}

const placeholder = (label, frame = true) =>
  `<div class="${frame ? "media__frame " : ""}photo-placeholder" aria-hidden="true">${escapeHTML(label)}</div>`;

function image(url, alt, label) {
  const srcset = buildSrcSet(url);
  return `<img src="${escapeHTML(optimizeImageUrl(url, CONFIG.IMAGEKIT_TRANSFORM.card.width))}"
    ${srcset ? `srcset="${escapeHTML(srcset)}" sizes="${SIZES}"` : ""}
    alt="${escapeHTML(alt)}" loading="lazy" decoding="async" data-label="${escapeHTML(label)}">`;
}

function slider(photos, title, label) {
  const n = photos.length;
  const slides = photos
    .map(
      (url, i) =>
        `<div class="slider__slide${i ? "" : " is-active"}"${i ? ' aria-hidden="true"' : ""}>${image(
          url,
          i ? `${title} (photo ${i + 1} of ${n})` : title,
          label,
        )}</div>`,
    )
    .join("");
  const dots = photos
    .map(
      (_, i) =>
        `<button type="button" class="slider__dot" data-to="${i}" aria-label="Show image ${i + 1} of ${n}"${i ? "" : ' aria-current="true"'}></button>`,
    )
    .join("");
  const arrow = (dir, text) =>
    `<button type="button" class="slider__btn slider__btn--${dir}" data-dir="${dir}" aria-label="${text}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${CHEVRON[dir]}</svg></button>`;
  return `<div class="media__frame slider" role="group" aria-roledescription="carousel" aria-label="${escapeHTML(title)}, ${n} photos" data-current="0">
    ${slides}${arrow("prev", "Previous image")}${arrow("next", "Next image")}
    <span class="slider__count" aria-hidden="true">1 / ${n}</span>
    <div class="slider__dots">${dots}</div>
  </div>`;
}

/** Lower-cased text a visitor can search: title, organization, date or year, category and summary. */
function searchText(item) {
  return [
    item.title,
    item.source_or_issuer,
    item.organization,
    item.date,
    item.year,
    item.type,
    toCategory(item.type),
    item.summary,
    item.description,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function card(item, index) {
  const { photos } = item;
  const link = safeUrl(item.link_url);
  const title = escapeHTML(item.title);
  const label = item.type || "News";
  let thumb;
  if (photos.length > 1) thumb = slider(photos, item.title, label);
  else if (photos.length === 1)
    thumb = image(photos[0], item.title, label).replace(
      "<img ",
      '<img class="media__frame" ',
    );
  else thumb = placeholder(label);
  const meta = [item.type, item.source_or_issuer, item.date]
    .filter(Boolean)
    .map(escapeHTML)
    .join(", ");
  return `<article class="media" data-category="${escapeHTML(toCategory(item.type))}" data-search="${escapeHTML(searchText(item))}"${photos.length ? ` data-index="${index}"` : ""}>
    ${thumb}
    <h3>${photos.length ? `<button type="button" aria-haspopup="dialog">${title}</button>` : title}</h3>
    ${meta ? `<p class="meta">${meta}</p>` : ""}
    ${item.summary ? `<p>${escapeHTML(item.summary)}</p>` : ""}
    ${link ? `<a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" aria-label="View source: ${title}">View Source</a>` : ""}
  </article>`;
}

/**
 * Wires one slider: arrows, dots, keys, swipe, and auto-advance that pauses on hover, touch and
 * keyboard focus, while off screen (this also covers cards hidden by filters or Show More), in a
 * background tab, and under reduced motion. Uses one timeout at a time, so nothing can leak.
 * @param {HTMLElement} root
 * @returns {() => void} cleanup
 */
function initSlider(root) {
  const slides = qsa(".slider__slide", root);
  const dots = qsa(".slider__dot", root);
  const counter = qs(".slider__count", root);
  const total = slides.length;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const state = {
    hover: false,
    focus: false,
    touch: false,
    visible: !("IntersectionObserver" in window),
  };
  let index = 0;
  let timer = 0;
  let startX = 0;
  let startY = 0;

  const canAuto = () =>
    !reduce.matches &&
    !document.hidden &&
    state.visible &&
    !state.hover &&
    !state.focus &&
    !state.touch;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };
  const schedule = () => {
    stop();
    if (canAuto()) timer = setTimeout(() => show(index + 1), AUTO_MS);
  };

  function show(next) {
    index = (next + total) % total;
    slides.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === index);
      slide.setAttribute("aria-hidden", String(i !== index));
    });
    dots.forEach((dot, i) =>
      i === index
        ? dot.setAttribute("aria-current", "true")
        : dot.removeAttribute("aria-current"),
    );
    counter.textContent = `${index + 1} / ${total}`;
    root.dataset.current = String(index);
    schedule(); // every change, manual or automatic, restarts the countdown
  }

  root.addEventListener("click", (event) => {
    const control = event.target.closest(".slider__btn, .slider__dot");
    if (!control) return;
    event.stopPropagation(); // never opens the lightbox
    show(
      control.classList.contains("slider__dot")
        ? Number(control.dataset.to)
        : index + (control.dataset.dir === "prev" ? -1 : 1),
    );
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    show(index + (event.key === "ArrowLeft" ? -1 : 1));
  });
  root.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") {
      state.hover = true;
      stop();
    }
  });
  root.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") {
      state.hover = false;
      schedule();
    }
  });
  root.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) {
      state.focus = true;
      stop();
    }
  });
  root.addEventListener("focusout", (e) => {
    if (!root.contains(e.relatedTarget)) {
      state.focus = false;
      schedule();
    }
  });
  root.addEventListener(
    "touchstart",
    (e) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      state.touch = true;
      stop();
    },
    { passive: true },
  );
  root.addEventListener(
    "touchend",
    (e) => {
      state.touch = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5)
        show(index + (dx < 0 ? 1 : -1));
      else schedule();
    },
    { passive: true },
  );
  root.addEventListener(
    "touchcancel",
    () => {
      state.touch = false;
      schedule();
    },
    { passive: true },
  );

  const observer =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            state.visible = entries[entries.length - 1].isIntersecting;
            schedule();
          },
          { threshold: 0.25 },
        )
      : null;
  observer?.observe(root);
  document.addEventListener("visibilitychange", schedule);
  reduce.addEventListener("change", schedule);
  show(0);

  return () => {
    stop();
    observer?.disconnect();
    document.removeEventListener("visibilitychange", schedule);
    reduce.removeEventListener("change", schedule);
  };
}

/**
 * The expandable search control in the media toolbar: icon button that opens an inline field.
 * Escape clears the text first, then collapses. Returns the input so the filters can use it.
 * @returns {{input: HTMLInputElement}|null}
 */
function initMediaSearch() {
  const root = qs("[data-media-search]");
  if (!root) return null;
  const toggle = qs(".media-search__toggle", root);
  const input = qs(".media-search__input", root);
  const clear = qs(".media-search__clear", root);
  if (root.dataset.wired) return { input }; // render can run again; wire the control only once
  root.dataset.wired = "true";

  const setOpen = (open) => {
    root.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  };
  const reset = () => {
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  toggle.addEventListener("click", () => {
    if (!root.classList.contains("is-open")) setOpen(true);
    else if (input.value) input.focus();
    else setOpen(false);
  });
  input.addEventListener("input", () => {
    clear.hidden = !input.value;
  });
  clear.addEventListener("click", () => {
    reset();
    input.focus();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (input.value) {
      reset();
      return;
    }
    setOpen(false);
    toggle.focus();
  });
  return { input };
}

/**
 * @param {Array<Record<string,string>>} [rows]
 * @param {(item: Record<string,string> & {images: string[], index: number}) => void} [onOpenLightbox] receives the row
 *   with images (all parsed photos, sized for full screen), index (the photo showing on the card) and
 *   image_url (that same photo)
 */
export function renderMedia(rows = [], onOpenLightbox = () => {}) {
  const list = qs('[data-list="media"]');
  if (!list) return;
  destroyers.forEach((destroy) => destroy());
  destroyers = [];

  const items = rows
    .filter((r) => r.title)
    .map((r) => ({ ...r, photos: parseImageUrls(r.image_url) }));
  list.innerHTML = items.map(card).join("");

  qsa("img", list).forEach((img) =>
    img.addEventListener(
      "error",
      () => {
        img.outerHTML = placeholder(
          img.dataset.label,
          !img.closest(".slider__slide"),
        );
      },
      { once: true },
    ),
  );
  qsa(".slider", list).forEach((root) => destroyers.push(initSlider(root)));

  // One delegated handler covers mouse, touch and the keyboard-focusable title button.
  list.onclick = (event) => {
    if (event.target.closest("a, .slider__btn, .slider__dot")) return;
    const el = event.target.closest(".media[data-index]");
    if (!el) return;
    const { photos, ...item } = items[Number(el.dataset.index)];
    const full = photos.map((url) => optimizeImageUrl(url, 1600));
    const current = Number(qs(".slider", el)?.dataset.current ?? 0);
    onOpenLightbox({
      ...item,
      image_url: full[current] ?? full[0],
      images: full,
      index: full[current] ? current : 0,
    });
  };
  wireFilters("media", {
    pageSize: { desktop: 6, mobile: 3 },
    anchor: "#media-title",
    search: initMediaSearch() ?? undefined,
  });
}
