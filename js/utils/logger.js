/** @file Prefixed console logger. */
import { CONFIG } from "../config.js";

const PREFIX = "[BabluPortfolio]";

export const logger = Object.freeze({
  info: (...args) => {
    if (CONFIG.DEBUG) console.info(PREFIX, ...args);
  },
  warn: (...args) => console.warn(PREFIX, ...args),
  error: (...args) => console.error(PREFIX, ...args),
  /**
   * Runs `callback` inside a collapsed console group (debug mode only).
   * @param {string} label
   * @param {() => void} callback synchronous logging calls
   */
  group(label, callback) {
    if (!CONFIG.DEBUG) return;
    console.groupCollapsed(`${PREFIX} ${label}`);
    try {
      callback();
    } finally {
      console.groupEnd();
    }
  },
});
