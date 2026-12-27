import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { RankedHospital } from '../types';

interface HospitalMapProps {
  hospitals: RankedHospital[];
  userLocation?: { lat: number; lng: number } | null;
  selectedHospitalId?: string | null;
  onSelectHospital?: (hospitalId: string) => void;
  heightClass?: string;
}

export function HospitalMap({
  hospitals,
  userLocation,
  selectedHospitalId,
  onSelectHospital,
  heightClass = 'h-[460px]',
}: HospitalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const defaultCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : hospitals.length > 0
      ? [hospitals[0].latitude, hospitals[0].longitude]
      : [12.9716, 77.5946];

    const map = L.map(el, {
      center: defaultCenter,
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    if (userLocation) {
      boundsPoints.push([userLocation.lat, userLocation.lng]);
      const userMarker = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#14B8A6',
        fillOpacity: 1,
      }).bindPopup('<strong>Your Location</strong>');
      group.addLayer(userMarker);
    }

    hospitals.forEach((h, idx) => {
      boundsPoints.push([h.latitude, h.longitude]);
      const isSelected = h.id === selectedHospitalId;

      const icon = L.divIcon({
        className: 'smartcare-map-pin',
        html: `<div style="
          display:flex;align-items:center;justify-content:center;
          width:${isSelected ? 34 : 28}px;height:${isSelected ? 34 : 28}px;
          border-radius:9999px;
          background:${isSelected ? '#14B8A6' : '#1769AA'};
          color:#ffffff;font-weight:700;font-size:12px;
          border:2.5px solid #ffffff;
          box-shadow:0 4px 10px rgba(23,43,77,0.28);
        ">${idx + 1}</div>`,
        iconSize: [isSelected ? 34 : 28, isSelected ? 34 : 28],
        iconAnchor: [isSelected ? 17 : 14, isSelected ? 17 : 14],
      });

      const marker = L.marker([h.latitude, h.longitude], { icon });
      const distText = h.distanceKm !== null ? `${h.distanceKm} km away` : h.city;
      const safeName = h.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeAddr = h.address.replace(/</g, '&lt;').replace(/>/g, '&gt;');

      marker.bindPopup(
        `<div style="min-width:190px;font-family:DM Sans,sans-serif;">
          <div style="font-weight:700;color:#172B4D;margin-bottom:2px;">${safeName}</div>
          <div style="font-size:12px;color:#4A5D7A;margin-bottom:6px;">${safeAddr} · ${distText}</div>
          <div style="font-size:12px;color:#1769AA;font-weight:600;">Match Score: ${h.recommendationScore}/100</div>
        </div>`
      );

      marker.on('click', () => {
        onSelectHospital?.(h.id);
      });

      group.addLayer(marker);
      if (isSelected) {
        marker.openPopup();
      }
    });

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [42, 42], maxZoom: 14 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13);
    }
  }, [hospitals, userLocation, selectedHospitalId, onSelectHospital]);

  return (
    <div
      data-testid="hospital-leaflet-map"
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 relative`}
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
}
