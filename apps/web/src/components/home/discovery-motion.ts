/** Small optional motion controller. All processing engines remain independent and lazy. */
export function startDiscoveryMotion(root: HTMLElement) {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const preferences = () => {
    root.dataset.reduced = String(media.matches);
    root.dataset.hidden = String(document.hidden);
  };
  preferences();
  const counter = root.querySelector("[data-tool-counter]");
  let seen = false, observer: IntersectionObserver | undefined;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        (entry.target as HTMLElement).dataset.visible = String(entry.isIntersecting);
        if (entry.target === counter && entry.isIntersecting && !seen) {
          seen = true;
          if (!media.matches) (entry.target as HTMLElement).dataset.seen = "true";
        }
      }
    }, { threshold: 0.1 });
    root.querySelectorAll("[data-motion-item], [data-tool-counter]").forEach(el => observer!.observe(el));
  } else root.dataset.reduced = "true";
  media.addEventListener("change", preferences);
  document.addEventListener("visibilitychange", preferences);
  return () => { observer?.disconnect(); media.removeEventListener("change", preferences); document.removeEventListener("visibilitychange", preferences); };
}
