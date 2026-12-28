import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, cap, fmtDate, fmtDateTime, photoSrc } from "../lib/api";
import { useAuth } from "../lib/auth";
import { StatusBadge, TypeBadge } from "../components/ItemCard";
import MatchRow from "../components/MatchRow";
import LocationMap from "../components/LocationMap";
import { Search } from "lucide-react";

export default function ItemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [item, setItem] = useState(null);
  const [matches, setMatches] = useState([]);
  const [big, setBig] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = () => {
    api.item(id).then(setItem).catch((e) => setErr(e.message));
    api.itemMatches(id).then(setMatches).catch(() => setMatches([]));
  };
  useEffect(load, [id]); // eslint-disable-line

  if (err) return <div className="card p-8 text-center text-red-600">{err}</div>;
  if (!item) return <p className="text-slate-500">Loading…</p>;

  const mine = user && (user.id === item.owner.id || user.is_admin);

  const rerun = async () => {
    setBusy(true);
    try {
      setMatches(await api.runMatches(id));
      setItem(await api.item(id));
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };
  const resolve = async () => {
    if (!confirm("Mark this post as resolved?")) return;
    setItem(await api.resolveItem(id));
  };
  const remove = async () => {
    if (!confirm("Delete this post?")) return;
    await api.deleteItem(id);
    nav("/my");
  };

  return (
    <div className="grid lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3 space-y-4">
        <div className="card overflow-hidden">
          {item.photos.length ? (
            <>
              <img src={photoSrc(item.photos[big]?.url)} alt={item.title} className="w-full max-h-[420px] object-contain bg-slate-900" />
              {item.photos.length > 1 && (
                <div className="flex gap-2 p-2 bg-slate-100">
                  {item.photos.map((p, i) => (
                    <button key={p.id} onClick={() => setBig(i)} className={`w-16 h-16 rounded-lg overflow-hidden border-2 ${i === big ? "border-brand-500" : "border-transparent"}`}>
                      <img src={photoSrc(p.url)} className="w-full h-full object-cover" alt="" />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="h-56 grid place-items-center text-slate-400 bg-slate-100">No photo — matching uses the description</div>
          )}
        </div>

        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <TypeBadge type={item.type} />
            <StatusBadge status={item.status} />
            <span className="text-xs text-slate-500">Posted {fmtDateTime(item.created_at)} by {item.owner.name}</span>
          </div>
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          {item.description && <p className="text-slate-700 whitespace-pre-line">{item.description}</p>}
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm pt-2">
            <Row k="Kind of item" v={cap(item.category)} />
            <Row k={item.type === "lost" ? "Date lost" : "Date found"} v={fmtDate(item.event_date)} />
            <Row k="Colour" v={item.colour} />
            <Row k="Brand / model" v={item.brand} />
            <Row k="Marks" v={item.marks} />
            <Row k="Serial / ID" v={item.has_serial ? "On file (private, used for claim verification)" : null} />
            <Row k="Place" v={item.campus_location} />
            <Row k="Location detail" v={item.location_text} />
          </dl>
          {item.lat != null && <LocationMap pos={[item.lat, item.lng]} height={220} className="mt-2" />}
          {mine && item.status === "open" && (
            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <Link to={`/items/${item.id}/edit`} className="btn-ghost">Edit</Link>
              <button className="btn-ghost" onClick={resolve}>Mark resolved</button>
              <button className="btn-ghost text-red-600" onClick={remove}>Delete</button>
            </div>
          )}
        </div>
      </div>

      <aside className="lg:col-span-2 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Possible matches</h2>
          {user && (
            <button className="btn-primary text-sm" onClick={rerun} disabled={busy || item.status !== "open"}>
              {busy ? "Matching…" : <><Search className="icon" /> Find matches</>}
            </button>
          )}
        </div>
        {!user && <p className="text-sm text-slate-500"><Link className="text-brand-600 underline" to="/login">Log in</Link> to run matching and contact posters.</p>}
        {matches.length === 0 ? (
          <div className="card p-6 text-sm text-slate-500 text-center">
            No matches yet. {item.type === "lost" ? "When someone posts a similar found item you'll be notified." : "When someone reports it lost you'll be notified."}
          </div>
        ) : (
          matches.map((m) => <MatchRow key={m.id} match={m} showLink={!!user && (user.id === item.owner.id || user.id === m.other_item?.owner?.id || user.is_admin)} />)
        )}
        <p className="text-xs text-slate-400">
          Scores combine how alike the photos and text are with the colour, brand, date and place both posts share.
        </p>
      </aside>
    </div>
  );
}

function Row({ k, v }) {
  if (!v) return null;
  return (
    <div className="flex gap-2">
      <dt className="text-slate-500 w-32 shrink-0">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}
