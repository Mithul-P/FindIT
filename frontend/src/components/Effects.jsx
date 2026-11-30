import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Page-wide interactive effects, no extra libraries:
 *  - scroll progress bar + "scrolled" header shadow
 *  - fade-up reveal for any `.reveal` element as it enters the viewport
 *  - mouse parallax inside `.hero` (sets --mx / --my)
 *  - 3D tilt on item cards
 */
export default function Effects() {
  const loc = useLocation();

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      document.documentElement.style.setProperty("--progress", max > 0 ? String(scrollY / max) : "0");
      document.querySelector(".site-header")?.classList.toggle("scrolled", scrollY > 8);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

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

    const onMove = (e) => {
      const hero = e.target.closest?.(".hero");
      if (hero && !reduce) {
        const r = hero.getBoundingClientRect();
        hero.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        hero.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      }
      const card = e.target.closest?.(".item-card");
      if (card && !reduce && matchMedia("(hover: hover)").matches) {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(800px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg) translateY(-4px)`;
      }
    };
    const onOut = (e) => {
      const card = e.target.closest?.(".item-card");
      if (card && !card.contains(e.relatedTarget)) card.style.transform = "";
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseout", onOut);
    return () => { io?.disconnect(); mo.disconnect(); document.removeEventListener("mousemove", onMove); document.removeEventListener("mouseout", onOut); };
  }, []);

  // Scroll to top on page change; main re-animates because it is keyed by path.
  useEffect(() => { scrollTo({ top: 0 }); }, [loc.pathname]);

  return <div className="scroll-progress" aria-hidden="true" />;
}
