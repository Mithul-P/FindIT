import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import marker from "leaflet/dist/images/marker-icon.png";
import marker2x from "leaflet/dist/images/marker-icon-2x.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

// Leaflet looks for its marker images next to its stylesheet, which bundling moves.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: marker2x, iconUrl: marker, shadowUrl: shadow });

// Default map centre. Change DEFAULT_CENTER to your campus / city.
export const DEFAULT_CENTER = [12.9716, 79.9412];

function ClickToPin({ onPick }) {
  useMapEvents({
    click(e) {
      onPick && onPick([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
}

function Recenter({ pos }) {
  const map = useMap();
  useEffect(() => {
    if (pos) map.setView(pos, Math.max(map.getZoom(), 15));
  }, [pos?.[0], pos?.[1]]); // eslint-disable-line
  return null;
}

/**
 * pos:   [lat, lng] | null
 * onPick: (pos) => void   — when provided the map is editable (click to place pin)
 */
export default function LocationMap({ pos, onPick, height = 260 }) {
  return (
    <div className="map" style={{ height }}>
      <MapContainer center={pos || DEFAULT_CENTER} zoom={pos ? 16 : 14} style={{ height: "100%", width: "100%" }} scrollWheelZoom={!!onPick}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {pos && <Marker position={pos} />}
        {onPick && <ClickToPin onPick={onPick} />}
        <Recenter pos={pos} />
      </MapContainer>
    </div>
  );
}
