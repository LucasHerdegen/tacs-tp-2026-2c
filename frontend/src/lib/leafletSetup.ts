import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

type LeafletIconDefaultPrototype = L.Icon.Default & {
  _getIconUrl?: (name: string) => string;
};

let initialized = false;

export function ensureLeafletIcons() {
  if (initialized) return;
  initialized = true;

  delete (L.Icon.Default.prototype as LeafletIconDefaultPrototype)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  });
}
