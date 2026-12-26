import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useInbox } from "../lib/inbox";
import { useTitle } from "../lib/ui";
import { lineOf, pct } from "../lib/format";
import { CategoryBar, FindBar } from "../components/Search";
import { Bars, Duo, Problem, Row, Thumb } from "../components/Items";

const browse = (filters) => `/browse?${new URLSearchParams(Object.entries(filters).filter(([, v]) => v))}`;

// The example pair on the signed-out page, with the scores the matcher gives these two photos.
const EXAMPLE = {
  score: 0.97, checks: [0.95, 1, null, 0.97, 1],
};

export default function Home() {
  useTitle("");
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [filters, setFilters] = useState({ q: "", place: "", days: "" });
  const [lost, setLost] = useState(null);
  const [found, setFound] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    setErr("");
    api.items({ type: "found", page_size: 12 }).then((r) => setFound(r.items)).catch((e) => setErr(e.message));
    api.items({ type: "lost", page_size: 12 }).then((r) => setLost(r.items)).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);

  const rows = (between) => (err ? <Problem text={err} onRetry={load} /> : (
    <>
      <Row title="Just found" items={found} empty="Nothing found yet. Be the first to post something you picked up." />
      {between}
      <Row title="Still missing" items={lost} empty="Nobody is missing anything right now." />
    </>
  ));

  if (loading) return null;
  return (
    <>
      {!user && <div className="hello"><h1 tabIndex={-1}>Lost it on campus? Someone may have found it</h1></div>}
      <FindBar value={filters} onChange={setFilters} onSubmit={() => nav(browse({ ...filters, q: filters.q.trim() }))} />
      <CategoryBar value="" onPick={(category) => nav(browse({ category }))} />
      <div className="page">
        {user ? <><Jobs />{rows(<Invite />)}<YourPosts /></> : rows(<How />)}
      </div>
    </>
  );
}

/** What needs an answer from you, before anything else. */
function Jobs() {
  const { jobs, loading, error, refresh } = useInbox();
  if (error) return <section><Problem text={error} onRetry={refresh} /></section>;
  if (loading) return <section aria-busy="true"><h1 tabIndex={-1}>Checking your matches</h1><p className="calm">This takes a moment.</p></section>;
  if (!jobs.length) return <section><h1 tabIndex={-1}>You’re up to date</h1><p className="calm">New matches, messages and claims show up here first.</p></section>;
  return (
    <section>
      <h1 tabIndex={-1}>{jobs.length} {jobs.length === 1 ? "thing needs" : "things need"} you</h1>
      <div className={`jobs n${Math.min(jobs.length, 3)}`}>
        {jobs.map((t) => (
          <Link className="job" key={t.id} to={`/matches/${t.id}`}>
            <Duo lost={t.match.lost_item} found={t.match.found_item} score={t.match.score} />
            <h3>{t.need.title}</h3><p>{t.need.text}</p><span className="btn small">{t.need.action}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Invite() {
  return (
    <section className="call">
      <div>
        <h2>Lost something, or picked something up?</h2>
        <p>A photo and a place are enough. FindIt compares it with every open post.</p>
        <div className="row"><Link className="btn" to="/post?type=lost">I lost something</Link><Link className="btn ghost" to="/post?type=found">I found something</Link></div>
      </div>
      <img src="/photos/red-backpack-found.webp" alt="" loading="lazy" />
    </section>
  );
}

function How() {
  return (
    <section className="how">
      <span className="duo">
        <img src="/photos/grey-cat-lost.webp" alt="" loading="lazy" /><img src="/photos/grey-cat-found.webp" alt="" loading="lazy" />
        <b>{pct(EXAMPLE.score)}%</b>
      </span>
      <div>
        <h2>One photo finds the other</h2>
        <p>FindIt compares your post with every open one. How it looks counts for 60%. Colour, brand, date and place share the rest.</p>
        <Bars values={EXAMPLE.checks} />
        <Link className="btn" to="/register">Post what you lost</Link>
      </div>
    </section>
  );
}

function YourPosts() {
  const { threads } = useInbox();
  const [items, setItems] = useState(null);
  useEffect(() => { api.myItems().then(setItems).catch(() => setItems([])); }, []);
  if (!items?.length) return null;
  const note = (item) => {
    if (item.status === "resolved") return ["Returned"];
    const t = threads.filter((x) => x.mine.id === item.id && x.strong).sort((a, b) => b.match.score - a.match.score)[0];
    return t ? [`${pct(t.match.score)}% match`, `/matches/${t.id}`] : ["Still looking"];
  };
  return (
    <section>
      <div className="head"><h2>Your posts</h2><Link className="link" to="/my">See all</Link></div>
      <ul className="rows">
        {items.slice(0, 6).map((i) => {
          const [text, to] = note(i);
          return <li key={i.id}><Link to={to || `/items/${i.id}`}><Thumb item={i} /><span><b>{i.title}</b><small>{lineOf(i)}</small><em className={to ? "has" : ""}>{text}</em></span></Link></li>;
        })}
      </ul>
    </section>
  );
}
