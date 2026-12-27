/** How long a tapped link may take before we assume the connection is not really working. */
export const STUCK_AFTER_MS = 4500;
const CHECK_MS = 200;

/**
 * Watches one tapped link and calls `onStuck` if the address never changed. It has to notice the
 * change when it happens: someone who opened a page and went straight back is on the old address
 * again when the time is up, and must not be sent to the page they just left.
 * Returns a function that stops watching.
 */
export function watchTap(href: () => string, onStuck: () => void): () => void {
  const from = href();
  let waited = 0;
  const timer = setInterval(() => {
    waited += CHECK_MS;
    if (href() !== from) clearInterval(timer);
    else if (waited >= STUCK_AFTER_MS) {
      clearInterval(timer);
      onStuck();
    }
  }, CHECK_MS);
  return () => clearInterval(timer);
}
