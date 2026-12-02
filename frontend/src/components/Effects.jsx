import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Page-wide motion, kept small on purpose:
 *  - a short fade and rise for any `.reveal` element as it enters the viewport
 *  - scroll to top on page change
 */
export default function Effects() {
  const loc = useLocation();

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = "IntersectionObserver" in window
      ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.dataset.in = "1"; io.unobserve(e.target); } }), { threshold: 0.12 })
      : null;
    const seen = new WeakSet(); // per effect run, so React StrictMode's re-run re-observes
    const scan = () => document.querySelectorAll(".reveal:not([data-in])").forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (io && !reduce) io.observe(el); else el.dataset.in = "1";
    });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io?.disconnect(); mo.disconnect(); };
  }, []);

  // Scroll to top on page change; main re-animates because it is keyed by path.
  useEffect(() => { scrollTo({ top: 0 }); }, [loc.pathname]);

  return null;
}
