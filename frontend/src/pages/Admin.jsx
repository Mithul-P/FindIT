import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useTitle, useUi } from "../lib/ui";
import { cap, dateTime, fullDate, pct } from "../lib/format";
import { Problem, tagOf } from "../components/Items";

const TABS = ["Overview", "Items", "Matches", "Claims", "Users"];
const LOAD = { Overview: api.adminStats, Items: api.adminItems, Matches: api.adminMatches, Claims: api.adminClaims, Users: api.adminUsers };

export default function Admin() {
  useTitle("Admin");
  const { toast, ask } = useUi();
  const [tab, setTab] = useState("Overview");
  const [data, setData] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setErr("");
    return LOAD[tab]().then((r) => setData((d) => ({ ...d, [tab]: r })), (e) => setErr(e.message));
  }, [tab]);
  useEffect(() => { load(); }, [load]);

  const act = async (work, done) => {
    setBusy(true);
    try { const r = await work(); toast(done(r)); await load(); } catch (e) { toast(e.message); } finally { setBusy(false); }
  };
  const remove = async (i) => {
    if (await ask({ title: "Remove this post?", text: `“${i.title}” by ${i.owner.name} disappears from the site.`, action: "Remove post" })) act(() => api.adminRemove(i.id), () => "Post removed");
  };
  const rows = data[tab];
  const item = (i) => <Link to={`/items/${i.id}`}>{i.title}</Link>;

  return (
    <div className="page">
      <div className="head wrap">
        <h1 tabIndex={-1}>Admin</h1>
        <button className="btn small ghost" disabled={busy} onClick={() => act(api.adminRematch, (r) => `Compared every open post again: ${r.matches} matches.`)}>{busy ? "Working" : "Re-run matching for all"}</button>
      </div>
      <div className="seg fit" role="group" aria-label="Section">{TABS.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>
      {err && <Problem text={err} onRetry={load} />}

      {tab === "Overview" && rows && (
        <dl className="stats">
          {[["People", rows.users], ["Open lost posts", rows.items_lost_open], ["Open found posts", rows.items_found_open], ["Returned", rows.items_resolved],
            ["Matches", rows.matches], ["Claims waiting", rows.claims_pending], ["Photo matcher", rows.embedder], ["Runs on", rows.device]]
            .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {tab === "Items" && rows && (
        <Table head={["Post", "Type", "Category", "Owner", "Date", "Status", "Actions"]} empty="No posts yet">
          {rows.map((i) => (
            <tr key={i.id}>
              <td>{i.status === "removed" ? i.title : item(i)}</td><td>{cap(i.type)}</td><td>{cap(i.category)}</td><td>{i.owner.name}</td><td>{fullDate(i.event_date)}</td>
              <td>{i.status === "removed" ? "Removed" : i.status === "open" ? "Open" : tagOf(i)}</td>
              <td className="tools">
                {i.status === "open" && <button className="link" disabled={busy} aria-label={`Mark ${i.title} as returned`} onClick={() => act(() => api.adminResolve(i.id), () => "Marked as returned")}>Returned</button>}
                {i.status !== "removed" && <button className="link danger" disabled={busy} aria-label={`Remove ${i.title}`} onClick={() => remove(i)}>Remove</button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {tab === "Matches" && rows && (
        <Table head={["Lost", "Found", "Score", "Look", "Details", "Claim", "Chat"]} empty="No matches yet">
          {rows.map((m) => (
            <tr key={m.id}>
              <td>{item(m.lost_item)}</td><td>{item(m.found_item)}</td><td><b>{pct(m.score)}%</b></td><td>{pct(m.semantic_score)}%</td><td>{pct(m.details_score)}%</td>
              <td>{cap(m.claim_status) || "None"}</td><td><Link to={`/matches/${m.id}`}>Open</Link></td>
            </tr>
          ))}
        </Table>
      )}
      {tab === "Claims" && rows && (
        <Table head={["Claimed by", "Proof", "Serial", "Status", "Sent", "Match"]} empty="No claims yet">
          {rows.map((c) => (
            <tr key={c.id}>
              <td>{c.claimant.name}</td><td className="long">{c.verification_text}</td><td>{c.serial_matches === null ? "Not given" : c.serial_matches ? "Matches" : "Doesn’t match"}</td>
              <td>{cap(c.status)}</td><td>{dateTime(c.created_at)}</td><td><Link to={`/matches/${c.match_id}`}>Open</Link></td>
            </tr>
          ))}
        </Table>
      )}
      {tab === "Users" && rows && (
        <Table head={["Name", "Email", "Phone", "Role", "Joined"]} empty="Nobody yet">
          {rows.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.phone || "Not given"}</td><td>{u.is_admin ? "Admin" : "Member"}</td><td>{fullDate(u.created_at)}</td></tr>)}
        </Table>
      )}
    </div>
  );
}

function Table({ head, empty, children }) {
  if (!children.length) return <p className="calm">{empty}.</p>;
  return (
    <div className="table" tabIndex={0} role="region" aria-label="Results">
      <table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
    </div>
  );
}
