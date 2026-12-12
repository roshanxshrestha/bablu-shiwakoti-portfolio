/** @file Contact form: inline validation and JSON submission to Formspree. */
import { CONFIG } from "../config.js";
import { qs, qsa } from "../utils/dom.js";
import { logger } from "../utils/logger.js";

const REQUIRED = {
  name: "Please enter your name.",
  email: "Please enter a valid email address.",
  message: "Please write a message.",
};

export function initContactForm() {
  const form = qs(".form");
  if (!form) return;
  const status = qs(".form__status", form);
  const button = qs('[type="submit"]', form);
  const label = button.textContent;
  form.noValidate = true;

  const setStatus = (kind, message) => {
    status.className = `form__status${kind ? ` is-${kind}` : ""}`;
    status.textContent = message;
  };
  const setError = (input, message) => {
    let note = qs(`#error-${input.name}`, form);
    if (message && !note) {
      note = Object.assign(document.createElement("span"), {
        id: `error-${input.name}`,
        className: "field-error",
      });
      input.after(note);
    }
    if (note) note.textContent = message;
    input.toggleAttribute("aria-invalid", Boolean(message));
    if (message) input.setAttribute("aria-describedby", note.id);
    else input.removeAttribute("aria-describedby");
  };
  const validate = () => {
    const invalid = Object.entries(REQUIRED).filter(([name, message]) => {
      const input = form.elements[name];
      const bad = !input.value.trim() || !input.checkValidity();
      setError(input, bad ? message : "");
      return bad;
    });
    return invalid.length ? form.elements[invalid[0][0]] : null;
  };
  qsa("input, textarea", form).forEach((el) =>
    el.addEventListener("input", () => {
      if (el.name in REQUIRED && el.hasAttribute("aria-invalid"))
        setError(el, "");
    }),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const firstInvalid = validate();
    if (firstInvalid) {
      setStatus("error", "Please fix the highlighted fields.");
      firstInvalid.focus();
      return;
    }
    if (CONFIG.FORMSPREE_ENDPOINT.includes("YOUR_FORM_ID")) {
      logger.error("FORMSPREE_ENDPOINT is not configured in config.js");
      setStatus(
        "error",
        "The contact form is not available yet. Please use WhatsApp or email.",
      );
      return;
    }
    button.disabled = true;
    button.textContent = "Sending...";
    form.setAttribute("aria-busy", "true");
    setStatus("loading", "Sending your message...");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(CONFIG.FORMSPREE_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          body.errors?.map((e) => e.message).join(", ") || `HTTP ${res.status}`,
        );
      }
      form.reset();
      setStatus(
        "success",
        "Thank you. Your message has been sent and we will reply soon.",
      );
    } catch (err) {
      logger.error("Contact form failed:", err.message);
      setStatus(
        "error",
        "Your message could not be sent. Please try again or contact us on WhatsApp.",
      );
    } finally {
      clearTimeout(timer);
      button.disabled = false;
      button.textContent = label;
      form.removeAttribute("aria-busy");
    }
  });
}
