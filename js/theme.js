/** @file Light/dark theme toggle. Light is the default; the choice is remembered in localStorage. */
import { qs, qsa } from "./utils/dom.js";

const KEY = "theme";
const root = document.documentElement;
const BROWSER_COLOR = { light: "#FFFFFF", dark: "#0D0F12" };
const reduceMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const currentTheme = () =>
  root.getAttribute("data-theme") === "dark" ? "dark" : "light";

function setTheme(theme) {
  root.setAttribute("data-theme", theme);
  qs('meta[name="theme-color"]')?.setAttribute("content", BROWSER_COLOR[theme]);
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
  const change = (theme) => {
    if (!reduceMotion()) {
      // a short-lived class that fades colors on every element
      root.classList.add("theme-switching");
      setTimeout(() => root.classList.remove("theme-switching"), 350);
    }
    setTheme(theme);
    sync();
  };

  // Buttons are not anchors, so the in-page link handler ignores them; the drawer stays open
  // so the visitor sees the change.
  buttons.forEach((button) =>
    button.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      change(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* storage blocked (private mode): the choice simply isn't remembered */
      }
    }),
  );
  // Another tab changed the theme.
  addEventListener("storage", (e) => {
    if (e.key === KEY && (e.newValue === "dark" || e.newValue === "light"))
      change(e.newValue);
  });

  setTheme(currentTheme());
  sync();
}
