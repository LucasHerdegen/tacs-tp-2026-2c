import React, { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { ExternalLink, MapPin } from 'lucide-react';
import { ensureLeafletIcons } from '../../../lib/leafletSetup';

ensureLeafletIcons();

const RecenterMap: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lng], 15);
  }, [lat, lng, map]);

  return null;
};

interface ActivityLocationMapProps {
  ciudad: string;
  latitud: number;
  longitud: number;
}

export const ActivityLocationMap: React.FC<ActivityLocationMapProps> = ({
  ciudad,
  latitud,
  longitud,
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <MapPin className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
          <span>Mapa de ubicación</span>
        </span>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
        >
          <span>Abrir en Google Maps</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>

      <div className="h-56 sm:h-64 w-full rounded-xl overflow-hidden border border-slate-200 relative z-0 isolate shadow-2xs">
        <MapContainer
          center={[latitud, longitud]}
          zoom={15}
          scrollWheelZoom={false}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
          />
          <RecenterMap lat={latitud} lng={longitud} />
          <Marker position={[latitud, longitud]}>
            <Popup>{ciudad}</Popup>
          </Marker>
        </MapContainer>
      </div>
    </div>
  );
};
