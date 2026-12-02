import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, cap, photoSrc } from "../lib/api";
import ItemCard from "../components/ItemCard";
import { useAuth } from "../lib/auth";
import {
  ArrowRight, Backpack, BookOpen, Camera, Dumbbell, FileText, Gem, Glasses, GlassWater, IdCard, KeyRound,
  Laptop, MapPin, MessagesSquare, Package, PawPrint, Search, ScanSearch, Shirt, Smartphone, Umbrella, Wallet, Watch,
} from "lucide-react";

const CATEGORY_ICONS = {
  phone: Smartphone, electronics: Laptop, wallet: Wallet, keys: KeyRound, bag: Backpack, id: IdCard, documents: FileText,
  jewellery: Gem, jewelry: Gem, clothing: Shirt, books: BookOpen, bottle: GlassWater, sports: Dumbbell,
  accessories: Glasses, glasses: Glasses, umbrella: Umbrella, watch: Watch, pet: PawPrint, other: Package,
};

// Counts up from 0 to `value` once it scrolls into view.
function CountUp({ value }) {
  const [n, setN] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    if (value == null) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(value); return; }
    let raf;
    const start = () => {
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / 1100);
        setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) { start(); return () => cancelAnimationFrame(raf); }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { start(); io.disconnect(); } });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <span ref={ref} className="tabular-nums">{value == null ? "–" : n.toLocaleString()}</span>;
}

