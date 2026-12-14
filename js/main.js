/** @file Bootstrap: fetch sheets, render, then reveal. */
import { logger } from "./utils/logger.js";
import { fetchAllSheetData } from "./services/sheetsService.js";
import {
  renderProfile,
  renderAffiliations,
  whatsappNumber,
} from "./renderers/profileRenderer.js";
import { renderCredentials } from "./renderers/credentialsRenderer.js";
import { renderCoaching } from "./renderers/coachingRenderer.js";
import { renderMedia } from "./renderers/mediaRenderer.js";
import { hidePageLoader } from "./components/loader.js";
import { initScrollAnimations } from "./components/animations.js";
import {
  initNavigation,
  scrollToInitialHash,
} from "./components/navigation.js";
import { initTheme } from "./theme.js";
import { initLightbox } from "./components/lightbox.js";
import { initContactForm } from "./components/contactForm.js";

/** Runs one step; a failure is logged and never stops the others. */
function safe(name, step) {
  try {
    return step();
  } catch (err) {
    logger.error(`${name} failed:`, err);
    return undefined;
  }
}

async function bootstrap() {
  const start = performance.now();
  logger.info("Starting up");
  try {
    safe("theme", initTheme);
    safe("navigation", initNavigation);
    const lightbox = safe("lightbox", initLightbox);
    safe("contact form", initContactForm);

    const data = await fetchAllSheetData();
    const whatsapp = whatsappNumber(data.profile);
    safe("profile", () => renderProfile(data.profile, data.stats));
    safe("affiliations", () => renderAffiliations(data.affiliations));
    safe("credentials", () => renderCredentials(data.credentials));
    safe("coaching", () => renderCoaching(data.coaching, whatsapp));
    safe("media", () =>
      renderMedia(data.media, (item) => lightbox?.openLightbox(item)),
    );
    if (data.errors.length) logger.warn("Some sheets failed:", data.errors);
  } catch (err) {
    logger.error("Startup failed:", err);
  } finally {
    // Reveal only after rendering, so nothing can stay hidden.
    safe("animations", initScrollAnimations);
    hidePageLoader();
    safe("initial hash", scrollToInitialHash);
    logger.info(`Ready in ${(performance.now() - start).toFixed(0)} ms`);
  }
}

bootstrap();
