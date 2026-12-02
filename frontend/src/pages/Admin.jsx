import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, cap, fmtDate, fmtDateTime, pct } from "../lib/api";
import { StatusBadge, TypeBadge } from "../components/ItemCard";

const TABS = ["Overview", "Items", "Matches", "Claims", "Users"];

export default function Admin() {
  const [tab, setTab] = useState("Overview");
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [matches, setMatches] = useState([]);
  const [claims, setClaims] = useState([]);
  const [users, setUsers] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = () => {
    api.adminStats().then(setStats);
    api.adminItems().then(setItems);
    api.adminMatches().then(setMatches);
    api.adminClaims().then(setClaims);
    api.adminUsers().then(setUsers);
  };
  useEffect(load, []);

  const rematch = async () => {
    setBusy(true);
    try {
      const r = await api.adminRematch();
      alert(`Re-scored all open items: ${r.matches} matches.`);
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-semibold">Admin dashboard</h1>
        <button className="btn-ghost" onClick={rematch} disabled={busy}>{busy ? "Re-matching…" : "⟳ Re-run matching for all"}</button>
      </div>
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 w-fit">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === t ? "bg-white shadow" : "text-slate-600"}`}>{t}</button>
        ))}
      </div>

      {tab === "Overview" && stats && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ["Users", stats.users], ["Open lost", stats.items_lost_open], ["Open found", stats.items_found_open],
            ["Resolved", stats.items_resolved], ["Matches", stats.matches], ["Pending claims", stats.claims_pending],
            ["Embedder", stats.embedder.toUpperCase()], ["Device", stats.device.toUpperCase()],
          ].map(([k, v]) => (
            <div key={k} className="card p-4"><div className="text-xs text-slate-500">{k}</div><div className="text-2xl font-semibold tabular-nums">{v}</div></div>
          ))}
        </div>
      )}

      {tab === "Items" && (
        <Table head={["ID", "Type", "Title", "Category", "Owner", "Date", "Status", ""]}>
          {items.map((i) => (
            <tr key={i.id}>
              <td>{i.id}</td><td><TypeBadge type={i.type} /></td>
              <td><Link className="text-brand-600 hover:underline" to={`/items/${i.id}`}>{i.title}</Link></td>
              <td>{cap(i.category)}</td><td>{i.owner.name}</td><td>{fmtDate(i.event_date)}</td><td><StatusBadge status={i.status} /></td>
              <td className="whitespace-nowrap">
                {i.status === "open" && <button className="text-xs text-brand-600 mr-2" onClick={async () => { await api.adminResolve(i.id); load(); }}>resolve</button>}
                {i.status !== "removed" && <button className="text-xs text-red-600" onClick={async () => { if (confirm("Remove this post?")) { await api.adminRemove(i.id); load(); } }}>remove</button>}
              </td>
            </tr>
          ))}
        </Table>
      )}

      {tab === "Matches" && (
        <Table head={["ID", "Lost item", "Found item", "Score", "Semantic", "Details", "Claim", ""]}>
          {matches.map((m) => (
            <tr key={m.id}>
              <td>{m.id}</td>
              <td><Link className="text-brand-600 hover:underline" to={`/items/${m.lost_item.id}`}>{m.lost_item.title}</Link></td>
              <td><Link className="text-brand-600 hover:underline" to={`/items/${m.found_item.id}`}>{m.found_item.title}</Link></td>
              <td className="font-semibold">{pct(m.score)}</td><td>{pct(m.semantic_score)}</td><td>{pct(m.details_score)}</td>
              <td>{m.claim_status || "—"}</td>
              <td><Link className="text-xs text-brand-600" to={`/matches/${m.id}`}>open</Link></td>
            </tr>
          ))}
        </Table>
      )}

      {tab === "Claims" && (
        <Table head={["ID", "Match", "Claimant", "Verification", "Serial", "Status", "Created"]}>
          {claims.map((c) => (
            <tr key={c.id}>
              <td>{c.id}</td><td><Link className="text-brand-600" to={`/matches/${c.match_id}`}>#{c.match_id}</Link></td>
              <td>{c.claimant.name}</td><td className="max-w-xs truncate">{c.verification_text}</td>
              <td>{c.serial_matches === null ? "—" : c.serial_matches ? "Matches" : "No match"}</td><td>{c.status}</td><td>{fmtDateTime(c.created_at)}</td>
            </tr>
          ))}
        </Table>
      )}

      {tab === "Users" && (
        <Table head={["ID", "Name", "Email", "Phone", "Admin", "Joined"]}>
          {users.map((u) => (
            <tr key={u.id}><td>{u.id}</td><td>{u.name}</td><td>{u.email}</td><td>{u.phone || "—"}</td><td>{u.is_admin ? "yes" : ""}</td><td>{fmtDate(u.created_at)}</td></tr>
          ))}
        </Table>
      )}
    </div>
  );
}

function Table({ head, children }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm admin-table">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
