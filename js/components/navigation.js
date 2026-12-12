/** @file Header behaviour: mobile drawer, scroll state and active-section highlight. */
import { qs, qsa } from "../utils/dom.js";

export function initNavigation() {
  const header = qs(".site-header");
  const toggle = qs(".nav-toggle");
  const nav = qs("#site-nav");
  if (!header || !toggle || !nav) return;
  const desktop = matchMedia("(min-width: 50rem)");

  const setOpen = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
    document.documentElement.style.overflow = open ? "hidden" : "";
  };
  const isOpen = () => nav.classList.contains("is-open");

  toggle.addEventListener("click", () => setOpen(!isOpen()));
  nav.addEventListener("click", (e) => {
    if (e.target.closest("a")) setOpen(false);
  });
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
