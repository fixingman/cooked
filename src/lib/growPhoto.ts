// One copy of the tapped photo travels to the top of the recipe page and reshapes on the way.
// A single picture, so two differently cropped copies never dissolve into each other.

const MOVE_MS = 380;
const REVEAL_MS = 200;
/** Longest we wait for the recipe page to appear before giving up on the effect. */
const WAIT_MS = 1500;
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

export interface GrowPhoto {
  /** Where the photo is on screen now. */
  rect: { left: number; top: number; width: number; height: number };
  /** An already loaded copy of the photo. */
  src: string;
  /** CSS border-radius of the photo where it is now. */
  radius: string;
  navigate: () => void;
}

let cancelCurrent: (() => void) | null = null;

export function growPhoto({ rect, src, radius, navigate }: GrowPhoto) {
  cancelCurrent?.();
  if (!navigator.onLine || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    navigate();
    return;
  }

  const clone = document.createElement("img");
  clone.src = src;
  clone.alt = "";
  clone.setAttribute("aria-hidden", "true");
  clone.dataset.growingPhoto = "true";
  Object.assign(clone.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    maxWidth: "none",
    objectFit: "cover",
    borderRadius: radius,
    zIndex: "20", // under the page's controls and the nav
    pointerEvents: "none",
  });

  let hero: HTMLElement | null = null;
  const rest: HTMLElement[] = [];
  let observer: MutationObserver | null = null;
  let timeout = 0;
  let done = false;

  const finish = () => {
    if (done) return;
    done = true;
    cancelCurrent = null;
    observer?.disconnect();
    window.clearTimeout(timeout);
    for (const type of ["popstate", "touchstart", "wheel", "keydown", "resize"]) window.removeEventListener(type, finish);
    if (hero) hero.style.opacity = "";
    rest.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    clone.remove();
  };

  const move = (found: HTMLElement) => {
    hero = found;
    observer?.disconnect();
    window.clearTimeout(timeout);
    // Hidden until the photo arrives, or it would show behind the travelling one.
    hero.style.opacity = "0";
    hero.style.backgroundImage = `url("${src}")`; // shown until the large copy loads
    hero.dataset.placeholder = "true";
    for (let el = hero.parentElement?.nextElementSibling; el; el = el.nextElementSibling) rest.push(el as HTMLElement);
    rest.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOVE_MS, easing: "ease-in", fill: "backwards" }));

    const to = hero.getBoundingClientRect();
    const arrive = clone.animate(
      [
        { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, borderRadius: radius },
        // The new page opens at the top, whatever the scroll position is at this instant.
        { left: `${to.left}px`, top: `${to.top + window.scrollY}px`, width: `${to.width}px`, height: `${to.height}px`, borderRadius: "0px" },
      ],
      { duration: MOVE_MS, easing: EASE, fill: "forwards" }
    );
    arrive.onfinish = () => {
      if (done) return;
      // The same photo is now underneath; fading the copy brings in the shading and title.
      found.style.opacity = "";
      clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: REVEAL_MS, fill: "forwards" }).onfinish = finish;
    };
  };

  cancelCurrent = finish;
  const start = () => {
    if (done) return;
    document.body.appendChild(clone);
    // A MutationObserver runs before the new page is painted.
    observer = new MutationObserver(() => {
      const found = document.querySelector<HTMLElement>("[data-hero-photo]");
      if (found) move(found);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    timeout = window.setTimeout(finish, WAIT_MS);
    for (const type of ["popstate", "touchstart", "wheel", "keydown", "resize"]) window.addEventListener(type, finish, { passive: true });
    navigate();
  };
  // Decoded first, so the copy never appears blank over the original.
  clone.decode().then(start, () => {
    finish();
    navigate();
  });
}
