/** @file Accessible image lightbox built on the native <dialog>. */
import { qs, escapeHTML, safeUrl } from "../utils/dom.js";

/** @returns {{openLightbox: (item: Record<string,string>) => void, closeLightbox: () => void}} */
export function initLightbox() {
  const dialog = qs("#lightbox");
  const noop = { openLightbox() {}, closeLightbox() {} };
  if (!dialog) return noop;
  const img = qs("[data-lightbox-image]", dialog);
  const title = qs("#lightbox-title", dialog);
  const text = qs("[data-lightbox-text]", dialog);
  const BLANK = "data:,";
  let opener = null;

  const closeLightbox = () => {
    if (dialog.open) dialog.close();
  };

  function openLightbox(item) {
    if (typeof dialog.showModal !== "function") {
      const fallback = safeUrl(item.image_url);
      if (fallback) window.open(fallback, "_blank", "noopener");
      return;
    }
    opener = document.activeElement;
    img.src = safeUrl(item.image_url) || BLANK;
    img.alt = item.title || "";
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

  // Escape is handled natively by <dialog>; this covers cleanup for every way of closing.
  dialog.addEventListener("close", () => {
    document.documentElement.style.overflow = "";
    img.src = BLANK;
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
