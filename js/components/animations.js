/** @file Scroll-reveal. Call only after the page content has been rendered. */
import { qsa } from "../utils/dom.js";

/** Staggers elements that become visible in the same frame (80 ms apart, max 400 ms). */
export function initScrollAnimations() {
  const items = qsa("[data-reveal]");
  const showAll = () => items.forEach((el) => el.classList.add("is-visible"));

  if (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !("IntersectionObserver" in window)
  ) {
    showAll();
    return;
  }
  document.documentElement.classList.add("reveal-ready");

  const observer = new IntersectionObserver(
    (entries) => {
      entries
        .filter((e) => e.isIntersecting)
        .forEach((entry, i) => {
          const el = entry.target;
          if (!el.style.getPropertyValue("--delay"))
            el.style.setProperty("--delay", `${Math.min(i, 5) * 80}ms`);
          el.classList.add("is-visible");
          observer.unobserve(el);
        });
    },
    { threshold: 0.1, rootMargin: "0px 0px -8% 0px" },
  );

  items.forEach((el) => observer.observe(el));
}
