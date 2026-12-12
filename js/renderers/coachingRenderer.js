/** @file Coaching program cards. */
import { qs, escapeHTML, buildWhatsAppUrl } from "../utils/dom.js";

const detail = (term, value) =>
  value ? `<dt>${term}</dt><dd>${escapeHTML(value)}</dd>` : "";

function card(row, number) {
  const url = buildWhatsAppUrl(
    number,
    row.whatsapp_text ||
      `Namaste, I would like to ask about ${row.program_name}.`,
  );
  const schedule = [row.schedule_days, row.schedule_time]
    .filter(Boolean)
    .join(", ");
  const highlights = String(row.highlights ?? "")
    .split(/[|;\n]+/)
    .map((h) => h.trim())
    .filter(Boolean);
  const link = url
    ? `<a class="btn" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" aria-label="Ask on WhatsApp about ${escapeHTML(row.program_name)}">Ask on WhatsApp</a>`
    : '<a class="btn" href="#contact">Send an inquiry</a>';
  return `<article class="program">
    <div>${row.level ? `<p class="badge">${escapeHTML(row.level)}</p>` : ""}<h3>${escapeHTML(row.program_name)}</h3></div>
    <dl>${detail("Age group", row.age_group)}${detail("Schedule", schedule)}${detail("Fee", row.price)}</dl>
    <ul>${highlights.map((h) => `<li>${escapeHTML(h)}</li>`).join("")}</ul>
    ${link}
  </article>`;
}

/**
 * @param {Array<Record<string,string>>} [rows]
 * @param {string} [whatsappNumber]
 */
export function renderCoaching(rows = [], whatsappNumber = "") {
  const list = qs('[data-list="programs"]');
  if (!list) return;
  const items = rows.filter((r) => r.program_name);
  list.innerHTML = items.length
    ? items.map((r) => card(r, whatsappNumber)).join("")
    : '<p class="empty">The class schedule is not available right now. <a href="#contact">Ask the dojang directly.</a></p>';
}
