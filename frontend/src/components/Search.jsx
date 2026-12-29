import { useEffect, useRef } from "react";
import { LayoutGrid, Search } from "lucide-react";
import { CATEGORIES, PLACES } from "../lib/catalog";

const WHEN = [["", "Any time"], ["2", "Last 2 days"], ["7", "Last week"], ["30", "Last month"]];

/** What, Where and When. `value` is { q, place, days }; `onChange` runs on every edit, `onSubmit` on Search. */
export function FindBar({ value, onChange, onSubmit }) {
  const bar = useRef();
  useEffect(() => {
    const root = document.documentElement;
    const io = new IntersectionObserver(([e]) => root.classList.toggle("shrunk", !e.isIntersecting), { rootMargin: "-80px 0px 0px" });
    io.observe(bar.current);
    return () => { io.disconnect(); root.classList.remove("shrunk"); };
  }, []);
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const places = value.place && !PLACES.includes(value.place) ? [value.place, ...PLACES] : PLACES;
  return (
    <form className="find" role="search" ref={bar} onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <label><b>What</b>
        <input id="find-q" type="search" autoComplete="off" placeholder="ID card, calculator, keys" maxLength={120} value={value.q} onChange={set("q")} />
      </label>
      <label><b>Where</b>
        <select value={value.place} onChange={set("place")}>
          <option value="">Anywhere on campus</option>
          {places.map((p) => <option key={p}>{p}</option>)}
        </select>
      </label>
      <label><b>When</b>
        <select value={value.days} onChange={set("days")}>
          {WHEN.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <button aria-label="Search"><Search className="i" /><span>Search</span></button>
    </form>
  );
}

export function CategoryBar({ value, onPick }) {
  const bar = useRef();
  useEffect(() => { // bring the chosen one into view on narrow screens, without moving the page
    const on = bar.current.querySelector("[aria-pressed=true]");
    if (on) bar.current.scrollTo({ left: on.offsetLeft - (bar.current.clientWidth - on.clientWidth) / 2 });
  }, []);
  return (
    <div className="cats" role="group" aria-label="Category" ref={bar}>
      {[["", ["All", LayoutGrid]], ...Object.entries(CATEGORIES)].map(([k, [label, Icon]]) => (
        <button key={k} aria-pressed={value === k} onClick={() => onPick(k)}><Icon className="i" />{label}</button>
      ))}
    </div>
  );
}
