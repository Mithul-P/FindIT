import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Calendar, ChevronLeft, Fingerprint, LockKeyhole, MapPin, Palette, Tag } from "lucide-react";
import { api, photoSrc } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useInbox } from "../lib/inbox";
import { useBackdrop, useTitle, useUi } from "../lib/ui";
import { CATEGORIES } from "../lib/catalog";
import { cap, dayAgo, dateTime, first, lineOf, pct, placeOf } from "../lib/format";
import { Duo, Photo, Problem, Row, tagOf, Thumb } from "../components/Items";
import LocationMap from "../components/LocationMap";

export default function ItemDetail() {
  const { id } = useParams();
  const loc = useLocation();
  const nav = useNavigate();
  const { user } = useAuth();
  const { threads, refresh } = useInbox();
  const { toast, ask } = useUi();
  // The tile that was tapped already has the post, so the page can show it at once.
  const [item, setItem] = useState(loc.state?.item?.id === Number(id) ? loc.state.item : null);
  const [matches, setMatches] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const owner = !!user && user.id === item?.owner.id, canEdit = owner || !!user?.is_admin;
  const load = useCallback(() => {
    setErr("");
    api.item(id).then(setItem).catch((e) => setErr(e.status === 404 ? "This post isn’t here any more." : e.message));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => { if (canEdit) api.itemMatches(id).then(setMatches).catch(() => {}); }, [id, canEdit]);
  const { type, category } = item || {};
  useEffect(() => {
    if (!type) return;
    let live = true;
    const pick = (r) => r.items.filter((x) => x.id !== Number(id));
    Promise.all([api.items({ type, category, page_size: 12 }), api.items({ type, page_size: 12 })]).then(([same, any]) => {
      if (!live) return;
      const near = pick(same);
      setSimilar([...near, ...pick(any).filter((x) => !near.some((s) => s.id === x.id))].slice(0, 12));
    }).catch(() => {});
    return () => { live = false; };
  }, [id, type, category]);

  useTitle(item?.title);
  useBackdrop(item?.photos[0] && photoSrc(item.photos[0].url));

  if (err && !item) return <div className="page item-page"><Back /><h1 tabIndex={-1}>Post not found</h1><Problem text={err} /></div>;
  if (!item) return <div className="page item-page" aria-busy="true"><Back /></div>;

  const act = async (work) => {
    setBusy(true);
    try { await work(); } catch (e) { toast(e.message); } finally { setBusy(false); }
  };
  const rerun = () => act(async () => {
    const found = await api.runMatches(id);
    setMatches(found);
    refresh();
    toast(found.length ? `Best match is ${pct(found[0].score)}%` : "No match yet. We’ll alert you when one turns up.");
  });
  const resolve = async () => {
    if (!await ask({ title: "Mark as returned?", text: "The post closes and stops matching. This can’t be undone.", action: "Mark as returned" })) return;
    act(async () => { setItem(await api.resolveItem(id)); refresh(); toast("Marked as returned"); });
  };
  const remove = async () => {
    if (!await ask({ title: "Delete this post?", text: "Its matches and chats go with it.", action: "Delete post" })) return;
    act(async () => { await api.deleteItem(id); refresh(); nav(owner ? "/my" : "/admin", { replace: true }); toast("Post deleted"); });
  };

  const [catName, CatIcon] = CATEGORIES[item.category] || CATEGORIES.other;
  const thread = threads.find((t) => t.theirs.id === item.id && t.strong);
  const top = matches.find((m) => m.score >= 0.5) || null;
  const link = (m) => `/matches/${m.id}`;
  const other = item.type === "lost" ? "found" : "lost";

  let card;
  if (item.status === "resolved") card = <><h2>Returned to its owner</h2><p>This post is closed.</p></>;
  else if (canEdit) {
    card = (
      <>
        {top
          ? <><Duo lost={item.type === "lost" ? item : top.other_item} found={item.type === "lost" ? top.other_item : item} score={top.score} /><h2>{first(top.other_item.owner.name)}’s post looks like a match</h2><Link className="btn wide" to={link(top)}>Open the match</Link></>
          : <><h2>No strong match yet</h2><p>We compare every new post with this one and alert you.</p></>}
        <button className="btn ghost wide" onClick={rerun} disabled={busy}>{busy ? "Checking" : "Check for matches again"}</button>
        <div className="tools"><Link className="link" to={`/items/${id}/edit`}>Edit</Link><button className="link" onClick={resolve} disabled={busy}>Mark as returned</button><button className="link danger" onClick={remove} disabled={busy}>Delete</button></div>
      </>
    );
  } else if (thread) card = <><h2>You have a match on this</h2><p>{pct(thread.match.score)}% with your post, {thread.mine.title}.</p><Link className="btn wide" to={`/matches/${thread.id}`}>Open your match</Link></>;
  else {
    card = (
      <>
        <h2>{other === "lost" ? "Is this yours?" : "Have you seen it?"}</h2>
        <p>Post your side and FindIt scores the two. If they match, you can chat with {first(item.owner.name)}.</p>
        <Link className="btn wide" to={`/post?type=${other}&category=${item.category}`}>{other === "lost" ? "This is mine" : "I found this"}</Link>
      </>
    );
  }

  const fact = (Icon, name, value) => value && <li><Icon className="i" /><span><b>{value}</b><small>{name}</small></span></li>;
  return (
    <div className="page item-page">
      <Back />
      <h1 tabIndex={-1}>{item.title}</h1>
      <div className="item">
        <div className="item-look">
          <div className="item-pic grows">
            {item.photos.length ? <img src={photoSrc((item.photos[shown] || item.photos[0]).url)} alt={item.title} /> : <Photo item={item} />}
            <em>{tagOf(item)}</em>
          </div>
          {item.photos.length > 1 && (
            <div className="shots">
              {item.photos.map((p, i) => <button key={p.id} aria-pressed={i === shown} onClick={() => setShown(i)} aria-label={`Photo ${i + 1} of ${item.photos.length}`}><img src={photoSrc(p.url)} alt="" /></button>)}
            </div>
          )}
        </div>
        <div className="item-text">
          <h2>{cap(item.type)} by {owner ? "you" : item.owner.name}</h2>
          <p className="posted">Posted {dateTime(item.created_at)}</p>
          {item.description && <p className="about">{item.description}</p>}
          <ul className="facts">
            {fact(MapPin, item.campus_location ? item.location_text || "Place" : "Place", placeOf(item))}
            {fact(Calendar, "Date", cap(dayAgo(item.event_date)))}
            {fact(CatIcon, "Category", catName)}
            {fact(Palette, "Colour", cap(item.colour))}
            {fact(Tag, "Brand", item.brand)}
            {fact(Fingerprint, "Marks people can see", item.marks)}
            {fact(LockKeyhole, "Used to check a claim", item.has_serial && "Serial number on file")}
          </ul>
          {item.lat != null && <LocationMap pos={[item.lat, item.lng]} height={240} />}
        </div>
        <aside className="card">{card}</aside>
      </div>
      {canEdit && item.status === "open" && matches.length > 0 && (
        <section className="near">
          <h2>All matches for this post</h2>
          <ul className="rows">{matches.map((m) => <li key={m.id}><Link to={link(m)}><Thumb item={m.other_item} /><span><b>{m.other_item.title}</b><small>{lineOf(m.other_item)}</small><em className={m.score >= 0.5 ? "has" : ""}>{pct(m.score)}% match</em></span></Link></li>)}</ul>
        </section>
      )}
      <Row title={item.type === "lost" ? "Also missing" : "Also found"} items={similar} />
    </div>
  );
}

const Back = () => <Link className="back" to="/browse"><ChevronLeft className="i" />All posts</Link>;
