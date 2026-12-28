import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, ChevronLeft, SendHorizontal } from "lucide-react";
import { api, photoSrc } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useInbox } from "../lib/inbox";
import { useBackdrop, useTitle, useUi } from "../lib/ui";
import { dateTime, first, pct, toDate } from "../lib/format";
import { Bars, checksOf, Duo, Problem, Thumb } from "../components/Items";
import Field from "../components/Field";

const CHAT_POLL = 8000;
const wide = matchMedia("(min-width: 900px)");

export default function Matches() {
  const { id } = useParams();
  const { threads, loading, error, refresh } = useInbox();
  const [isWide, setWide] = useState(wide.matches);
  useEffect(() => { const f = () => setWide(wide.matches); wide.addEventListener("change", f); return () => wide.removeEventListener("change", f); }, []);
  // With room for all three panes, open the top match straight away and keep it open as the list reorders.
  const firstId = useRef(null);
  if (!id && isWide && !threads.some((t) => t.id === firstId.current)) firstId.current = threads.find((t) => t.strong)?.id ?? threads[0]?.id ?? null;
  const openId = id ? Number(id) : isWide ? firstId.current : null;
  useTitle("Matches");

  const strong = threads.filter((t) => t.strong), weak = threads.filter((t) => !t.strong);
  const line = (t) => (
    <li key={t.id}>
      <Link to={`/matches/${t.id}`} aria-current={t.id === openId ? "true" : undefined}>
        <Thumb item={t.theirs} /><span><b>{t.theirs.title}</b><small>{pct(t.match.score)}% · {t.who} · {t.state}</small></span>
        {t.need && t.id !== openId && <em className="dot"><i className="sr">Needs you</i></em>}
      </Link>
    </li>
  );
  if (!id && (error || (!loading && !threads.length))) {
    return (
      <div className="page slim">
        <h1 tabIndex={-1}>Matches</h1>
        {error ? <Problem text={error} onRetry={refresh} /> : <p className="calm">No matches yet. <Link to="/post">Post an item</Link> and we’ll compare it with everything.</p>}
      </div>
    );
  }
  return (
    <div className={`threads${id ? " open" : ""}`}>
      <div className="t-list">
        <h1 tabIndex={-1}>Matches</h1>
        <ul className="rows">{strong.map(line)}</ul>
        {weak.length > 0 && (
          <details open={!strong.length || weak.some((t) => t.id === openId)}>
            <summary>{weak.length} weaker {weak.length === 1 ? "match" : "matches"}</summary>
            <ul className="rows">{weak.map(line)}</ul>
          </details>
        )}
      </div>
      {openId && <Thread key={openId} id={openId} />}
    </div>
  );
}

