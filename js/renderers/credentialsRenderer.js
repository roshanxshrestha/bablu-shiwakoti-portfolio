/** @file Credential cards, plus the filter and "Show More" behaviour shared with the media grid. */
import { qs, qsa, escapeHTML } from "../utils/dom.js";

const ACCENTS = {
  gold: "gold",
  red: "red",
  crimson: "red",
  blue: "blue",
  charcoal: "charcoal",
  black: "charcoal",
};
const DESKTOP = "(min-width: 48rem)";
const controllers = new Map(); // per list: removes listeners from a previous render

/**
 * Connects a pill group to the items in a list, with optional progressive disclosure.
 * Safe to call again after re-rendering.
 * @param {string} name matches data-filter-group and data-list
 * @param {{pageSize?: {desktop: number, mobile: number}, anchor?: string, search?: {input: HTMLInputElement}}} [options]
 *   pageSize is both the initial count and the "+N" step; anchor is a selector scrolled
 *   into view after "Show Less" when it has left the screen; search is an input whose words must
 *   all appear in a card's data-search text. While it has text every match is shown and Show More is hidden.
 */
export function wireFilters(name, { pageSize, anchor, search } = {}) {
  const group = qs(`[data-filter-group="${name}"]`);
  const list = qs(`[data-list="${name}"]`);
  if (!group || !list) return;
  controllers.get(name)?.();

  const parent = list.parentElement;
  const ensure = (cls, html, after) => {
    let el = qs(`:scope > .${cls}`, parent);
    if (!el) {
      after.insertAdjacentHTML("afterend", html);
      el = after.nextElementSibling;
    }
    return el;
  };
  const empty = ensure(
    "empty",
    '<p class="empty" role="status" hidden></p>',
    list,
  );
  const more = ensure(
    "list-more",
    '<div class="list-more" hidden><p class="list-more__count" aria-live="polite"></p>' +
      '<button type="button" class="btn list-more__btn"></button></div>',
    empty,
  );
  const count = qs(".list-more__count", more);
  const button = qs(".list-more__btn", more);

  const mq = matchMedia(DESKTOP);
  const size = () =>
    pageSize ? (mq.matches ? pageSize.desktop : pageSize.mobile) : Infinity;
  const cards = () => qsa("[data-category]", list);
  const input = search?.input ?? null;
  const readTerms = () =>
    String(input?.value ?? "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  let terms = readTerms();
  let filter = qs('[aria-pressed="true"]', group)?.dataset.filter ?? "all";
  let visible = size();
  let total = 0;

  const clearSearch = Object.assign(document.createElement("button"), {
    type: "button",
    className: "empty__clear",
    textContent: "Clear search",
  });
  clearSearch.onclick = () => {
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  };

  function render(animateAll) {
    const before = new Set(animateAll ? [] : cards().filter((c) => !c.hidden));
    const matching = cards().filter(
      (c) =>
        (filter === "all" || c.dataset.category === filter) &&
        terms.every((term) => (c.dataset.search ?? "").includes(term)),
    );
    const searching = terms.length > 0;
    const show = new Set(searching ? matching : matching.slice(0, visible)); // searching bypasses the page limit
    total = matching.length;
    cards().forEach((c) => {
      c.hidden = !show.has(c);
      c.classList.remove("is-entering");
      if (show.has(c) && !before.has(c)) {
        void c.offsetWidth; // restart the fade for newly shown cards
        c.classList.add("is-entering");
      }
    });
    qsa("[data-filter]", group).forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter)),
    );
    if (total) empty.textContent = "";
    else if (searching)
      empty.replaceChildren(
        `No matching records found for "${input.value.trim()}". `,
        clearSearch,
      );
    else empty.textContent = "Nothing listed in this category yet.";
    empty.hidden = total > 0;

    const step = size();
    more.hidden = searching || total <= step;
    if (more.hidden) return;
    const expanded = show.size >= total;
    count.textContent = `Showing ${show.size} of ${total}`;
    button.textContent = expanded
      ? "Show Less"
      : `Show More (+${Math.min(step, total - show.size)})`;
    button.setAttribute("aria-expanded", String(expanded));
  }

  group.onclick = (event) => {
    const pill = event.target.closest("[data-filter]");
    if (!pill) return;
    const before = pill.getBoundingClientRect().top;
    filter = pill.dataset.filter;
    visible = size(); // a new filter starts from the initial count
    render(true);
    // Keep the pressed pill where it was if the list height changed.
    window.scrollBy({
      top: pill.getBoundingClientRect().top - before,
      behavior: "instant",
    });
  };

  button.onclick = () => {
    if (visible >= total) {
      visible = size();
      render(false);
      const target = (anchor && qs(anchor)) || group;
      const headerHeight = qs(".site-header")?.offsetHeight ?? 0;
      if (target.getBoundingClientRect().top < headerHeight) {
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({
          behavior: reduce ? "auto" : "smooth",
          block: "start",
        });
      }
    } else {
      visible += size();
      render(false);
    }
  };

  if (input) {
    input.oninput = () => {
      terms = readTerms();
      visible = size(); // clearing the search returns to the first page
      render(false);
    };
  }

  // Crossing the breakpoint switches between desktop and mobile page sizes.
  const onChange = () => {
    visible = size();
    render(true);
  };
  mq.addEventListener("change", onChange);
  controllers.set(name, () => mq.removeEventListener("change", onChange));
  render(true);
}

/** @param {Array<Record<string,string>>} [rows] */
export function renderCredentials(rows = []) {
  const list = qs('[data-list="credentials"]');
  if (!list) return;
  const items = rows.filter((r) => r.title);
  // With no sheet data, the static credentials in index.html remain.
  if (items.length) {
    list.innerHTML = items
      .map((r) => {
        const category = String(r.category ?? "")
          .trim()
          .toLowerCase();
        const accent =
          ACCENTS[String(r.badge_color ?? "").toLowerCase()] ?? "charcoal";
        const meta = [r.organization, r.year]
          .filter(Boolean)
          .map(escapeHTML)
          .join(", ");
        return `<li data-category="${escapeHTML(category)}">
        <span class="badge accent-${accent}">${escapeHTML(r.category || "Credential")}</span>
        <h4>${escapeHTML(r.title)}</h4>
        ${meta ? `<p class="meta">${meta}</p>` : ""}
        ${r.description ? `<p>${escapeHTML(r.description)}</p>` : ""}
      </li>`;
      })
      .join("");
  }
  wireFilters("credentials", {
    pageSize: { desktop: 8, mobile: 4 },
    anchor: ".subhead",
  });
}
