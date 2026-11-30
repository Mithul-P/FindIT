import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

const link = ({ isActive }) => `nav-link ${isActive ? "active" : ""}`;

export default function Navbar() {
  const loc = useLocation();
  const type = loc.pathname === "/browse" ? new URLSearchParams(loc.search).get("type") : null;
  const typeLink = (t) => () => `nav-link ${type === t ? "active" : ""}`;
  const { user, logout, unread } = useAuth();
  const nav = useNavigate();
  return (
    <header className="site-header">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-2">
        <Link to="/" className="flex items-center gap-2 mr-4">
          <span className="logo-mark">F</span>
          <span className="font-display font-extrabold text-lg tracking-tight">FindIt</span>
        </Link>
        <nav className="hidden md:flex items-center gap-1">
          <NavLink to="/browse?type=lost" className={typeLink("lost")}>Lost</NavLink>
          <NavLink to="/browse?type=found" className={typeLink("found")}>Found</NavLink>
          {user && <NavLink to="/my" className={link}>My posts</NavLink>}
          {user && <NavLink to="/matches" className={link}>Matches</NavLink>}
          {user?.is_admin && <NavLink to="/admin" className={link}>Admin</NavLink>}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <Link to="/post" className="btn-primary">+ Post item</Link>
              <Link to="/notifications" className="relative p-2 rounded-lg hover:bg-slate-100" title="Notifications">
                <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-lost text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] grid place-items-center px-1">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
                <span className="text-sm text-slate-600">{user.name}</span>
                <button
                  className="text-sm text-slate-500 hover:text-slate-800"
                  onClick={() => {
                    logout();
                    nav("/");
                  }}
                >
                  Logout
                </button>
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">Login</Link>
              <Link to="/register" className="btn-primary">Sign up</Link>
            </>
          )}
        </div>
      </div>
      <nav className="md:hidden flex items-center gap-1 px-4 pb-2 overflow-x-auto">
        <NavLink to="/browse?type=lost" className={typeLink("lost")}>Lost</NavLink>
        <NavLink to="/browse?type=found" className={typeLink("found")}>Found</NavLink>
        {user && <NavLink to="/my" className={link}>My posts</NavLink>}
        {user && <NavLink to="/matches" className={link}>Matches</NavLink>}
        {user?.is_admin && <NavLink to="/admin" className={link}>Admin</NavLink>}
        {user && (
          <button
            className="sm:hidden ml-auto px-3 py-2 text-sm text-slate-500 hover:text-slate-800 shrink-0"
            onClick={() => {
              logout();
              nav("/");
            }}
          >
            Logout
          </button>
        )}
      </nav>
    </header>
  );
}
