import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Camera, LockKeyhole, X } from "lucide-react";
import { api, photoSrc } from "../lib/api";
import { compressImage } from "../lib/image";
import { useInbox } from "../lib/inbox";
import { useBackdrop, useTitle, useUi } from "../lib/ui";
import { CATEGORIES, COLOURS, PLACES } from "../lib/catalog";
import { cap, pct, today } from "../lib/format";
import Field from "../components/Field";
import LocationMap from "../components/LocationMap";
import { Problem } from "../components/Items";

const MAX_PHOTOS = 3;
const PRIVATE = ["id_card", "documents"]; // kinds that show someone's details
const OPTIONAL = ["colour", "brand", "marks", "serial_number", "location_text", "campus_location", "event_date"];
const blank = (sp) => ({
  type: sp.get("type") === "found" ? "found" : "lost", category: CATEGORIES[sp.get("category")] ? sp.get("category") : "",
  title: "", description: "", colour: "", brand: "", marks: "", serial_number: "",
  event_date: today(), location_text: "", campus_location: "", lat: null, lng: null,
});

export default function PostItem() {
  const { id } = useParams(); // present when editing
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useUi();
  const { refresh } = useInbox();
  const [form, setForm] = useState(id ? null : () => blank(sp));
  const [photos, setPhotos] = useState([]); // { id, url } already saved, or { file, url } just picked
  const [removed, setRemoved] = useState([]);
  const [pinned, setPinned] = useState(false);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const picked = useRef([]);
  useTitle(id ? "Edit post" : "Post an item");
  useBackdrop(photos[0]?.url);

  useEffect(() => {
    if (!id) return;
    api.item(id).then((it) => {
      const f = blank(sp);
      Object.keys(f).forEach((k) => { f[k] = it[k] ?? (k === "lat" || k === "lng" ? null : ""); });
      if (!CATEGORIES[f.category]) f.category = "other"; // posted under a kind that was since removed
      setForm(f);
      setPhotos(it.photos.map((p) => ({ id: p.id, url: photoSrc(p.url) })));
      setPinned(it.lat != null);
    }).catch((e) => setErr(e.message));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => picked.current.forEach(URL.revokeObjectURL), []);

  if (!form) return <div className="page" aria-busy={!err}>{err && <Problem text={err} />}</div>;

  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setErrors((e) => (Object.keys(patch).some((k) => e[k]) ? { ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, ""])) } : e)); };
  const bind = (k) => ({ id: `p-${k}`, value: form[k], onChange: (e) => set({ [k]: e.target.value }), error: errors[k] });
  const addPhotos = (e) => {
    const add = [...e.target.files].slice(0, MAX_PHOTOS - photos.length).map((file) => ({ file, url: URL.createObjectURL(file) }));
    e.target.value = "";
    picked.current.push(...add.map((p) => p.url));
    setPhotos([...photos, ...add]);
  };
  const dropPhoto = (p) => {
    setPhotos(photos.filter((x) => x !== p));
    if (p.id) setRemoved([...removed, p.id]);
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    const bad = {
      title: form.title.trim().length < 3 ? "Say what the item is, in at least 3 letters" : "",
      category: form.category ? "" : "Pick a category",
      event_date: form.event_date > today() ? "The date can’t be in the future" : "",
    };
    setErrors(bad);
    const wrong = Object.keys(bad).find((k) => bad[k]);
    if (wrong) return document.querySelector(wrong === "category" ? "[name=category]" : `#p-${wrong}`).focus();
    setBusy(true);
    try {
      const data = { ...form };
      OPTIONAL.forEach((k) => { data[k] = data[k]?.trim() || null; });
      if (!pinned) data.lat = data.lng = null;
      const files = await Promise.all(photos.filter((p) => p.file).map((p) => compressImage(p.file)));
      const item = id ? await api.updateItem(id, data, files, removed) : await api.createItem(data, files);
      refresh();
      const best = !id && item.best_match_score >= 0.5 ? (await api.itemMatches(item.id).catch(() => []))[0] : null;
      if (best) { toast(`Posted. We found a ${pct(best.score)}% match.`); nav(`/matches/${best.id}`, { replace: true }); }
      else { toast(id ? "Changes saved" : "Posted. We’ll alert you when something matches."); nav(`/items/${item.id}`, { replace: true }); }
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  const checks = [["Look", photos.length || form.title.trim()], ["Colour", form.colour], ["Brand", form.brand], ["Date", form.event_date], ["Place", form.campus_location || (pinned && form.lat != null)]];
  const ready = checks.filter(([, on]) => on).length, left = MAX_PHOTOS - photos.length;
  return (
    <div className="page poster">
      <form onSubmit={submit} noValidate>
        <h1 tabIndex={-1}>{id ? "Edit post" : "Post an item"}</h1>
        <div className="seg two" role="group" aria-label="Lost or found">
          {[["lost", "I lost it"], ["found", "I found it"]].map(([t, l]) => <button type="button" key={t} aria-pressed={form.type === t} onClick={() => set({ type: t })}>{l}</button>)}
        </div>

        {photos.length > 0 && (
          <div className="shots">
            {photos.map((p, i) => <div key={p.url}><img src={p.url} alt={`Photo ${i + 1}`} /><button type="button" onClick={() => dropPhoto(p)} aria-label={`Remove photo ${i + 1}`}><X className="i" /></button></div>)}
          </div>
        )}
        {left > 0 && (
          <div className="drop">
            <input type="file" id="p-photos" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos} />
            <label htmlFor="p-photos"><Camera className="i" /><span><b>{photos.length ? "Add another photo" : "Add a photo"}</b><small>{photos.length ? `${left} more ${left === 1 ? "fits" : "fit"}` : "Matching works best with one. Up to 3."}</small></span></label>
          </div>
        )}

        <Field label="What is it?" placeholder="Casio scientific calculator" maxLength={160} {...bind("title")} />
        <fieldset aria-describedby="category-help">
          <legend>Category</legend>
          <div className="chips">
            {Object.entries(CATEGORIES).map(([k, [name, Icon]]) => (
              <label key={k}><input type="radio" name="category" value={k} checked={form.category === k} onChange={() => set({ category: k })} /><span><Icon className="i" />{name}</span></label>
            ))}
          </div>
          <p className={`help${errors.category ? " err" : ""}`} id="category-help">{errors.category || (PRIVATE.includes(form.category)
            && "Everyone can see your photos, so cover names and numbers. Put the number under More details, where it stays hidden.")}</p>
        </fieldset>
        <div className="two-up">
          <Field label="Colour" list="colours" maxLength={60} {...bind("colour")} />
          <Field label="Brand or model" maxLength={100} {...bind("brand")} />
          <Field label={form.type === "lost" ? "Date lost" : "Date found"} type="date" max={today()} {...bind("event_date")} />
          <Field label="Place on campus" list="places" maxLength={160} {...bind("campus_location")} />
        </div>
        <datalist id="colours">{COLOURS.map((c) => <option key={c} value={c} />)}</datalist>
        <datalist id="places">{PLACES.map((c) => <option key={c} value={c} />)}</datalist>

        <details open={!!id}>
          <summary>More details</summary>
          <Field area rows={3} label="Description" placeholder="Size, material, condition, what was with it" maxLength={4000} {...bind("description")} />
          <Field label="Exact spot" placeholder="2nd floor, near the window seats" maxLength={255} {...bind("location_text")} />
          <Field label="Marks people can see" placeholder="Stickers, scratches, keychains" maxLength={2000} {...bind("marks")} />
          <Field label={form.category === "id_card" ? "Roll or register number" : "Serial or ID number"} maxLength={120} autoComplete="off" placeholder={id ? "Leave blank to keep the current one" : ""}
            help={<><LockKeyhole className="i" />Never shown. Only used to check a claim.</>} {...bind("serial_number")} />
          <label className="check"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />Pin it on a map</label>
          {pinned && (
            <div className="pinned">
              <LocationMap pos={form.lat != null ? [form.lat, form.lng] : null} onPick={([lat, lng]) => set({ lat, lng })} />
              <p className="help">{form.lat != null ? "Pin placed. Tap somewhere else to move it." : "Tap the map to place the pin."}</p>
              <div className="tools">
                <button type="button" className="link" onClick={() => navigator.geolocation?.getCurrentPosition(
                  (p) => set({ lat: p.coords.latitude, lng: p.coords.longitude }), () => toast("Your browser didn’t share a location. Tap the map instead."))}>Use my location</button>
                {form.lat != null && <button type="button" className="link" onClick={() => set({ lat: null, lng: null })}>Clear pin</button>}
              </div>
            </div>
          )}
        </details>

        {err && <p className="help err" role="alert">{err}</p>}
        <button className="btn wide" disabled={busy}>{busy ? "Comparing with every open post" : id ? "Save changes" : "Post and find matches"}</button>
        {id && <button type="button" className="btn ghost wide" onClick={() => nav(-1)}>Cancel</button>}
      </form>
      <aside>
        <div className="live">
          <div className="item-pic">{photos[0] ? <img src={photos[0].url} alt="" /> : <Camera className="i" />}</div>
          <b>{form.title || "Your post"}</b>
          <p>{cap(form.type)}{form.campus_location && ` at ${form.campus_location}`}</p>
          <ul className="ready">
            <li className="sum">{ready} of 5 checks ready</li>
            {checks.map(([name, on]) => <li key={name} className={on ? "on" : ""}>{name}<span /></li>)}
          </ul>
        </div>
      </aside>
    </div>
  );
}
