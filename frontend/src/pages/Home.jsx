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
      <section className="rounded-3xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white p-8 md:p-14 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <h1 className="text-3xl md:text-5xl font-black tracking-tight leading-tight">
            Lost something? <br className="hidden md:block" /> Found something?
          </h1>
          <p className="mt-4 text-brand-50 text-lg">
            Post it with a photo and a few details. Our image-matching AI compares every lost report against every found
            item — by what it looks like, its colour, brand, when and where — and connects the two of you.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={user ? "/post?type=lost" : "/register"} className="px-5 py-3 rounded-xl bg-white text-brand-700 font-semibold hover:bg-brand-50">
              I lost something
            </Link>
            <Link to={user ? "/post?type=found" : "/register"} className="px-5 py-3 rounded-xl bg-emerald-500 text-white font-semibold hover:bg-emerald-400">
              I found something
            </Link>
            <Link to="/browse" className="px-5 py-3 rounded-xl border border-white/40 font-semibold hover:bg-white/10">
              Browse all
            </Link>
          </div>
          {health && (
            <p className="mt-6 text-xs text-brand-100/80">
              Matching engine: {health.embedder === "clip" ? "CLIP ViT-B/32" : "colour + keyword fallback"} on {health.device.toUpperCase()}
            </p>
          )}
        </div>
        <div className="absolute -right-16 -bottom-16 w-72 h-72 rounded-full bg-white/10" />
        <div className="absolute right-24 -top-10 w-40 h-40 rounded-full bg-white/10" />
      </section>

      <section className="grid md:grid-cols-3 gap-4">
        {[
          ["1. Post", "Describe the item: what it is, colour, brand, marks, when and where. Add up to 3 photos."],
          ["2. Match", "CLIP embeddings score every lost↔found pair on looks and details. You get the top 5 with a % score."],
          ["3. Connect", "Message inside the match, verify with a private serial or marks, accept the claim — contact details unlock."],
        ].map(([t, d]) => (
          <div key={t} className="card p-5">
            <div className="font-bold text-lg">{t}</div>
            <p className="text-sm text-slate-600 mt-1">{d}</p>
          </div>
        ))}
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
        <h2 className="text-xl font-bold">{title}</h2>
        <Link to={link} className="text-sm text-brand-600 font-medium hover:underline">See all →</Link>
      </div>
      {items.length === 0 ? (
        <p className="text-slate-500 text-sm">Nothing here yet.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>
      )}
    </section>
  );
}
