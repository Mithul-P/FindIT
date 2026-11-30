import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import ItemCard from "../components/ItemCard";
import { useAuth } from "../lib/auth";

export default function Home() {
  const { user } = useAuth();
  const [lost, setLost] = useState([]);
  const [found, setFound] = useState([]);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.items({ type: "lost", page_size: 4 }).then((r) => setLost(r.items)).catch(() => {});
    api.items({ type: "found", page_size: 4 }).then((r) => setFound(r.items)).catch(() => {});
    api.health().then(setHealth).catch(() => {});
  }, []);

  return (
    <div className="space-y-12">
      <section className="hero">
        <div className="relative z-10 max-w-3xl mx-auto">
          <h1>
            <span className="hero-mark">Lost something?</span>
            <br />
            <span className="hero-mark">Found something?</span>
          </h1>
          <p className="hero-sub">
            Post it with a photo and a few details. Our image-matching AI compares every lost report against every found
            item — by what it looks like, its colour, brand, when and where — and connects the two of you.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to={user ? "/post?type=lost" : "/register"} className="hero-btn-lost">
              I lost something →
            </Link>
            <Link to={user ? "/post?type=found" : "/register"} className="hero-btn-found">
              I found something
            </Link>
            <Link to="/browse" className="hero-btn-browse">
              Browse all
            </Link>
          </div>
          {health && (
            <p className="hero-meta">
              Matching engine: {health.embedder === "clip" ? "CLIP ViT-B/32" : "colour + keyword fallback"} on {health.device.toUpperCase()}
            </p>
          )}
        </div>
        <div className="hero-blob -right-16 -bottom-16 w-72 h-72" />
        <div className="hero-blob right-24 -top-10 w-40 h-40" />
      </section>

      <section>
        <span className="label-chip">How it works</span>
        <div className="grid md:grid-cols-3 gap-4 mt-4">
        {[
          ["1. Post", "Describe the item: what it is, colour, brand, marks, when and where. Add up to 3 photos."],
          ["2. Match", "CLIP embeddings score every lost↔found pair on looks and details. You get the top 5 with a % score."],
          ["3. Connect", "Message inside the match, verify with a private serial or marks, accept the claim — contact details unlock."],
        ].map(([t, d]) => (
          <div key={t} className="card bracket p-5">
            <div className="step-num">{t.split(". ")[0]}</div>
            <h3 className="font-bold text-lg">{t.split(". ")[1]}</h3>
            <p className="text-sm text-slate-600 mt-1">{d}</p>
          </div>
        ))}
        </div>
      </section>

      <Section title="Recently lost" link="/browse?type=lost" items={lost} />
      <Section title="Recently found" link="/browse?type=found" items={found} />
    </div>
  );
}

function Section({ title, link, items }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xl md:text-2xl">{title}</h2>
        <Link to={link} className="label-chip hover:text-slate-900">See all →</Link>
      </div>
      {items.length === 0 ? (
        <p className="text-slate-500 text-sm">Nothing here yet.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>
      )}
    </section>
  );
}
