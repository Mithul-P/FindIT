import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, cap, photoSrc } from "../lib/api";
import LocationMap from "../components/LocationMap";
import { X } from "lucide-react";
import { compressImage } from "../lib/image.js";

// Named places on your campus — edit this list freely (used as suggestions).
const CAMPUS_PLACES = [
  "Central Library", "Canteen", "Sports Ground", "Gym", "Admin Block", "Main Gate", "Bus Stop",
  "Hostel Block A", "Hostel Block B", "Hostel Block C", "Lecture Hall 1", "Lecture Hall 2",
  "Computer Lab", "Auditorium", "Parking", "Cafeteria",
];
const COLOURS = ["black", "white", "grey", "silver", "brown", "red", "blue", "green", "yellow", "pink", "purple", "orange", "gold", "multi"];

const empty = {
  type: "lost", title: "", category: "", description: "", colour: "", brand: "", marks: "", serial_number: "",
  event_date: new Date().toISOString().slice(0, 10), location_text: "", campus_location: "", lat: null, lng: null,
};

export default function PostItem() {
  const { id } = useParams(); // present when editing
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState({ ...empty, type: sp.get("type") === "found" ? "found" : "lost" });
  const [files, setFiles] = useState([]);
  const [existing, setExisting] = useState([]); // photos already on the item (edit mode)
  const [removeIds, setRemoveIds] = useState([]);
  const [usePin, setUsePin] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    api.categories().then(setCats);
    if (id) {
      api.item(id).then((it) => {
        setForm({
          type: it.type, title: it.title, category: it.category, description: it.description || "", colour: it.colour || "",
          brand: it.brand || "", marks: it.marks || "", serial_number: "", event_date: it.event_date || "",
          location_text: it.location_text || "", campus_location: it.campus_location || "", lat: it.lat, lng: it.lng,
        });
        setExisting(it.photos);
        setUsePin(it.lat != null);
      });
    }
  }, [id]);

  const f = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const previews = files.map((x) => URL.createObjectURL(x));
  const maxPhotos = 3 - (existing.length - removeIds.length);

  const onFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...picked].slice(0, maxPhotos));
    e.target.value = "";
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!form.category) return setErr("Please choose what kind of item it is.");
    setBusy(true);
    try {
      const data = { ...form };
      ["colour", "brand", "marks", "serial_number", "location_text", "campus_location", "event_date"].forEach((k) => {
        if (!data[k]) data[k] = null;
      });
      if (!usePin) { data.lat = null; data.lng = null; }
      const small = await Promise.all(files.map((x) => compressImage(x)));
      const item = id ? await api.updateItem(id, data, small, removeIds) : await api.createItem(data, small);
      nav(`/items/${item.id}`);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-semibold">{id ? "Edit post" : "Post an item"}</h1>

      <div className="flex rounded-xl bg-slate-100 p-1 w-fit">
        {["lost", "found"].map((t) => (
          <button type="button" key={t} onClick={() => setForm({ ...form, type: t })}
            className={`px-6 py-2 rounded-lg font-semibold text-sm ${form.type === t ? (t === "lost" ? "bg-lost text-white" : "bg-found text-white") : "text-slate-600"}`}>
            I {t} this
          </button>
        ))}
      </div>

      <Card title="What is it?">
        <Field label="Title *"><input required className="input" placeholder="e.g. Black Wildcraft backpack" value={form.title} onChange={f("title")} /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Kind of item *">
            <select required className="input" value={form.category} onChange={f("category")}>
              <option value="">Choose…</option>
              {cats.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
            </select>
          </Field>
          <Field label="Colour">
            <input className="input" list="colours" placeholder="e.g. black" value={form.colour} onChange={f("colour")} />
            <datalist id="colours">{COLOURS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
        </div>
        <Field label="Brand / model"><input className="input" placeholder="e.g. Apple iPhone 13, Fossil, Wildcraft" value={form.brand} onChange={f("brand")} /></Field>
        <Field label="Description">
          <textarea className="input min-h-[90px]" placeholder="Describe it the way you'd describe a photo of it: size, material, what was inside, condition…" value={form.description} onChange={f("description")} />
        </Field>
        <Field label="Distinguishing marks (public)"><input className="input" placeholder="Stickers, scratches, engravings, keychains…" value={form.marks} onChange={f("marks")} /></Field>
        <Field label="Serial / ID number (private — never shown, only used to verify a claim)">
          <input className="input" placeholder={id ? "Leave blank to keep the current one" : "e.g. IMEI, laptop serial, ID card number"} value={form.serial_number} onChange={f("serial_number")} />
        </Field>
      </Card>

      <Card title={form.type === "lost" ? "When & where did you lose it?" : "When & where did you find it?"}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Date"><input type="date" className="input" max={new Date().toISOString().slice(0, 10)} value={form.event_date || ""} onChange={f("event_date")} /></Field>
          <Field label="Place on campus">
            <input className="input" list="places" placeholder="e.g. Central Library" value={form.campus_location} onChange={f("campus_location")} />
            <datalist id="places">{CAMPUS_PLACES.map((p) => <option key={p} value={p} />)}</datalist>
          </Field>
        </div>
        <Field label="More detail about the location"><input className="input" placeholder="e.g. 2nd floor reading hall, near the window seats" value={form.location_text} onChange={f("location_text")} /></Field>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={usePin} onChange={(e) => setUsePin(e.target.checked)} />
          Also pin it on a map (optional — improves matching by distance)
        </label>
        {usePin && (
          <div>
            <LocationMap pos={form.lat != null ? [form.lat, form.lng] : null} onPick={([lat, lng]) => setForm({ ...form, lat, lng })} />
            <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
              <span>{form.lat != null ? `Pinned at ${form.lat.toFixed(5)}, ${form.lng.toFixed(5)}` : "Click on the map to place the pin"}</span>
              <button type="button" className="text-brand-600 font-medium" onClick={() => navigator.geolocation?.getCurrentPosition((p) => setForm({ ...form, lat: p.coords.latitude, lng: p.coords.longitude }))}>
                Use my current location
              </button>
              {form.lat != null && <button type="button" className="text-slate-500" onClick={() => setForm({ ...form, lat: null, lng: null })}>Clear pin</button>}
            </div>
          </div>
        )}
      </Card>

      <Card title="Photos (up to 3)">
        <p className="text-sm text-slate-500">Clear, well-lit photos of the item itself give the best matches. JPEG, PNG or WebP. Photos are resized before upload.</p>
        <div className="flex flex-wrap gap-3">
          {existing.filter((p) => !removeIds.includes(p.id)).map((p) => (
            <Thumb key={p.id} src={photoSrc(p.url)} onRemove={() => setRemoveIds([...removeIds, p.id])} />
          ))}
          {previews.map((src, i) => (
            <Thumb key={src} src={src} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />
          ))}
          {files.length < maxPhotos && (
            <button type="button" onClick={() => fileRef.current.click()} className="w-28 h-28 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 hover:border-brand-500 hover:text-brand-600 grid place-items-center text-sm">
              + Add photo
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onFiles} />
      </Card>

      {err && <div className="rounded-xl bg-red-50 text-red-700 p-3 text-sm">{err}</div>}
      <div className="flex gap-3">
        <button className="btn-primary" disabled={busy}>{busy ? "Saving & finding matches…" : id ? "Save changes" : "Post & find matches"}</button>
        <button type="button" className="btn-ghost" onClick={() => nav(-1)}>Cancel</button>
      </div>
    </form>
  );
}

function Card({ title, children }) {
  return (
    <div className="card p-5 space-y-4">
      <h2 className="font-semibold text-lg">{title}</h2>
      {children}
    </div>
  );
}
function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      {children}
    </label>
  );
}
function Thumb({ src, onRemove }) {
  return (
    <div className="relative w-28 h-28">
      <img src={src} className="w-full h-full object-cover rounded-xl border border-slate-200" alt="" />
      <button type="button" onClick={onRemove} className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-800 text-white grid place-items-center" aria-label="Remove photo"><X className="w-3.5 h-3.5" /></button>
    </div>
  );
}
