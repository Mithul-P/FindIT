import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="max-w-6xl mx-auto px-4 py-12 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link to="/" className="flex items-center gap-2">
            <span className="logo-mark">F</span>
            <span className="font-display font-semibold text-lg">FindIt</span>
          </Link>
          <p className="mt-3 text-sm text-slate-500 max-w-xs">
            The campus lost and found that matches photos for you, so things get back to their owners faster.
          </p>
        </div>
        <FooterCol title="Browse" links={[["Lost items", "/browse?type=lost"], ["Found items", "/browse?type=found"], ["Everything", "/browse"]]} />
        <FooterCol title="Post" links={[["Report a lost item", "/post?type=lost"], ["Report a found item", "/post?type=found"], ["My posts", "/my"]]} />
        <FooterCol title="Account" links={[["Matches", "/matches"], ["Notifications", "/notifications"], ["Log in", "/login"]]} />
      </div>
      <div className="border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-5 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} FindIt · Lost &amp; Found with image matching</span>
          <span>Be kind. Return what you find.</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }) {
  return (
    <div>
      <div className="footer-head">{title}</div>
      <ul className="mt-3 space-y-2">
        {links.map(([label, to]) => (
          <li key={to}><Link to={to} className="text-sm text-slate-500 hover:text-slate-900 transition-colors duration-150">{label}</Link></li>
        ))}
      </ul>
    </div>
  );
}
