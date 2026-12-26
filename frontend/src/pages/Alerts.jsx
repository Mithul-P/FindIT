import { Link } from "react-router-dom";
import { Bell, CircleCheck, Hand, MessagesSquare, Search } from "lucide-react";
import { useInbox } from "../lib/inbox";
import { useTitle } from "../lib/ui";
import { timeAgo } from "../lib/format";
import { Problem, Thumb } from "../components/Items";

const ICONS = { match: Search, message: MessagesSquare, claim: Hand, claim_decision: CircleCheck };

export default function Alerts() {
  useTitle("Alerts");
  const { alerts, unread, threads, loading, error, refresh, read, readAll } = useInbox();
  return (
    <div className="page slim">
      <div className="head"><h1 tabIndex={-1}>Alerts</h1>{unread > 0 && <button className="link" onClick={() => readAll().catch(refresh)}>Mark all read</button>}</div>
      {error && <Problem text={error} onRetry={refresh} />}
      {!loading && !error && !alerts.length && <p className="calm">Nothing yet. Matches, messages and claims will show up here.</p>}
      <ul className="rows alerts">
        {alerts.map((a) => {
          const Icon = ICONS[a.kind] || Bell, about = threads.find((t) => `/matches/${t.id}` === a.link);
          return (
            <li key={a.id}>
              <Link to={a.link || "/notifications"} className={a.read ? "" : "unread"} onClick={() => !a.read && read([a.id])}>
                {about ? <Thumb item={about.theirs} /> : <span className="thumb"><Icon className="i" /></span>}
                <span><b>{a.title}</b><small>{a.body}</small></span>
                <time dateTime={a.created_at}>{timeAgo(a.created_at)}</time>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