function Thread({ id }) {
  const { user } = useAuth();
  const { alerts, read, refresh } = useInbox();
  const { toast, ask } = useUi();
  const [match, setMatch] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [claims, setClaims] = useState([]);
  const [err, setErr] = useState("");
  const claimed = useRef("");

  const load = useCallback(async () => {
    try {
      const [m, ms, cs] = await Promise.all([api.match(id), api.messages(id), api.claims(id)]);
      claimed.current = JSON.stringify(cs);
      setMatch(m); setMsgs(ms); setClaims(cs); setErr("");
    } catch (e) {
      setErr(e.status === 404 ? "This match isn’t here any more." : e.message);
    }
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(async () => {
      try {
        const [ms, cs] = await Promise.all([api.messages(id), api.claims(id)]);
        setMsgs((old) => (ms.length >= old.length ? ms : old));
        // A claim made or decided by the other person also changes the posts and contact details.
        if (JSON.stringify(cs) !== claimed.current) { await load(); refresh(); }
      } catch { /* offline for a moment: the next poll tries again */ }
    }, CHAT_POLL);
    return () => clearInterval(t);
  }, [id, load, refresh]);

  // Opening a match settles its alerts.
  const settled = alerts.filter((a) => !a.read && a.link === `/matches/${id}`).map((a) => a.id).join();
  useEffect(() => { if (settled) read(settled.split(",").map(Number)); }, [settled, read]);

  const lostIsMine = match?.lost_item.owner.id === user.id;
  const theirs = match && (lostIsMine ? match.found_item : match.lost_item), mine = match && (lostIsMine ? match.lost_item : match.found_item);
  const photo = (match?.lost_item.photos[0] || match?.found_item.photos[0])?.url;
  useBackdrop(photo && photoSrc(photo));

  if (err) return <section className="chat"><div className="chat-top"><BackToList /><h2>Match</h2></div><Problem text={err} onRetry={load} /></section>;
  if (!match) return <><section className="chat" aria-busy="true"><div className="chat-top"><BackToList /></div></section><aside className="t-side" /></>;

  const outsider = mine.owner.id !== user.id; // an admin looking in
  const who = first(theirs.owner.name);
  const decide = async (claim, decision) => {
    const yes = decision === "accepted";
    const said = await ask(yes
      ? { title: "Accept this claim?", text: "Both posts close, and you each see the other’s name, email and phone.", action: "Accept claim" }
      : { title: "Reject this claim?", text: "You can both keep chatting.", action: "Reject claim", note: `Note for ${first(claim.claimant.name)} (optional)` });
    if (!said) return;
    try {
      await api.decideClaim(id, claim.id, { decision, note: said.note || null });
      toast(yes ? "Claim accepted. Both posts are closed." : "Claim rejected");
    } catch (e) { toast(e.message); }
    await load(); refresh();
  };
  const make = async (body) => { await api.createClaim(id, body); toast(`Sent to ${who}`); await load(); refresh(); };

  const label = (item, verb) => (item.owner.id === user.id ? `You ${verb}` : `${first(item.owner.name)} ${verb}`);
  const caption = (item, verb) => <Link to={`/items/${item.id}`}><b>{label(item, verb)}</b>{item.title}</Link>;
  const accepted = claims.some((c) => c.status === "accepted");
  return (
    <>
      <Chat id={id} who={outsider ? "" : who} title={outsider ? `${mine.owner.name} and ${theirs.owner.name}` : theirs.owner.name} me={user.id} msgs={msgs}
        onSent={(m) => { setMsgs((all) => [...all, m]); refresh(); }} />
      <aside className="t-side">
        <div className={`versus${accepted ? " joined" : ""}`}>
          <Duo lost={match.lost_item} found={match.found_item} score={match.score} />
          <div className="caps">{caption(match.lost_item, "lost")}{caption(match.found_item, "found")}</div>
        </div>
        <div className="why"><b>{pct(match.score)}% match</b><Bars values={checksOf(match)} /></div>
        <Claim key={claims.length} match={match} claims={claims} me={user} mine={mine} theirs={theirs} who={who} outsider={outsider} onDecide={decide} onMake={make} />
      </aside>
    </>
  );
}

const BackToList = () => <Link className="icon" to="/matches" aria-label="Back to matches"><ChevronLeft className="i" /></Link>;

function Chat({ id, who, title, me, msgs, onSent }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef(), count = useRef(null);
  useEffect(() => { // stay at the newest message, without moving the page itself
    const b = box.current;
    b.scrollTo({ top: b.scrollHeight, behavior: count.current === null ? "auto" : "smooth" });
    count.current = msgs.length;
  }, [msgs.length]);
  const start = useRef(msgs.length); // only messages that arrive while you watch slide in

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setErr("");
    try { onSent(await api.sendMessage(id, text.trim())); setText(""); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <section className="chat">
      <div className="chat-top"><BackToList /><h2>{title}</h2></div>
      <div className="msgs" ref={box} role="log" aria-label="Messages" tabIndex={0}>
        {!msgs.length && <p className="empty">{who ? `Ask ${who} something only the owner would know.` : "No messages yet."}</p>}
        {msgs.map((m, i) => {
          const gap = i === 0 || toDate(m.created_at) - toDate(msgs[i - 1].created_at) > 18e5;
          return [
            gap && <time key={`t${m.id}`} dateTime={m.created_at}>{dateTime(m.created_at)}</time>,
            <p key={m.id} className={`msg${m.sender.id === me ? " mine" : ""}${i >= start.current ? " new" : ""}`}>{!who && m.sender.id !== me && <b>{first(m.sender.name)}: </b>}{m.body}</p>,
          ];
        })}
      </div>
      {err && <p className="help err" role="alert">{err}</p>}
      <form className="say" onSubmit={send}>
        <label className="sr" htmlFor="say">Message {who || "both people"}</label>
        <input id="say" autoComplete="off" maxLength={4000} placeholder={`Message ${who || "both people"}`} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="icon" aria-label="Send" disabled={busy}><SendHorizontal className="i" /></button>
      </form>
    </section>
  );
}

