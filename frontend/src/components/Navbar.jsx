import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, House, LayoutList, LogOut, MessagesSquare, Plus, Search, ShieldCheck, SunMoon } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useInbox } from "../lib/inbox";
import { initials } from "../lib/format";
import { toggleTheme } from "../lib/theme";

export function Logo() {
  return (
    <Link className="logo" to="/" aria-label="FindIt home">
      <svg viewBox="0 0 34 30" aria-hidden="true">
        <rect x="1.5" y="1.5" width="19" height="19" rx="6.5" fill="none" stroke="currentColor" strokeWidth="3" />
        <rect x="12" y="9" width="21" height="21" rx="7.5" fill="currentColor" />
      </svg>
      FindIt
    </Link>
  );
}

const Count = ({ n }) => (n > 0 ? <em>{n > 99 ? "99+" : n}</em> : null);

export default function Navbar() {
  const { user } = useAuth();
  const { jobs, unread } = useInbox();
  const nav = useNavigate();
  const loc = useLocation();

  // The small search pill stands in for the big bar once that has scrolled away.
  const backToSearch = () => {
    if (loc.pathname !== "/" && loc.pathname !== "/browse") return nav("/browse");
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    document.getElementById("find-q")?.focus({ preventScroll: true });
  };

  return (
    <header className="nav">
      <Logo />
      {user && (
        <nav aria-label="Main">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/browse">Browse</NavLink>
          <NavLink to="/matches">Matches<Count n={jobs.length} /></NavLink>
        </nav>
      )}
      <button className="mini" onClick={backToSearch} tabIndex={-1} aria-hidden="true">
        <b>Search campus</b><span>Anywhere</span><span>Any time</span><i><Search className="i" /></i>
      </button>
      <div className="nav-end">
        {user ? (
          <>
            <Link className="quiet post" to="/post">Post an item</Link>
            <NavLink className="icon bell" to="/notifications" aria-label={`Alerts, ${unread} unread`}><Bell className="i" /><Count n={unread} /></NavLink>
            <Account key={loc.pathname} />
          </>
        ) : (
          <>
            <button className="icon" onClick={toggleTheme} aria-label="Switch between light and dark"><SunMoon className="i" /></button>
            <Link className="quiet" to="/login">Log in</Link>
            <Link className="btn small" to="/register">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}

function Account() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const box = useRef(), button = useRef();
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { setOpen(false); button.current.focus(); } };
    document.addEventListener("click", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="me" ref={box}>
      <button ref={button} className="avatar" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Your account">{initials(user.name)}</button>
      {open && (
        <div className="menu">
          <p><b>{user.name}</b><br />{user.email}</p>
          <Link to="/my"><LayoutList className="i" />Your posts</Link>
          {user.is_admin && <Link to="/admin"><ShieldCheck className="i" />Admin</Link>}
          <button onClick={toggleTheme}><SunMoon className="i" />Light or dark</button>
          <button onClick={() => { nav("/"); logout(); }}><LogOut className="i" />Log out</button>
        </div>
      )}
    </div>
  );
}

/** Bottom bar on phones. */
export function Tabs() {
  const { user } = useAuth();
  const { jobs, unread } = useInbox();
  if (!user) return null;
  const tab = (to, Icon, label, n) => (
    <NavLink to={to} end={to === "/"}><span><Icon className="i" /><Count n={n} /></span>{label}</NavLink>
  );
  return (
    <nav className="tabs" aria-label="Main">
      {tab("/", House, "Home")}
      {tab("/browse", Search, "Browse")}
      {tab("/post", Plus, "Post")}
      {tab("/matches", MessagesSquare, "Matches", jobs.length)}
      {tab("/notifications", Bell, "Alerts", unread)}
    </nav>
  );
}
