import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { Camera, ChevronLeft, ChevronRight } from "lucide-react";
import { photoSrc } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cap, dayAgo, pct, placeOf } from "../lib/format";
import { still } from "../lib/ui";

export const tagOf = (item) => (item.status === "resolved" ? "Returned" : cap(item.type));

export function Photo({ item, alt = "", lazy = true }) {
  const url = item.photos?.[0]?.url;
  return url ? <img src={photoSrc(url)} alt={alt} loading={lazy ? "lazy" : undefined} /> : <Camera className="i" aria-hidden="true" />;
}

export const Thumb = ({ item }) => <span className="thumb"><Photo item={item} /></span>;

/** The lost photo and the found photo meeting, with their score in the middle. */
export function Duo({ lost, found, score }) {
  return (
    <span className="duo">
      <Photo item={lost} /><Photo item={found} />
      {score != null && <b>{pct(score)}%</b>}
    </span>
  );
}

const CHECKS = ["Look", "Colour", "Brand", "Date", "Place"];
/** The five checks behind a score, each 0 to 1. null means one post left it blank, so it wasn't counted. */
export function Bars({ values }) {
  return (
    <ul className="bars">
      {CHECKS.map((name, i) => (
        <li key={name}>{name}
          {values[i] == null ? <small>Left blank, skipped</small> : <><span><i style={{ width: `${pct(values[i])}%` }} /></span><em>{pct(values[i])}%</em></>}
        </li>
      ))}
    </ul>
  );
}
export const checksOf = (match) => {
  const d = match.breakdown?.details || {};
  return [match.semantic_score, d.colour, d.brand, d.date, d.location];
};

export function Tile({ item }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const pic = useRef();
  const to = `/items/${item.id}`;
  const best = (!user || user.id === item.owner.id) && item.status === "open" && item.best_match_score >= 0.6;

  // The photo you open grows into the item page.
  const open = (e) => {
    const img = pic.current.querySelector("img");
    if (!img || !document.startViewTransition || still() || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const big = document.querySelector(".item-pic img");
    if (big) big.style.viewTransitionName = "none";
    img.style.viewTransitionName = "photo";
    document.startViewTransition(() => {
      flushSync(() => nav(to, { state: { item } }));
      img.style.viewTransitionName = "";
    });
  };

  return (
    <Link className="tile" to={to} state={{ item }} onClick={open} data-id={item.id}>
      <span className="ph" ref={pic}><Photo item={item} /><em>{best ? `${pct(item.best_match_score)}% match` : tagOf(item)}</em></span>
      <b>{item.title}</b>
      <small>{cap(item.type)} {dayAgo(item.event_date)}</small>
      <small>{placeOf(item) || "Unknown place"}</small>
    </Link>
  );
}

export const TilesLoading = ({ n = 6 }) => Array.from({ length: n }, (_, i) => (
  <div className="tile waiting" key={i} aria-hidden="true"><span className="ph" /><b /><small /></div>
));

/** A titled row of tiles you scroll sideways. `items` is null while loading. */
export function Row({ title, items, empty }) {
  const box = useRef();
  const [edge, setEdge] = useState([true, true]);
  useEffect(() => {
    const s = box.current;
    if (!s) return;
    const look = () => setEdge([s.scrollLeft < 4, s.scrollLeft + s.clientWidth > s.scrollWidth - 4]);
    const ro = new ResizeObserver(look);
    ro.observe(s);
    s.addEventListener("scroll", look, { passive: true });
    look();
    return () => { ro.disconnect(); s.removeEventListener("scroll", look); };
  }, [items]);
  const move = (dir) => box.current.scrollBy({ left: dir * box.current.clientWidth * 0.8, behavior: still() ? "auto" : "smooth" });
  if (items && !items.length && !empty) return null;
  return (
    <section>
      <div className="head">
        <h2>{title}</h2>
        {items?.length !== 0 && !(edge[0] && edge[1]) && (
          <div className="arrows">
            <button className="icon" onClick={() => move(-1)} disabled={edge[0]} aria-label="Scroll back"><ChevronLeft className="i" /></button>
            <button className="icon" onClick={() => move(1)} disabled={edge[1]} aria-label="Scroll on"><ChevronRight className="i" /></button>
          </div>
        )}
      </div>
      {items && !items.length ? <p className="calm">{empty}</p> : (
        <div className="scroller" ref={box}>{items ? items.map((i) => <Tile key={i.id} item={i} />) : <TilesLoading />}</div>
      )}
    </section>
  );
}

export function Problem({ text, onRetry }) {
  return (
    <div className="problem" role="alert">
      <p>{text}</p>
      {onRetry && <button className="btn small ghost" onClick={onRetry}>Try again</button>}
    </div>
  );
}
