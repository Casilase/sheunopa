import L from 'leaflet'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import { useEffect } from 'react'

const icon = (emoji, size = 26) => L.divIcon({ html: `<span style="font-size:${size}px">${emoji}</span>`, className: 'emoji-pin', iconSize: [size, size], iconAnchor: [size / 2, size] })

function Fit({ points }) {
  const map = useMap()
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 15 })
    else if (points.length === 1) map.setView(points[0], 14)
  }, [JSON.stringify(points)]) // eslint-disable-line
  return null
}

/** markers: [{pos:[lat,lng], emoji, popup?, onClick?}]  line: [[lat,lng],[lat,lng]] */
export default function MapView({ markers = [], line, className = 'map-h', center = [-19.0, 30.0], zoom = 6, fit = true }) {
  const pts = markers.map((m) => m.pos).filter((p) => p && p[0] != null)
  return (
    <MapContainer center={center} zoom={zoom} className={className} scrollWheelZoom={false}>
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {markers.filter((m) => m.pos && m.pos[0] != null).map((m, i) => (
        <Marker key={i} position={m.pos} icon={icon(m.emoji)} eventHandlers={m.onClick ? { click: m.onClick } : {}}>
          {m.popup && <Popup>{m.popup}</Popup>}
        </Marker>
      ))}
      {line && <Polyline positions={line} pathOptions={{ color: '#0b7a35', dashArray: '6 6' }} />}
      {fit && <Fit points={pts} />}
    </MapContainer>
  )
}
