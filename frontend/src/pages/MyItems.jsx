import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useTitle } from "../lib/ui";
import { Problem, Tile, TilesLoading } from "../components/Items";

export default function MyItems() {
  useTitle("Your posts");
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => { setErr(""); api.myItems().then(setItems).catch((e) => setErr(e.message)); }, []);
  useEffect(load, [load]);
  return (
    <div className="page">
      <div className="head"><h1 tabIndex={-1}>Your posts</h1><Link className="btn small" to="/post">Post an item</Link></div>
      {err && <Problem text={err} onRetry={load} />}
      {items?.length === 0 && <p className="calm">You haven’t posted anything yet.</p>}
      <div className="tiles">{items ? items.map((i) => <Tile key={i.id} item={i} />) : !err && <TilesLoading />}</div>
    </div>
  );
}
