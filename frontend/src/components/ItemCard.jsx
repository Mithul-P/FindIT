import { Link } from "react-router-dom";
import { cap, fmtDate, pct, photoSrc } from "../lib/api";

export function TypeBadge({ type }) {
  return (
    <span className={`badge ${type === "lost" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
      {type.toUpperCase()}
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = { open: "bg-slate-100 text-slate-600", resolved: "bg-brand-100 text-brand-700", removed: "bg-slate-200 text-slate-500" };
  return <span className={`badge ${map[status] || ""}`}>{cap(status)}</span>;
}

export function ScoreBar({ score, small }) {
  const p = Math.round((score || 0) * 100);
  const colour = p >= 70 ? "bg-emerald-500" : p >= 45 ? "bg-amber-500" : "bg-slate-400";
  return (
    <div className={`flex items-center gap-2 ${small ? "text-xs" : "text-sm"}`}>
      <div className={`flex-1 bg-slate-200 rounded-full overflow-hidden ${small ? "h-1.5" : "h-2"}`}>
        <div className={`${colour} h-full rounded-full`} style={{ width: `${p}%` }} />
      </div>
      <span className="font-semibold tabular-nums w-10 text-right">{p}%</span>
    </div>
  );
}

export function Photo({ item, className = "" }) {
  const url = item.photos?.[0]?.url;
  return url ? (
    <img src={photoSrc(url)} alt={item.title} className={`object-cover ${className}`} loading="lazy" />
  ) : (
    <div className={`grid place-items-center bg-slate-100 text-slate-400 ${className}`}>
      <svg className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.6-4.6a2 2 0 012.8 0L16 16m-2-2l1.6-1.6a2 2 0 012.8 0L20 14M14 8h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    </div>
  );
}

export default function ItemCard({ item, showMatch = true }) {
  return (
    <Link to={`/items/${item.id}`} className="card overflow-hidden hover:shadow-md transition group flex flex-col">
      <div className="relative">
        <Photo item={item} className="w-full h-44 group-hover:scale-[1.02] transition" />
        <div className="absolute top-2 left-2 flex gap-1">
          <TypeBadge type={item.type} />
          {item.status !== "open" && <StatusBadge status={item.status} />}
        </div>
      </div>
      <div className="p-3 flex-1 flex flex-col gap-1">
        <div className="font-semibold leading-tight line-clamp-1">{item.title}</div>
        <div className="text-xs text-slate-500">
          {cap(item.category)} · {fmtDate(item.event_date)}
        </div>
        <div className="text-xs text-slate-500 line-clamp-1">📍 {item.campus_location || item.location_text || "Location not given"}</div>
        {showMatch && item.match_count > 0 && (
          <div className="mt-auto pt-2 text-xs text-brand-700 font-medium">
            {item.match_count} possible match{item.match_count > 1 ? "es" : ""} · best {pct(item.best_match_score)}
          </div>
        )}
      </div>
    </Link>
  );
}
