import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, cap } from "../lib/api";
import ItemCard from "../components/ItemCard";

export default function Browse() {
  const [params, setParams] = useSearchParams();
  const type = params.get("type") || "";
  const category = params.get("category") || "";
  const status = params.get("status") || "open";
  const q = params.get("q") || "";
  const page = Number(params.get("page") || 1);

  const [cats, setCats] = useState([]);
  const [data, setData] = useState({ items: [], total: 0, page_size: 12 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(q);

  useEffect(() => {
    api.categories().then(setCats).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const p = { page, page_size: 12, status };
    if (type) p.type = type;
    if (category) p.category = category;
    if (q) p.q = q;
    api.items(p).then(setData).finally(() => setLoading(false));
  }, [type, category, status, q, page]);

  const set = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!("page" in patch)) next.delete("page");
    setParams(next);
  };
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div className="flex rounded-xl bg-slate-100 p-1">
          {[["", "All"], ["lost", "Lost"], ["found", "Found"]].map(([v, l]) => (
            <button key={v} onClick={() => set({ type: v })}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium ${type === v ? "bg-white shadow text-slate-900" : "text-slate-600"}`}>
              {l}
            </button>
          ))}
        </div>
        <select className="input w-44" value={category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">All categories</option>
          {cats.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
        </select>
        <select className="input w-36" value={status} onChange={(e) => set({ status: e.target.value })}>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
          <option value="all">All</option>
        </select>
        <form className="flex gap-2 flex-1 min-w-[220px]" onSubmit={(e) => { e.preventDefault(); set({ q: search }); }}>
          <input className="input flex-1" placeholder="Search title, brand, colour, place…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn-primary">Search</button>
        </form>
      </div>

      <p className="text-sm text-slate-500 mb-3">{data.total} item{data.total !== 1 && "s"}</p>
      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : data.items.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">No items match these filters.</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {data.items.map((i) => <ItemCard key={i.id} item={i} />)}
        </div>
      )}
      {pages > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          <button disabled={page <= 1} className="btn-ghost" onClick={() => set({ page: String(page - 1) })}>← Prev</button>
          <span className="px-3 py-2 text-sm text-slate-600">Page {page} / {pages}</span>
          <button disabled={page >= pages} className="btn-ghost" onClick={() => set({ page: String(page + 1) })}>Next →</button>
        </div>
      )}
    </div>
  );
}
