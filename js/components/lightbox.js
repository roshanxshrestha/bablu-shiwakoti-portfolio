/** @file Accessible lightbox built on the native <dialog>, with an expanding photo gallery for multi-image items. */
import { qs, escapeHTML, safeUrl } from "../utils/dom.js";

/**
 * item: { title, image_url, images?: string[], index?: number, source_or_issuer, date, summary, link_url }
 * With one image the modal shows it centred; with two or more it shows the expanding gallery.
 * @returns {{openLightbox: (item: Record<string,any>) => void, closeLightbox: () => void}}
 */
export function initLightbox() {
  const dialog = qs("#lightbox");
  const noop = { openLightbox() {}, closeLightbox() {} };
  if (!dialog) return noop;
  const img = qs("[data-lightbox-image]", dialog);
  const title = qs("#lightbox-title", dialog);
  const text = qs("[data-lightbox-text]", dialog);
  const BLANK = "data:,";

  // The gallery lives next to the single image and is only shown for 2+ photos.
  const gallery = document.createElement("div");
  gallery.className = "gallery";
  gallery.hidden = true;
  gallery.setAttribute("role", "group");
  img.after(gallery);

  let opener = null;
  let panels = [];
  let active = 0;

  const closeLightbox = () => {
    if (dialog.open) dialog.close();
  };

  /** Expands one panel; the others compress beside it. Stays put when the pointer leaves. */
  function activate(next) {
    if (!panels.length) return;
    active = (next + panels.length) % panels.length;
    panels.forEach((panel, i) => {
      panel.classList.toggle("is-active", i === active);
      if (i === active) panel.setAttribute("aria-current", "true");
      else panel.removeAttribute("aria-current");
    });
  }

  function buildGallery(images, name, start) {
    panels = images.map((url, i) => {
      const panel = document.createElement("button");
      panel.type = "button";
      panel.className = "gallery__panel";
      panel.setAttribute(
        "aria-label",
        `${name}, photo ${i + 1} of ${images.length}`,
      );
      const photo = new Image();
      photo.src = url;
      photo.alt = ""; // the button already carries the name
      photo.decoding = "async";
      panel.append(photo);
      panel.addEventListener("click", () => activate(i)); // taps and clicks
      panel.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") activate(i);
      }); // desktop hover
      return panel;
    });
    gallery.setAttribute("aria-label", `Photos: ${name}`);
    gallery.replaceChildren(...panels);
    activate(start);
  }

  function openLightbox(item) {
    if (typeof dialog.showModal !== "function") {
      const fallback = safeUrl(item.image_url);
      if (fallback) window.open(fallback, "_blank", "noopener");
      return;
    }
    opener = document.activeElement;
    const list =
      Array.isArray(item.images) && item.images.length
        ? item.images
        : [item.image_url];
    const images = list.map(safeUrl).filter(Boolean);
    const start = Number.isInteger(item.index)
      ? item.index
      : Math.max(0, images.indexOf(safeUrl(item.image_url)));

    if (images.length > 1) {
      img.hidden = true;
      img.src = BLANK;
      gallery.hidden = false;
      buildGallery(
        images,
        item.title || "Photos",
        Math.min(start, images.length - 1),
      );
    } else {
      gallery.hidden = true;
      gallery.replaceChildren();
      panels = [];
      img.hidden = false;
      img.src = images[0] || BLANK;
      img.alt = item.title || "";
    }

    title.textContent = item.title || "";
    const meta = [item.source_or_issuer, item.date]
      .filter(Boolean)
      .map(escapeHTML)
      .join(", ");
    const link = safeUrl(item.link_url);
    text.innerHTML =
      `${meta ? `<span class="meta">${meta}</span><br>` : ""}${escapeHTML(item.summary)}` +
      (link
        ? `<br><a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">View Source</a>`
        : "");
    document.documentElement.style.overflow = "hidden";
    dialog.showModal();
  }

  // Left and Right switch the expanded photo; Escape is handled natively by <dialog>.
  dialog.addEventListener("keydown", (e) => {
    if (panels.length < 2 || (e.key !== "ArrowLeft" && e.key !== "ArrowRight"))
      return;
    e.preventDefault();
    activate(active + (e.key === "ArrowLeft" ? -1 : 1));
  });

  // Cleanup for every way of closing.
  dialog.addEventListener("close", () => {
    document.documentElement.style.overflow = "";
    img.src = BLANK;
    gallery.replaceChildren();
    panels = [];
    opener?.focus?.();
    opener = null;
  });
  dialog.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) return closeLightbox();
    const box = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= box.left &&
      e.clientX <= box.right &&
      e.clientY >= box.top &&
      e.clientY <= box.bottom;
    if (!inside) closeLightbox(); // backdrop click
  });
  return { openLightbox, closeLightbox };
}
