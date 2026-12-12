/** @file Page preloader control. */
import { logger } from "../utils/logger.js";

const MAX_WAIT_MS = 3500;
const MIN_VISIBLE_MS = 700; // lets the belt-line reveal finish
let hidden = false;

/** Fades out `#page-loader`, then removes it. Safe to call more than once. */
export function hidePageLoader() {
  const loader = document.getElementById("page-loader");
  if (hidden || !loader) return;
  hidden = true;
  const run = () => {
    loader.style.pointerEvents = "none";
    loader.classList.add("is-loaded");
    const remove = () => loader.remove();
    loader.addEventListener("transitionend", remove, { once: true });
    setTimeout(remove, 800); // in case the transition never fires
  };
  setTimeout(run, Math.max(0, MIN_VISIBLE_MS - performance.now()));
}

// Safety net: the loader never outlives a hung request.
setTimeout(() => {
  if (!hidden) logger.warn("Loader safety timeout reached; hiding loader.");
  hidePageLoader();
}, MAX_WAIT_MS);
