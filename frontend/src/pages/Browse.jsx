import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { still, useTitle } from "../lib/ui";
import { CategoryBar, FindBar } from "../components/Search";
import { Problem, Tile, TilesLoading } from "../components/Items";

const PER_PAGE = 24;
const KEYS = ["type", "category", "status", "q", "place", "days", "page"];

export default function Browse() {
  useTitle("Browse");
  const [params, setParams] = useSearchParams();
  const at = Object.fromEntries(KEYS.map((k) => [k, params.get(k) || ""]));
  const [bar, setBar] = useState({ q: at.q, place: at.place, days: at.days });
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const typing = useRef();
  const query = params.toString();

  const load = useCallback(() => {
    let live = true;
    setErr("");
    const ask = { page_size: PER_PAGE, page: 1, status: "open" };
    KEYS.forEach((k) => { if (at[k]) ask[k] = at[k]; });
    api.items(ask).then((r) => live && setData(r), (e) => live && setErr(e.message));
    return () => { live = false; };
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);
  // Back, forward and links change the address: keep the bar in step with it.
  useEffect(() => setBar((b) => (b.q.trim() === at.q && b.place === at.place && b.days === at.days ? b : { q: at.q, place: at.place, days: at.days })), [query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(typing.current), []);

  const set = (patch, replace = false) => {
    clearTimeout(typing.current);
    const next = { ...at, q: bar.q.trim(), page: "", ...patch }; // bar.q: text typed but not searched yet
    setParams(Object.entries(next).filter(([, v]) => v), { replace });
  };
  const edit = (next) => {
    setBar(next);
    const go = () => set({ ...next, q: next.q.trim() }, true);
    clearTimeout(typing.current);
    if (next.q !== bar.q) typing.current = setTimeout(go, 250); else go();
  };
  const turn = (page) => { set({ page: String(page) }); scrollTo({ top: 0, behavior: "instant" }); };

  const tiles = useRef();
  useGlide(tiles, data);
  const n = data?.total, page = data?.page || 1, pages = data ? Math.max(1, Math.ceil(n / data.page_size)) : 1;
  const kind = at.status === "resolved" ? "returned" : at.status === "all" ? "" : "open";
  return (
    <>
      <div className="search">
        <FindBar value={bar} onChange={edit} onSubmit={() => { set({ ...bar, q: bar.q.trim() }, true); document.activeElement.blur(); }} />
        <CategoryBar key={at.category} value={at.category} onPick={(category) => set({ category })} />
      </div>
      <div className="page">
        <div className="head">
          <h1 tabIndex={-1} role="status">
            {!data ? "Looking" : n ? `${n} ${kind} ${n === 1 ? "post" : "posts"}${at.place ? ` at ${at.place}` : " on campus"}` : "Nothing matches that yet"}
          </h1>
          <div className="narrow">
            <label className="pick"><span className="sr">Status</span>
              <select value={at.status} onChange={(e) => set({ status: e.target.value })}>
                <option value="">Still open</option><option value="resolved">Returned</option><option value="all">Open and returned</option>
              </select>
            </label>
            <div className="seg" role="group" aria-label="Type">
              {[["", "All"], ["lost", "Lost"], ["found", "Found"]].map(([v, l]) => <button key={v} aria-pressed={at.type === v} onClick={() => set({ type: v })}>{l}</button>)}
            </div>
          </div>
        </div>
        {err && <Problem text={err} onRetry={load} />}
        {n === 0 && !err && <p className="calm"><Link to="/post">Post it</Link> and we’ll alert you when something turns up.</p>}
        <div className="tiles" ref={tiles}>{data ? data.items.map((i) => <Tile key={i.id} item={i} />) : !err && <TilesLoading n={12} />}</div>
        {pages > 1 && (
          <div className="pager">
            <button className="btn small ghost" disabled={page <= 1} onClick={() => turn(page - 1)}>Newer</button>
            <span>Page {page} of {pages}</span>
            <button className="btn small ghost" disabled={page >= pages} onClick={() => turn(page + 1)}>Older</button>
          </div>
        )}
      </div>
    </>
  );
}

/** Tiles slide to their new places when the filters change, and new ones fade in. */
function useGlide(box, data) {
  const was = useRef(null);
  useLayoutEffect(() => {
    if (!data) return;
    const now = new Map([...box.current.children].map((el) => [el.dataset.id, el]));
    const places = new Map();
    now.forEach((el, id) => places.set(id, { x: el.offsetLeft, y: el.offsetTop }));
    if (was.current && !still()) {
      const how = { duration: 300, easing: "cubic-bezier(.22,1,.36,1)" };
      now.forEach((el, id) => {
        const a = was.current.get(id), b = places.get(id);
        if (!a) el.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], how);
        else if (a.x !== b.x || a.y !== b.y) el.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, { transform: "none" }], how);
      });
    }
    was.current = places;
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
}