// One floating mini card in the hero illustration.
function FloatCard({ item, type, className }) {
  const url = item?.photos?.[0]?.url;
  return (
    <div className={`float-card ${className}`}>
      <div className="float-card-photo">
        {url ? <img src={photoSrc(url)} alt="" /> : type === "lost" ? <Search className="w-6 h-6" strokeWidth={1.5} /> : <Package className="w-6 h-6" strokeWidth={1.5} />}
      </div>
      <div className="min-w-0">
        <div className={`badge ${type === "lost" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{type === "lost" ? "Lost" : "Found"}</div>
        <div className="float-card-title">{item?.title || (type === "lost" ? "Black backpack" : "Backpack, Canteen")}</div>
        <div className="float-card-meta"><MapPin className="w-3 h-3 shrink-0" />{item?.campus_location || item?.location_text || "Campus"}</div>
      </div>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [lost, setLost] = useState([]);
  const [found, setFound] = useState([]);
  const [cats, setCats] = useState([]);
  const [stats, setStats] = useState({});
  const [health, setHealth] = useState(null);
  const [tab, setTab] = useState("lost");
  const [q, setQ] = useState("");

  useEffect(() => {
    api.items({ type: "lost", page_size: 4 }).then((r) => { setLost(r.items); setStats((s) => ({ ...s, lost: r.total })); }).catch(() => {});
    api.items({ type: "found", page_size: 4 }).then((r) => { setFound(r.items); setStats((s) => ({ ...s, found: r.total })); }).catch(() => {});
    api.items({ status: "resolved", page_size: 1 }).then((r) => setStats((s) => ({ ...s, resolved: r.total }))).catch(() => {});
    api.categories().then(setCats).catch(() => {});
    api.health().then(setHealth).catch(() => {});
  }, []);

  // Pair the best-matched lost item with a found one for the hero illustration.
  const heroLost = [...lost].sort((a, b) => (b.best_match_score || 0) - (a.best_match_score || 0))[0];
  const heroFound = found.find((f) => f.category === heroLost?.category) || found[0];
  const heroScore = Math.round((heroLost?.best_match_score || 0.92) * 100);
  const items = tab === "lost" ? lost : found;

  return (
    <div className="home space-y-20">
      {/* ---------- Hero ---------- */}
      <section className="hero">
        <div className="relative z-10 grid lg:grid-cols-[1.2fr_1fr] gap-12 items-center">
          <div className="reveal">
            <h1 className="hero-title">
              Lost it? <span className="hero-accent">Find it.</span>
              <br />Found it? Return it.
            </h1>
            <p className="hero-sub">
              Post a photo and a few details. FindIt compares every lost report with every found item by look, colour,
              brand, time and place, then connects the two of you in a private chat.
            </p>
            <form className="hero-search" onSubmit={(e) => { e.preventDefault(); nav(`/browse?q=${encodeURIComponent(q)}`); }}>
              <Search className="w-5 h-5 text-slate-400 shrink-0" strokeWidth={1.75} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items or places" aria-label="Search items" />
              <button className="btn-primary">Search</button>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to={user ? "/post?type=lost" : "/register"} className="hero-btn-lost">I lost something</Link>
              <Link to={user ? "/post?type=found" : "/register"} className="hero-btn-found">I found something</Link>
            </div>
            {health && (
              <p className="hero-meta">
                <span className="live-dot" /> Matching engine online · {health.embedder === "clip" ? "CLIP ViT-B/32" : "colour + keyword"}
              </p>
            )}
          </div>

          <div className="hero-visual reveal reveal-2" aria-hidden="true">
            <svg className="hero-link" viewBox="0 0 400 320" preserveAspectRatio="none">
              <path d="M90 95 C 220 60, 180 250, 310 225" />
            </svg>
            <FloatCard item={heroLost} type="lost" className="float-a" />
            <FloatCard item={heroFound} type="found" className="float-b" />
            <div className="match-pill">
              <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90">
                <circle cx="18" cy="18" r="15" className="ring-track" />
                <circle cx="18" cy="18" r="15" className="ring-value" pathLength="100" strokeDasharray={`${heroScore} 100`} />
              </svg>
              <div>
                <div className="match-pill-score">{heroScore}% match</div>
                <div className="match-pill-sub">colour · brand · place</div>
              </div>
            </div>
            <div className="chat-bubble">“Is there a sticker on the front?”</div>
          </div>
        </div>
      </section>

      {/* ---------- Stats ---------- */}
      <section className="stats reveal">
        {[
          ["Open lost reports", stats.lost],
          ["Found items waiting", stats.found],
          ["Reunited with owners", stats.resolved],
          ["Categories tracked", cats.length || null],
        ].map(([label, v]) => (
          <div key={label} className="stat">
            <div className="stat-value"><CountUp value={v} /></div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </section>

      {/* ---------- How it works ---------- */}
      <section>
        <div className="section-head">
          <span className="eyebrow">How it works</span>
          <h2 className="section-title">How a lost item gets back to its owner</h2>
        </div>
        <div className="steps">
          {[
            [Camera, "Post", "Describe the item: what it is, its colour, brand, marks, when and where. Add up to 3 photos."],
            [ScanSearch, "Match", "Every lost report is scored against every found item on looks, colour, brand, date and place. You see the top 5 with a % score."],
            [MessagesSquare, "Connect", "Chat inside the match, prove it with a private serial or marks, accept the claim and meet up."],
          ].map(([Icon, t, d], i) => (
            <div key={t} className={`step card reveal reveal-${i + 1}`}>
              <span className="step-icon"><Icon className="w-5 h-5" strokeWidth={1.75} /></span>
              <h3 className="step-title">{t}</h3>
              <p className="step-text">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Categories ---------- */}
      {cats.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="section-title">Browse by category</h2>
          </div>
          <div className="cat-grid">
            {cats.map((c) => {
              const Icon = CATEGORY_ICONS[c] || Package;
              return (
              <Link key={c} to={`/browse?category=${c}`} className="cat-tile">
                <Icon className="cat-icon" />
                <span className="cat-name">{cap(c)}</span>
              </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- Recent items ---------- */}
      <section>
        <div className="section-head flex-row items-end justify-between flex-wrap gap-4">
          <h2 className="section-title">Recently posted</h2>
          <div className="flex items-center gap-3">
            <div className="seg">
              <button className={tab === "lost" ? "seg-on" : ""} onClick={() => setTab("lost")}>Lost</button>
              <button className={tab === "found" ? "seg-on" : ""} onClick={() => setTab("found")}>Found</button>
            </div>
            <Link to={`/browse?type=${tab}`} className="btn-ghost">See all</Link>
          </div>
        </div>
        {items.length === 0 ? (
          <p className="text-slate-500 text-sm">Nothing here yet.</p>
        ) : (
          <div key={tab} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {items.map((i, n) => (
              <div key={i.id} className={`reveal reveal-${n + 1}`}><ItemCard item={i} /></div>
            ))}
          </div>
        )}
      </section>

      {/* ---------- CTA band ---------- */}
      <section className="cta">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="cta-title">Found something on campus?</h2>
            <p className="cta-sub">It takes a minute to post, and someone is probably looking for it right now.</p>
          </div>
          <Link to={user ? "/post?type=found" : "/register"} className="hero-btn-lost shrink-0">Post a found item <ArrowRight className="icon" /></Link>
        </div>
      </section>
    </div>
  );
}
