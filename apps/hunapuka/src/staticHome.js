/**
 * True when the page opened with the prerendered home page on screen
 * (build/index.html, written by scripts/prerender-pages.js, and shown by the
 * script in public/index.html only to signed-out visitors on hunapuka.com).
 * Read once, before React replaces it. While sign-in state loads, App then keeps
 * showing the home page instead of flashing a spinner.
 */
export const STATIC_HOME_SHOWN = typeof document !== 'undefined' &&
  !!document.querySelector('.hp-static') &&
  !document.documentElement.classList.contains('hp-no-static');
