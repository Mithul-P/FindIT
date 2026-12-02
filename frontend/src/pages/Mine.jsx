import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import ItemCard from "../components/ItemCard";
import MatchRow from "../components/MatchRow";
import { useAuth } from "../lib/auth";
import { Bell, CircleCheck, Hand, MessageCircle, Plus, Search } from "lucide-react";

export function MyItems() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.myItems().then(setItems); }, []);
  if (!items) return <p className="text-slate-500">Loading…</p>;
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">My posts</h1>
        <Link to="/post" className="btn-primary"><Plus className="icon" /> Post item</Link>
      </div>
      {items.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">You haven't posted anything yet.</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>
      )}
    </div>
  );
}

export function MyMatches() {
  const [ms, setMs] = useState(null);
  useEffect(() => { api.myMatches().then(setMs); }, []);
  if (!ms) return <p className="text-slate-500">Loading…</p>;
  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-4">My matches</h1>
      {ms.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">No matches yet. Post an item and we'll compare it against everything.</div>
      ) : (
        <div className="space-y-3">{ms.map((m) => <MatchRow key={m.id} match={m} />)}</div>
      )}
    </div>
  );
}

export function Notifications() {
  const { refreshUnread } = useAuth();
  const [ns, setNs] = useState(null);
  const load = () => api.notifications().then(setNs);
  useEffect(() => { load(); }, []);
  const icon = { match: Search, message: MessageCircle, claim: Hand, claim_decision: CircleCheck };
  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <button className="btn-ghost text-sm" onClick={async () => { await api.markAllRead(); load(); refreshUnread(); }}>Mark all read</button>
      </div>
      {!ns ? <p className="text-slate-500">Loading…</p> : ns.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">Nothing yet.</div>
      ) : (
        <div className="space-y-2">
          {ns.map((n) => { const Icon = icon[n.kind] || Bell; return (
            <Link key={n.id} to={n.link || "#"} onClick={async () => { if (!n.read) { await api.markRead(n.id); refreshUnread(); } }}
              className={`card p-3 flex gap-3 hover:bg-slate-50 ${n.read ? "opacity-70" : "border-l-4 border-l-brand-500"}`}>
              <Icon className="w-[18px] h-[18px] mt-0.5 shrink-0 text-slate-500" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-medium">{n.title}</div>
                <div className="text-sm text-slate-600">{n.body}</div>
                <div className="text-xs text-slate-400 mt-0.5">{new Date(n.created_at).toLocaleString()}</div>
              </div>
            </Link>
          ); })}
        </div>
      )}
    </div>
  );
}