/**
 * Either person can claim with proof. The other one accepts or rejects. Accepting closes
 * both posts and shows each person the other's contact details.
 */
function Claim({ match, claims, me, mine, theirs, who, outsider, onDecide, onMake }) {
  const [again, setAgain] = useState(false);
  const now = claims[claims.length - 1], earlier = claims.slice(0, -1);
  const contact = match.contact && (mine.type === "lost" ? match.contact.found_owner : match.contact.lost_owner);

  let body;
  if (now?.status === "accepted") {
    body = (
      <>
        <h3><Check className="i" />Claim accepted</h3>
        <p>{outsider ? "Both posts are closed." : `Contact ${who} and meet somewhere public on campus.`}</p>
        {(outsider ? [match.contact?.lost_owner, match.contact?.found_owner] : [contact]).filter(Boolean).map((c) => (
          <p className="contact" key={c.email}><b>{c.name}</b>{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}<a href={`mailto:${c.email}`}>{c.email}</a></p>
        ))}
      </>
    );
  } else if (mine.status !== "open" || theirs.status !== "open") body = <><h3>Already returned</h3><p>One of these posts is closed, so it can’t be claimed here.</p></>;
  else if (now?.status === "pending") {
    const mineToDecide = now.claimant.id !== me.id;
    body = (
      <>
        <h3>{mineToDecide ? `${first(now.claimant.name)} claimed this` : `Waiting for ${who}`}</h3>
        <Proof claim={now} />
        {mineToDecide
          ? <><p>Does that fit the item? Accepting shares contact details with both people.</p><div className="row"><button className="btn small" onClick={() => onDecide(now, "accepted")}>Accept</button><button className="btn small ghost" onClick={() => onDecide(now, "rejected")}>Reject</button></div></>
          : <p>Your phone and email stay hidden until {who} accepts.</p>}
      </>
    );
  } else if (outsider) body = <><h3>{now ? "Claim rejected" : "No claim yet"}</h3>{now && <Proof claim={now} />}</>;
  else if (now && !again) {
    body = (
      <>
        <h3>Claim rejected</h3><Proof claim={now} />
        <p>You can keep chatting, or claim it with better proof.</p>
        <div className="row"><button className="btn small ghost" onClick={() => setAgain(true)}>Make a new claim</button></div>
      </>
    );
  } else body = <MakeClaim lost={mine.type === "lost"} who={who} serial={theirs.has_serial} onMake={onMake} />;

  return (
    <div className="claim">
      {body}
      {earlier.length > 0 && <details><summary>{earlier.length} earlier {earlier.length === 1 ? "claim" : "claims"}</summary>{earlier.map((c) => <div key={c.id}><b>{first(c.claimant.name)}, {c.status}</b><Proof claim={c} /></div>)}</details>}
    </div>
  );
}

function Proof({ claim }) {
  return (
    <>
      {claim.verification_text && <blockquote>{claim.verification_text}</blockquote>}
      {claim.serial_matches === true && <p className="tick"><Check className="i" />Serial number matches</p>}
      {claim.serial_matches === false && <p className="tick no">Serial number doesn’t match</p>}
      {claim.decision_note && <p>Note: {claim.decision_note}</p>}
    </>
  );
}

function MakeClaim({ lost, who, serial, onMake }) {
  const [proof, setProof] = useState("");
  const [number, setNumber] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!proof.trim()) { setErr("Add one detail"); document.getElementById("proof").focus(); return; }
    setBusy(true);
    try { await onMake({ verification_text: proof.trim(), serial_number: number.trim() || null }); } catch (ex) { setErr(ex.message); setBusy(false); }
  };
  return (
    <>
      <h3>{lost ? "Is this yours?" : `Is this ${who}’s?`}</h3>
      <p>{lost ? `Tell ${who} something the post doesn’t show.` : "Confirm it with a detail only the owner would know."}</p>
      <form onSubmit={submit} noValidate>
        <Field id="proof" area rows={2} label="Your proof" placeholder="What’s inside, a hidden mark" maxLength={4000} value={proof} error={err} onChange={(e) => { setProof(e.target.value); setErr(""); }} />
        {serial && <Field id="serial" label="Serial number (optional)" help={`Checked against ${who}’s private record`} maxLength={120} autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} />}
        <button className="btn small wide" disabled={busy}>{lost ? "Claim it" : "Confirm"}</button>
      </form>
    </>
  );
}
