import { DEBOUNCE_MS, PRODUCT_PATH_REGEX } from "../shared/constants";

type Callback = () => void;

/**
 * Watches for Epic's SPA navigation (URL changes without full reload)
 * and DOM mutations that signal a product page has loaded or changed.
 * Calls the provided callback (debounced) whenever a relevant change occurs.
 */
export function observePage(onPageChange: Callback): () => void {
  let lastUrl = window.location.href;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  function schedule(): void {
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(onPageChange, DEBOUNCE_MS);
  }

  // Intercept history API pushState / replaceState
  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);

  history.pushState = function (...args) {
    origPush(...args);
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      schedule();
    }
  };

  history.replaceState = function (...args) {
    origReplace(...args);
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      schedule();
    }
  };

  window.addEventListener("popstate", () => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      schedule();
    }
  });

  // MutationObserver as a safety net for heavy DOM rewrites
  const observer = new MutationObserver(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      schedule();
    }
    // Also re-run if URL is a product page and DOM changed significantly
    if (PRODUCT_PATH_REGEX.test(window.location.pathname)) {
      schedule();
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  // Teardown function
  return () => {
    observer.disconnect();
    history.pushState = origPush;
    history.replaceState = origReplace;
    if (debounceTimer !== null) clearTimeout(debounceTimer);
  };
}

export function isProductPage(): boolean {
  return PRODUCT_PATH_REGEX.test(window.location.pathname);
}
