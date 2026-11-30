import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fmtDateTime } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Photo, ScoreBar, TypeBadge } from "../components/ItemCard";

/**
 * A match thread: the two items side by side, a chat, and the claim panel.
 *
 * Claim flow
 *   1. Either party presses "Claim" and gives verification (marks / serial).
 *   2. The OTHER party sees it and accepts or rejects.
 *   3. On accept both posts become "resolved" and both parties' contact
 *      details (email / phone) are shown at the top of the thread.
 */
export default function MatchThread() {
  const { id } = useParams();
  const { user, refreshUnread } = useAuth();
  const [match, setMatch] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [claims, setClaims] = useState([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [sendErr, setSendErr] = useState("");
  const [showClaim, setShowClaim] = useState(false);
  const [claimForm, setClaimForm] = useState({ verification_text: "", serial_number: "" });
  const bottom = useRef();

  const load = async () => {
    try {
      const [m, ms, cs] = await Promise.all([api.match(id), api.messages(id), api.claims(id)]);
      setMatch(m); setMsgs(ms); setClaims(cs);
    } catch (e) {
      setErr(e.message);
    }
  };
  useEffect(() => {
    load();
    const t = setInterval(() => api.messages(id).then(setMsgs).catch(() => {}), 8000); // simple polling chat
    return () => clearInterval(t);
  }, [id]); // eslint-disable-line
  // Braces matter: newer Chrome returns a Promise from scrollIntoView, and React
  // would treat a returned value as the effect's cleanup and crash calling it.
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.length]);

  if (err) return <div className="card p-8 text-center text-red-600">{err}</div>;
  if (!match) return <p className="text-slate-500">Loading…</p>;

  const iAmLost = user.id === match.lost_item.owner.id;
  const mineItem = iAmLost ? match.lost_item : match.found_item;
  const theirItem = iAmLost ? match.found_item : match.lost_item;
  const pending = claims.find((c) => c.status === "pending");
  const accepted = claims.find((c) => c.status === "accepted");

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const m = await api.sendMessage(id, text.trim());
      setMsgs([...msgs, m]);
      setText("");
      setSendErr("");
    } catch (ex) {
      setSendErr(ex.status === 422 ? "Message is too long (max 4000 characters)." : ex.message);
    }
  };
  const submitClaim = async (e) => {
    e.preventDefault();
    try {
      await api.createClaim(id, { verification_text: claimForm.verification_text, serial_number: claimForm.serial_number || null });
      setShowClaim(false);
      await load();
    } catch (ex) {
      alert(ex.message);
    }
  };
  const decide = async (claimId, decision) => {
    const note = decision === "rejected" ? prompt("Optional note for the claimant:") : null;
    await api.decideClaim(id, claimId, { decision, note });
    await load();
    refreshUnread();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <Link to={`/items/${mineItem.id}`} className="text-sm text-brand-600 hover:underline">← Back to my post</Link>

      <div className="card p-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Side label="Your post" item={mineItem} />
          <Side label={`${theirItem.owner.name}'s post`} item={theirItem} />
        </div>
        <div className="mt-3"><ScoreBar score={match.score} /></div>
      </div>

      {accepted && match.contact && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
          <div className="font-semibold text-emerald-800">✅ Claim accepted — you're connected!</div>
          <div className="grid sm:grid-cols-2 gap-3 mt-2 text-sm">
            {[["Lost by", match.contact.lost_owner], ["Found by", match.contact.found_owner]].map(([l, c]) => (
              <div key={l} className="bg-white rounded-xl p-3 border border-emerald-100">
                <div className="text-xs text-slate-500">{l}</div>
                <div className="font-medium">{c.name}</div>
                <div><a className="text-brand-600" href={`mailto:${c.email}`}>{c.email}</a></div>
                {c.phone && <div><a className="text-brand-600" href={`tel:${c.phone}`}>{c.phone}</a></div>}
              </div>
            ))}
          </div>
          <p className="text-xs text-emerald-700 mt-2">Arrange a safe, public place on campus to hand the item over.</p>
        </div>
      )}

      {/* Claims */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Claim</h2>
          {!pending && !accepted && (
            <button className="btn-primary text-sm" onClick={() => setShowClaim(!showClaim)}>
              {iAmLost ? "This is mine — claim it" : "Confirm this is theirs"}
            </button>
          )}
        </div>
        {showClaim && (
          <form onSubmit={submitClaim} className="space-y-3 bg-slate-50 rounded-xl p-3">
            <p className="text-sm text-slate-600">
              Prove it's the same item. Mention details that aren't visible in the public post (what was inside, hidden marks, engravings…).
            </p>
            <textarea className="input min-h-[80px]" required placeholder="Verification details" value={claimForm.verification_text}
              onChange={(e) => setClaimForm({ ...claimForm, verification_text: e.target.value })} />
            <input className="input" placeholder="Serial / ID number (optional — auto-checked against their private record)" value={claimForm.serial_number}
              onChange={(e) => setClaimForm({ ...claimForm, serial_number: e.target.value })} />
            <div className="flex gap-2">
              <button className="btn-primary text-sm">Submit claim</button>
              <button type="button" className="btn-ghost text-sm" onClick={() => setShowClaim(false)}>Cancel</button>
            </div>
          </form>
        )}
        {claims.length === 0 && !showClaim && <p className="text-sm text-slate-500">No claim yet.</p>}
        {claims.map((c) => (
          <div key={c.id} className="rounded-xl border border-slate-200 p-3 text-sm">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium">{c.claimant.name}</span>
              <span className={`badge ${c.status === "accepted" ? "bg-emerald-100 text-emerald-700" : c.status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{c.status}</span>
              {c.serial_matches === true && <span className="badge bg-emerald-100 text-emerald-700">serial ✔ matches</span>}
              {c.serial_matches === false && <span className="badge bg-red-100 text-red-700">serial ✘ does not match</span>}
              <span className="text-xs text-slate-400 ml-auto">{fmtDateTime(c.created_at)}</span>
            </div>
            <p className="mt-1 whitespace-pre-line">{c.verification_text}</p>
            {c.decision_note && <p className="mt-1 text-slate-500 italic">Note: {c.decision_note}</p>}
            {c.status === "pending" && c.claimant.id !== user.id && (
              <div className="flex gap-2 mt-2">
                <button className="btn-primary text-sm bg-emerald-600 hover:bg-emerald-700" onClick={() => decide(c.id, "accepted")}>Accept — it's a match</button>
                <button className="btn-ghost text-sm text-red-600" onClick={() => decide(c.id, "rejected")}>Reject</button>
              </div>
            )}
            {c.status === "pending" && c.claimant.id === user.id && <p className="text-xs text-slate-500 mt-1">Waiting for the other party to review.</p>}
          </div>
        ))}
      </div>

      {/* Chat */}
      <div className="card flex flex-col h-[420px]">
        <div className="px-4 py-3 border-b border-slate-100 font-bold">Messages</div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {msgs.length === 0 && <p className="text-sm text-slate-400 text-center mt-10">Say hello and ask a question to check it's the same item.</p>}
          {msgs.map((m) => {
            const me = m.sender.id === user.id;
            return (
              <div key={m.id} className={`flex ${me ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${me ? "bg-brand-600 text-white rounded-br-sm" : "bg-slate-100 rounded-bl-sm"}`}>
                  {!me && <div className="text-[11px] font-semibold opacity-70">{m.sender.name}</div>}
                  <div className="whitespace-pre-line">{m.body}</div>
                  <div className={`text-[10px] mt-0.5 ${me ? "text-brand-100" : "text-slate-400"}`}>{fmtDateTime(m.created_at)}</div>
                </div>
              </div>
            );
          })}
          <div ref={bottom} />
        </div>
        <form onSubmit={send} className="p-3 border-t border-slate-100 flex gap-2">
          <input className="input flex-1" placeholder="Type a message…" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn-primary">Send</button>
        </form>
        {sendErr && <p className="px-3 pb-3 text-sm text-red-600">{sendErr}</p>}
      </div>
    </div>
  );
}

function Side({ label, item }) {
  return (
    <Link to={`/items/${item.id}`} className="flex gap-3 hover:bg-slate-50 rounded-xl p-1">
      <Photo item={item} className="w-20 h-20 rounded-lg shrink-0" />
      <div className="min-w-0">
        <div className="text-xs text-slate-500">{label}</div>
        <div className="flex items-center gap-1"><TypeBadge type={item.type} /><span className="font-semibold truncate">{item.title}</span></div>
        <div className="text-xs text-slate-500 truncate">📍 {item.campus_location || item.location_text || "—"}</div>
      </div>
    </Link>
  );
}
