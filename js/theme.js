/** @file Light/dark theme toggle with a circular reveal that grows from (and shrinks back into) the hero's black belt. */
import { qs, qsa } from "./utils/dom.js";

const KEY = "theme";
const root = document.documentElement;
const BROWSER_COLOR = { light: "#FFFFFF", dark: "#0D0F12" };
// Light -> dark is a slow, wide wave; dark -> light keeps its quicker pull-back.
const REVEAL = {
  dark: { duration: 1000, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  light: { duration: 550, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
};
const reduceMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const currentTheme = () =>
  root.getAttribute("data-theme") === "dark" ? "dark" : "light";
let running = 0; // view transitions in flight, so is-theme-transitioning is removed only after the last one

function setTheme(theme) {
  root.setAttribute("data-theme", theme);
  qs('meta[name="theme-color"]')?.setAttribute("content", BROWSER_COLOR[theme]);
}

/**
 * Center of the hero's 5th Dan belt, or null when it is off screen or hidden.
 * The belt is the ::after bar of ".hero .eyebrow": a block at the bottom-left of that element,
 * so its box is measured from the element's rect plus the pseudo-element's computed size.
 */
function beltCenter() {
  const eyebrow = qs(".hero .eyebrow");
  if (!eyebrow) return null;
  const rect = eyebrow.getBoundingClientRect();
  const belt = getComputedStyle(eyebrow, "::after");
  const width = parseFloat(belt.width);
  const height = parseFloat(belt.height);
  if (!rect.width || !(width > 0) || !(height > 0)) return null;
  const top = rect.bottom - height;
  const visible = rect.bottom > 0 && top < window.innerHeight;
  return visible ? { x: rect.left + width / 2, y: top + height / 2 } : null;
}

/**
 * Wires every theme button: the icon button in the desktop nav bar (.theme-toggle) and the labelled
 * row in the mobile drawer (.mobile-theme-toggle). The inline script in <head> has already applied a
 * saved theme before first paint.
 */
export function initTheme() {
  const buttons = qsa(".theme-toggle, .mobile-theme-toggle");
  if (!buttons.length) return;

  /** Keeps both buttons in step: pressed state, accessible name, and the drawer label. */
  const sync = () => {
    const dark = currentTheme() === "dark";
    buttons.forEach((button) => {
      button.setAttribute("aria-pressed", String(dark));
      if (button.classList.contains("mobile-theme-toggle")) {
        // The visible text is this button's accessible name.
        qs(".mobile-theme-toggle__label", button).textContent = dark
          ? "Light Mode"
          : "Dark Mode";
      } else {
        button.setAttribute(
          "aria-label",
          dark ? "Switch to light theme" : "Switch to dark theme",
        );
      }
    });
  };

  /** Fallback without view transitions: apply at once, with a short color fade unless motion is reduced. */
  const applyDirectly = (theme) => {
    if (!reduceMotion()) {
      root.classList.add("theme-switching");
      setTimeout(() => root.classList.remove("theme-switching"), 350);
    }
    setTheme(theme);
    sync();
  };

  /** Circular wipe from the origin: dark grows out of it, light pulls the dark layer back into it. */
  async function applyWithReveal(theme, { x, y }) {
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const circle = (radius) => `circle(${radius}px at ${x}px ${y}px)`;
    const toDark = theme === "dark";
    const { duration, easing } = REVEAL[theme];
    running += 1;
    root.classList.add("is-theme-transitioning"); // switches off ordinary color transitions until the wave has fully finished
    const transition = document.startViewTransition(() => {
      setTheme(theme);
      sync();
    });
    try {
      await transition.ready;
      root.animate(
        {
          clipPath: toDark
            ? [circle(0), circle(endRadius)]
            : [circle(endRadius), circle(0)],
        },
        {
          duration,
          easing,
          fill: "forwards",
          pseudoElement: toDark
            ? "::view-transition-new(root)"
            : "::view-transition-old(root)",
        },
      );
      await transition.finished; // resolves only after the full wave, so the class below stays for all 1000ms
    } catch {
      /* the transition was skipped or interrupted; the theme itself is already applied */
    } finally {
      running -= 1;
      if (!running) root.classList.remove("is-theme-transitioning");
    }
  }

  // Buttons are not anchors, so the in-page link handler ignores them; the drawer stays open
  // so the visitor sees the change.
  buttons.forEach((button) =>
    button.addEventListener("click", (event) => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      const box = event.currentTarget.getBoundingClientRect();
      const origin = beltCenter() ?? {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
      };
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* storage blocked (private mode): the choice simply isn't remembered */
      }
      if (typeof document.startViewTransition === "function" && !reduceMotion())
        applyWithReveal(next, origin);
      else applyDirectly(next);
    }),
  );
  // Another tab changed the theme.
  addEventListener("storage", (e) => {
    if (e.key === KEY && (e.newValue === "dark" || e.newValue === "light"))
      applyDirectly(e.newValue);
  });

  setTheme(currentTheme());
  sync();
}
