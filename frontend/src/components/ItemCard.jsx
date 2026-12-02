import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { cap, fmtDate, pct, photoSrc } from "../lib/api";

export function TypeBadge({ type }) {
  return (
    <span className={`badge ${type === "lost" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
      {cap(type)}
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
      <span className="font-medium tabular-nums w-10 text-right">{p}%</span>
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
  const best = Math.round((item.best_match_score || 0) * 100);
  return (
    <Link to={`/items/${item.id}`} className="card item-card overflow-hidden group flex flex-col h-full">
      <div className="item-photo relative overflow-hidden">
        <Photo item={item} className="w-full h-48" />
        <div className="item-photo-shade" />
        <div className="absolute top-3 left-3 flex gap-1">
          <TypeBadge type={item.type} />
          {item.status !== "open" && <StatusBadge status={item.status} />}
        </div>
        {showMatch && item.match_count > 0 && (
          <div className="item-ring" title={`Best match ${best}%`}>
            <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
              <circle cx="18" cy="18" r="15" className="ring-track" />
              <circle cx="18" cy="18" r="15" className="ring-value" pathLength="100" strokeDasharray={`${best} 100`} />
            </svg>
            <span>{best}</span>
          </div>
        )}
        <div className="item-place"><MapPin className="w-3 h-3 shrink-0" />{item.campus_location || item.location_text || "Location not given"}</div>
      </div>
      <div className="p-4 flex-1 flex flex-col gap-1">
        <div className="item-title line-clamp-1">{item.title}</div>
        <div className="text-xs text-slate-500">
          {cap(item.category)} · {fmtDate(item.event_date)}
        </div>
        {showMatch && item.match_count > 0 ? (
          <div className="item-match mt-auto pt-3">
            <span className="item-match-dot" />
            {item.match_count} possible match{item.match_count > 1 ? "es" : ""} · best {pct(item.best_match_score)}
          </div>
        ) : (
          <div className="mt-auto pt-3 text-xs text-slate-400">No matches yet</div>
        )}
      </div>
    </Link>
  );
}
