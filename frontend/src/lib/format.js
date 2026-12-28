export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
// "Red backpack" reads as "red backpack" mid-sentence; "HP laptop" and "iPhone" stay as they are.
export const lower = (s) => (/^[A-Z][a-z\s]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
export const first = (name) => (name || "").trim().split(/\s+/)[0];
export const initials = (name) => (name || "?").trim().split(/\s+/).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase();
export const pct = (score) => Math.round((score || 0) * 100);
export const placeOf = (item) => item.campus_location || item.location_text || "";

// The API sends UTC times without a zone, which browsers would otherwise read as local time.
export const toDate = (t) => new Date(/Z|[+-]\d\d:\d\d$/.test(t) ? t : `${t}Z`);
export const dateTime = (t) => (t ? toDate(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

// Event dates are plain days ("2026-01-10"), so they are compared as local days.
const localDay = (d) => { const [y, m, n] = d.split("-").map(Number); return new Date(y, m - 1, n); };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const fullDate = (d) => (d ? (d.length > 10 ? toDate(d) : localDay(d)).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "");
export function dayAgo(d) {
  if (!d) return "";
  const n = Math.round((localDay(today()) - localDay(d)) / 864e5);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? `${n} days ago` : `on ${fullDate(d)}`;
}
export function timeAgo(t) {
  const min = Math.round((Date.now() - toDate(t)) / 6e4);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)} h ago`;
  return min < 2880 ? "Yesterday" : fullDate(t);
}

// "Lost at Gym, 3 days ago"
export function lineOf(item) {
  const place = placeOf(item), when = dayAgo(item.event_date);
  return `${cap(item.type)}${place ? ` at ${place}` : ""}${when ? `${place ? "," : ""} ${when}` : ""}`;
}
