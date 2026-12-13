/** @file Header behaviour: mobile drawer, clean in-page links, scroll state and active-section highlight. */
import { qs, qsa } from "../utils/dom.js";

const reduceMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const cleanUrl = () =>
  history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search,
  );

/** @returns {HTMLElement|null} the element a "#id" hash points to */
function targetFor(hash) {
  try {
    return document.getElementById(decodeURIComponent(hash.replace(/^#/, "")));
  } catch {
    return null;
  }
}

/** Smooth-scrolls to an element, moves focus to it, and keeps #hash out of the address bar. */
function goTo(target) {
  target.scrollIntoView({
    behavior: reduceMotion() ? "auto" : "smooth",
    block: "start",
  });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true }); // keeps skip-links and screen readers working
  cleanUrl();
}

// A hash the visitor arrived with: removed from the address bar at once, scrolled to after rendering.
let pendingHash = window.location.hash;
if (pendingHash) cleanUrl();

/** Call once the page content has rendered, so the scroll lands on the final layout. */
export function scrollToInitialHash() {
  const target = pendingHash ? targetFor(pendingHash) : null;
  pendingHash = "";
  if (target) requestAnimationFrame(() => goTo(target));
}

export function initNavigation() {
  const header = qs(".site-header");
  const toggle = qs(".nav-toggle");
  const nav = qs("#site-nav");
  const desktop = matchMedia("(min-width: 50rem)");
  const isOpen = () => Boolean(nav?.classList.contains("is-open"));

  const setOpen = (open) => {
    if (!nav || !toggle) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
    document.documentElement.style.overflow = open ? "hidden" : "";
  };

  // Internal links (also ones rendered later): scroll smoothly, close the drawer, no #hash in the URL.
  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || link.target === "_blank" || link.hasAttribute("download"))
      return;
    event.preventDefault();
    const href = link.getAttribute("href");
    const target = href.length > 1 ? targetFor(href) : null;
    setOpen(false); // restores page scrolling before we scroll
    if (target) goTo(target);
    else cleanUrl();
  });
  // A hash typed or pasted into the address bar while the page is open.
  addEventListener("hashchange", () => {
    const target = targetFor(window.location.hash);
    if (target) goTo(target);
    else cleanUrl();
  });

  if (!header || !toggle || !nav) return;

  toggle.addEventListener("click", () => setOpen(!isOpen()));
  document.addEventListener("click", (e) => {
    if (isOpen() && !header.contains(e.target)) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });
  desktop.addEventListener("change", () => setOpen(false));

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      header.classList.toggle("is-scrolled", window.scrollY > 24);
      ticking = false;
    });
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const links = new Map(
    qsa('a[href^="#"]', nav).map((a) => [a.getAttribute("href").slice(1), a]),
  );
  const sections = ["home", ...links.keys()]
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  if (!("IntersectionObserver" in window)) return;
  const spy = new IntersectionObserver(
    (entries) => {
      entries
        .filter((e) => e.isIntersecting)
        .forEach((e) => {
          links.forEach((a, id) =>
            id === e.target.id
              ? a.setAttribute("aria-current", "true")
              : a.removeAttribute("aria-current"),
          );
        });
    },
    { rootMargin: "-40% 0px -55% 0px" },
  );
  sections.forEach((s) => spy.observe(s));
}
