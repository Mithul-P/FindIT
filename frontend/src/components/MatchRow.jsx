import { Link } from "react-router-dom";
import { Photo, TypeBadge, ScoreBar } from "./ItemCard";
import { cap, fmtDate } from "../lib/api";

/**
 * One row in a "possible matches" list. `match.other_item` is the item on the
 * other side of the pair (the backend fills it relative to the item you asked for).
 */
export default function MatchRow({ match, showLink = true }) {
  const other = match.other_item || match.found_item;
  const b = match.breakdown || {};
  const d = b.details || {};
  const s = b.semantic || {};
  // A detail only one post filled in has no score, so it gets no chip.
  const chip = (label, v) => v != null && (
    <span className={`badge ${v >= 0.75 ? "bg-emerald-100 text-emerald-700" : v >= 0.4 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
      {label} {Math.round(v * 100)}%
    </span>
  );
  return (
    <div className="card p-3 flex gap-3">
      <Link to={`/items/${other.id}`} className="shrink-0">
        <Photo item={other} className="w-24 h-24 rounded-lg" />
      </Link>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <TypeBadge type={other.type} />
          <Link to={`/items/${other.id}`} className="font-semibold hover:underline truncate">{other.title}</Link>
          {match.claim_status && <span className="badge bg-brand-100 text-brand-700">claim {match.claim_status}</span>}
        </div>
        <div className="text-xs text-slate-500 mt-0.5">
          {cap(other.category)} · {fmtDate(other.event_date)} · {other.campus_location || other.location_text || "—"}
        </div>
        <div className="mt-2"><ScoreBar score={match.score} /></div>
        <div className="mt-2 flex flex-wrap gap-1">
          {chip(s.mode === "image-image" ? "Visual" : s.mode === "image-text" ? "Photo↔text" : "Text", match.semantic_score)}
          {chip("Colour", d.colour)}
          {chip("Brand", d.brand)}
          {chip("Date", d.date)}
          {chip("Location", d.location)}
        </div>
        {showLink && (
          <div className="mt-2">
            <Link to={`/matches/${match.id}`} className="text-sm text-brand-600 font-medium hover:underline">
              Open thread to message or claim
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
