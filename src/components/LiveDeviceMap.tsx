import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Battery,
  BatteryCharging,
  MapPin,
  PlugZap,
  PowerOff,
  Search,
  Navigation,
  ChevronRight,
  Table2,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';
import type { Device } from '../types/iot';
import { DEVICE_TYPES, typeInfo } from '../data/deviceTypes';
import { SITE_CENTERS, fmtN } from '../data/seedDevices';
import { DeviceIcon } from './DeviceIcon';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

interface CameraControllerProps {
  center: { lat: number; lng: number };
  zoom: number;
  triggerKey: string;
}

const CameraController: React.FC<CameraControllerProps> = ({ center, zoom, triggerKey }) => {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(zoom);
  }, [map, center.lat, center.lng, zoom, triggerKey]);
  return null;
};

interface DeviceMarkerProps {
  device: Device;
  selected: boolean;
  onSelect: (id: string) => void;
  onCloseInfo: () => void;
  onToggleMains: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onEmergencyAlert: (id: string) => void;
  canControl: boolean;
}

const DeviceMarkerItem: React.FC<DeviceMarkerProps> = ({
  device,
  selected,
  onSelect,
  onCloseInfo,
  onToggleMains,
  onOpenDetail,
  onEmergencyAlert,
  canControl,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const t = typeInfo(device.type);
  const pv = device.values[t.primary];
  const dec = t.metrics.find((m) => m.k === t.primary)?.dec || 0;

  const badgeColors =
    device.status === 'offline' || device.powerSource === 'offline'
      ? { bg: '#DC2626', border: '#991B1B', text: '#FFFFFF', ring: 'rgba(220,38,38,0.28)' }
      : device.powerSource === 'battery'
        ? { bg: '#D97706', border: '#92400E', text: '#FFFFFF', ring: 'rgba(217,119,6,0.28)' }
        : { bg: '#1F5BD8', border: '#143D99', text: '#FFFFFF', ring: 'rgba(31,91,216,0.25)' };

  const secondaryMetrics = t.metrics.filter((m) => m.k !== t.primary).slice(0, 3);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: device.lat, lng: device.lng }}
        onClick={() => onSelect(device.id)}
        title={`${device.name} · ${Math.round(device.batteryPct)}%`}
        zIndex={selected ? 50 : device.powerSource === 'battery' ? 20 : 10}
      >
        <div
          className="cursor-pointer select-none transition-transform hover:scale-110 flex flex-col items-center"
          style={{
            filter: selected ? 'drop-shadow(0 6px 12px rgba(15,23,42,0.35))' : 'drop-shadow(0 2px 6px rgba(15,23,42,0.25))',
          }}
        >
          <div
            className="flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold tracking-tight whitespace-nowrap"
            style={{
              backgroundColor: badgeColors.bg,
              borderColor: selected ? '#0F172A' : badgeColors.border,
              color: badgeColors.text,
              boxShadow: selected ? `0 0 0 4px ${badgeColors.ring}` : undefined,
            }}
          >
            <DeviceIcon icon={t.icon} className="w-3 h-3 shrink-0" />
            <span className="font-mono tabular-nums">
              {device.powerSource === 'battery' ? 'BAT' : device.powerSource === 'mains' ? 'AC' : 'OFF'}{' '}
              {Math.round(device.batteryPct)}%
            </span>
          </div>
          <div
            className="w-2 h-2 rotate-45 -mt-1 border-r border-b"
            style={{
              backgroundColor: badgeColors.bg,
              borderColor: selected ? '#0F172A' : badgeColors.border,
            }}
          />
        </div>
      </AdvancedMarker>

      {selected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onCloseInfo} maxWidth={320}>
          <div className="p-1 text-slate-900 min-w-[250px] font-sans">
            {device.photo && (
              <div className="relative mb-2 rounded-lg overflow-hidden border border-slate-200">
                <img
                  src={device.photo}
                  alt={device.name}
                  className="w-full h-24 object-cover"
                />
                <div className="absolute bottom-0 inset-x-0 bg-slate-950/75 text-white px-2 py-1 text-[10px] font-mono tabular-nums truncate">
                  {device.lat.toFixed(5)}, {device.lng.toFixed(5)} · {device.placeName || device.location}
                </div>
              </div>
            )}
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{device.name}</div>
                <div className="text-[11px] text-slate-500">
                  {device.placeName || device.location} · {t.label}
                </div>
              </div>
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                  device.powerSource === 'mains'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : device.powerSource === 'battery'
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {device.powerSource === 'mains'
                  ? 'Mains Power'
                  : device.powerSource === 'battery'
                    ? 'Battery Supply'
                    : 'Offline'}
              </span>
            </div>

            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Restart / Health</span>
                <span className="font-mono text-[11px] font-semibold text-slate-800">
                  {device.restartStatus || 'running'} · #{device.rebootCount ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Live Coordinates</span>
                <span className="font-mono text-[11px] font-medium text-slate-800 tabular-nums">
                  {device.lat.toFixed(5)}, {device.lng.toFixed(5)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Mains Availability</span>
                <span
                  className={`font-semibold ${
                    device.mainsAvailable ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {device.mainsAvailable ? 'Power Available' : 'No Power (Outage)'}
                </span>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-500">Battery Supply</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {Math.round(device.batteryPct)}% ({device.batteryVoltage.toFixed(1)}V · ~{device.backupRuntimeMins}m)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      device.batteryPct <= 20
                        ? 'bg-red-600'
                        : device.powerSource === 'battery'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, device.batteryPct))}%` }}
                  />
                </div>
              </div>

              <div className="pt-1.5 border-t border-slate-100 grid grid-cols-2 gap-1.5">
                <div className="bg-slate-50 rounded p-1.5 border border-slate-200/70">
                  <div className="text-[10px] text-slate-500 truncate">{t.primaryLabel}</div>
                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {typeof pv === 'number' ? fmtN(pv, dec) : pv ?? '—'} {typeof pv === 'number' ? t.primaryUnit : ''}
                  </div>
                </div>
                {secondaryMetrics.slice(0, 1).map((m) => (
                  <div key={m.k} className="bg-slate-50 rounded p-1.5 border border-slate-200/70">
                    <div className="text-[10px] text-slate-500 truncate">{m.l}</div>
                    <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums truncate">
                      {typeof device.values[m.k] === 'number'
                        ? fmtN(device.values[m.k], m.dec || 0)
                        : device.values[m.k] ?? '—'}
                      {m.u ? ` ${m.u}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-slate-200 flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canControl}
                onClick={() => onToggleMains(device.id)}
                className={`flex-1 px-2 py-1.5 rounded text-[11px] font-semibold border transition cursor-pointer disabled:opacity-40 ${
                  device.mainsAvailable
                    ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                }`}
              >
                {device.mainsAvailable ? 'Cut Mains' : 'Restore Mains'}
              </button>
              <button
                type="button"
                disabled={!canControl}
                onClick={() => onEmergencyAlert(device.id)}
                className="px-2 py-1.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer flex items-center gap-1 disabled:opacity-40"
                title="Dispatch WhatsApp / SMS / Email Alert"
              >
                <ShieldAlert className="w-3 h-3" /> Alert
              </button>
              <button
                type="button"
                onClick={() => onOpenDetail(device.id)}
                className="px-2.5 py-1.5 rounded text-[11px] font-semibold bg-[#1F5BD8] text-white hover:bg-[#194BB6] cursor-pointer flex items-center gap-1"
              >
                Details <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

/* Fallback interactive coordinate grid map if Google Maps API fails or quota is reached */
const CoordinateGridFallback: React.FC<{
  devices: Device[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleMains: (id: string) => void;
  onOpenDetail: (id: string) => void;
  canControl: boolean;
}> = ({ devices, selectedId, onSelect, onToggleMains, onOpenDetail, canControl }) => {
  const lats = devices.map((d) => d.lat);
  const lngs = devices.map((d) => d.lng);
  const minLat = lats.length ? Math.min(...lats) - 0.03 : 16.4;
  const maxLat = lats.length ? Math.max(...lats) + 0.03 : 16.85;
  const minLng = lngs.length ? Math.min(...lngs) - 0.03 : 81.43;
  const maxLng = lngs.length ? Math.max(...lngs) + 0.03 : 81.77;
  const latSpan = maxLat - minLat || 0.1;
  const lngSpan = maxLng - minLng || 0.1;

  const selectedDevice = devices.find((d) => d.id === selectedId) || null;

  return (
    <div className="relative w-full h-[540px] bg-slate-900 rounded-xl overflow-hidden border border-slate-700 select-none">
      <svg className="absolute inset-0 w-full h-full opacity-25" aria-hidden="true">
        <defs>
          <pattern id="coordgrid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#60A5FA" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#coordgrid)" />
      </svg>

      {Object.entries(SITE_CENTERS).map(([site, coord]) => {
        const left = ((coord.lng - minLng) / lngSpan) * 100;
        const top = (1 - (coord.lat - minLat) / latSpan) * 100;
        return (
          <div
            key={site}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ left: `${left}%`, top: `${top}%` }}
          >
            <div className="w-28 h-28 rounded-full border border-blue-400/20 bg-blue-500/5 flex items-end justify-center pb-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-blue-300/60">
                {site}
              </span>
            </div>
          </div>
        );
      })}

      {devices.map((d) => {
        const left = ((d.lng - minLng) / lngSpan) * 100;
        const top = (1 - (d.lat - minLat) / latSpan) * 100;
        const t = typeInfo(d.type);
        const isSel = d.id === selectedId;
        const colorCls =
          d.powerSource === 'offline'
            ? 'bg-red-600 border-red-300 text-white'
            : d.powerSource === 'battery'
              ? 'bg-amber-600 border-amber-300 text-white'
              : 'bg-blue-600 border-blue-300 text-white';

        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onSelect(d.id)}
            style={{ left: `${left}%`, top: `${top}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded border text-[11px] font-mono font-semibold flex items-center gap-1 shadow-md transition cursor-pointer ${colorCls} ${
              isSel ? 'ring-4 ring-white/50 scale-110 z-30' : 'z-10 hover:scale-105'
            }`}
            title={`${d.name} (${d.lat.toFixed(4)}, ${d.lng.toFixed(4)})`}
          >
            <DeviceIcon icon={t.icon} className="w-3 h-3" />
            <span>{Math.round(d.batteryPct)}%</span>
          </button>
        );
      })}

      {selectedDevice && (
        <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 bg-white rounded-xl border border-slate-200 shadow-xl p-3.5 z-40">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900">{selectedDevice.name}</div>
              <div className="text-[11px] text-slate-500">
                {selectedDevice.location} · {selectedDevice.lat.toFixed(5)},{' '}
                {selectedDevice.lng.toFixed(5)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelect('')}
              className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span>
              Supply:{' '}
              <b className={selectedDevice.mainsAvailable ? 'text-emerald-700' : 'text-amber-700'}>
                {selectedDevice.powerSource === 'mains'
                  ? 'Mains Power'
                  : selectedDevice.powerSource === 'battery'
                    ? 'Battery Supply'
                    : 'Offline'}
              </b>
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {Math.round(selectedDevice.batteryPct)}%
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={!canControl}
              onClick={() => onToggleMains(selectedDevice.id)}
              className="flex-1 px-2.5 py-1.5 rounded text-xs font-semibold border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
            >
              {selectedDevice.mainsAvailable ? 'Cut Mains' : 'Restore Mains'}
            </button>
            <button
              type="button"
              onClick={() => onOpenDetail(selectedDevice.id)}
              className="px-3 py-1.5 rounded text-xs font-semibold bg-[#1F5BD8] text-white cursor-pointer"
            >
              Details
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface GoogleMapCanvasProps {
  devices: Device[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleMains: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onEmergencyAlert: (id: string) => void;
  canControl: boolean;
  camera: { center: { lat: number; lng: number }; zoom: number; triggerKey: string };
  quotaExceeded: boolean;
}

const GoogleMapCanvas: React.FC<GoogleMapCanvasProps> = ({
  devices,
  selectedId,
  onSelect,
  onToggleMains,
  onOpenDetail,
  onEmergencyAlert,
  canControl,
  camera,
  quotaExceeded,
}) => {
  const status = useApiLoadingStatus();

  if (
    quotaExceeded ||
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <CoordinateGridFallback
        devices={devices}
        selectedId={selectedId}
        onSelect={onSelect}
        onToggleMains={onToggleMains}
        onOpenDetail={onOpenDetail}
        canControl={canControl}
      />
    );
  }

  return (
    <div className="w-full h-[540px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={camera.center}
        defaultZoom={camera.zoom}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <CameraController
          center={camera.center}
          zoom={camera.zoom}
          triggerKey={camera.triggerKey}
        />
        {devices.map((device) => (
          <DeviceMarkerItem
            key={device.id}
            device={device}
            selected={selectedId === device.id}
            onSelect={onSelect}
            onCloseInfo={() => onSelect('')}
            onToggleMains={onToggleMains}
            onOpenDetail={onOpenDetail}
            onEmergencyAlert={onEmergencyAlert}
            canControl={canControl}
          />
        ))}
      </GoogleMap>
    </div>
  );
};

interface LiveDeviceMapProps {
  devices: Device[];
  focusDeviceId: string | null;
  onClearFocus: () => void;
  onToggleMains: (id: string) => void;
  onToggleSiteMains: (site: string, available: boolean) => void;
  onOpenDetail: (id: string) => void;
  onOpenSheet: () => void;
  onEmergencyAlert: (id: string) => void;
  canControl: boolean;
  quotaExceeded: boolean;
}

export const LiveDeviceMap: React.FC<LiveDeviceMapProps> = ({
  devices,
  focusDeviceId,
  onClearFocus,
  onToggleMains,
  onToggleSiteMains,
  onOpenDetail,
  onOpenSheet,
  onEmergencyAlert,
  canControl,
  quotaExceeded,
}) => {
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [powerFilter, setPowerFilter] = useState<'all' | 'mains' | 'battery' | 'offline'>('all');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focusDeviceId);
  const [camera, setCamera] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
    triggerKey: string;
  }>({
    center: { lat: 16.585, lng: 81.575 },
    zoom: 10,
    triggerKey: 'init',
  });

  useEffect(() => {
    if (!focusDeviceId) return;
    const found = devices.find((d) => d.id === focusDeviceId);
    if (found) {
      setSelectedId(found.id);
      setCamera({
        center: { lat: found.lat, lng: found.lng },
        zoom: 15,
        triggerKey: `focus_${found.id}_${Date.now()}`,
      });
    }
    onClearFocus();
  }, [focusDeviceId, devices, onClearFocus]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q) && !d.location.toLowerCase().includes(q)) {
        return false;
      }
      if (siteFilter && d.location !== siteFilter) return false;
      if (typeFilter && d.type !== typeFilter) return false;
      if (powerFilter !== 'all' && d.powerSource !== powerFilter) return false;
      return true;
    });
  }, [devices, search, siteFilter, typeFilter, powerFilter]);

  const handleFocusSite = useCallback((site: string) => {
    setSiteFilter(site);
    if (!site) {
      setCamera({
        center: { lat: 16.585, lng: 81.575 },
        zoom: 10,
        triggerKey: `all_${Date.now()}`,
      });
      return;
    }
    const c = SITE_CENTERS[site];
    if (c) {
      setCamera({
        center: { lat: c.lat, lng: c.lng },
        zoom: 14,
        triggerKey: `site_${site}_${Date.now()}`,
      });
    }
  }, []);

  const handleFocusDevice = useCallback((d: Device) => {
    setSelectedId(d.id);
    setCamera({
      center: { lat: d.lat, lng: d.lng },
      zoom: 15,
      triggerKey: `dev_${d.id}_${Date.now()}`,
    });
  }, []);

  const mainsCount = devices.filter((d) => d.powerSource === 'mains').length;
  const batteryCount = devices.filter((d) => d.powerSource === 'battery').length;
  const offlineCount = devices.filter((d) => d.powerSource === 'offline').length;
  const mobileTrackers = devices.filter((d) => d.isMobile);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Live fleet location map</h2>
          <p className="text-xs text-slate-500">
            Real-time coordinates, mains power availability, and automatic battery failover across all{' '}
            <span className="font-mono tabular-nums font-medium">{devices.length}</span> devices
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSheet}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Table2 className="w-3.5 h-3.5 text-[#1F5BD8]" /> Open live data sheet
          </button>
          {siteFilter && (
            <>
              <button
                type="button"
                disabled={!canControl}
                onClick={() => onToggleSiteMains(siteFilter, false)}
                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <PowerOff className="w-3.5 h-3.5" /> Cut {siteFilter} power
              </button>
              <button
                type="button"
                disabled={!canControl}
                onClick={() => onToggleSiteMains(siteFilter, true)}
                className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <PlugZap className="w-3.5 h-3.5" /> Restore {siteFilter} power
              </button>
            </>
          )}
        </div>
      </div>

      {/* Site Quick Focus + Power Legend */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleFocusSite('')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition ${
              siteFilter === ''
                ? 'bg-[#0C1524] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All sites ({devices.length})
          </button>
          {Object.keys(SITE_CENTERS).map((site) => {
            const siteDevs = devices.filter((d) => d.location === site);
            const onBat = siteDevs.filter((d) => d.powerSource === 'battery').length;
            return (
              <button
                key={site}
                type="button"
                onClick={() => handleFocusSite(site)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition flex items-center gap-1.5 ${
                  siteFilter === site
                    ? 'bg-[#1F5BD8] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>{site}</span>
                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                  {siteDevs.length}
                </span>
                {onBat > 0 && (
                  <span className="inline-block w-2 h-2 rounded-full bg-amber-400" title={`${onBat} on battery`} />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <button
            type="button"
            onClick={() => setPowerFilter(powerFilter === 'mains' ? 'all' : 'mains')}
            className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer ${
              powerFilter === 'mains' ? 'bg-blue-50 text-blue-800 font-semibold' : 'hover:bg-slate-50'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1F5BD8]" />
            <span>Mains Power</span>
            <span className="font-mono tabular-nums font-semibold">({mainsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setPowerFilter(powerFilter === 'battery' ? 'all' : 'battery')}
            className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer ${
              powerFilter === 'battery' ? 'bg-amber-50 text-amber-800 font-semibold' : 'hover:bg-slate-50'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" />
            <span>Battery Supply</span>
            <span className="font-mono tabular-nums font-semibold">({batteryCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setPowerFilter(powerFilter === 'offline' ? 'all' : 'offline')}
            className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer ${
              powerFilter === 'offline' ? 'bg-red-50 text-red-800 font-semibold' : 'hover:bg-slate-50'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" />
            <span>Offline</span>
            <span className="font-mono tabular-nums font-semibold">({offlineCount})</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search device or town..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="">All device types</option>
          {Object.entries(DEVICE_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <div className="flex items-center justify-between px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs">
          <span className="text-slate-500 flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-[#1F5BD8]" /> Live mobile trackers
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {mobileTrackers.length} active
          </span>
        </div>
      </div>

      {/* Map + Live Location Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
        <div>
          {MAPS_API_KEY ? (
            <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="IN">
              <GoogleMapCanvas
                devices={filteredDevices}
                selectedId={selectedId}
                onSelect={(id) => setSelectedId(id || null)}
                onToggleMains={onToggleMains}
                onOpenDetail={onOpenDetail}
                onEmergencyAlert={onEmergencyAlert}
                canControl={canControl}
                camera={camera}
                quotaExceeded={quotaExceeded}
              />
            </APIProvider>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Google Maps key is loading from environment secrets — showing interactive coordinate grid map.
                </span>
              </div>
              <CoordinateGridFallback
                devices={filteredDevices}
                selectedId={selectedId}
                onSelect={(id) => setSelectedId(id || null)}
                onToggleMains={onToggleMains}
                onOpenDetail={onOpenDetail}
                canControl={canControl}
              />
            </div>
          )}
        </div>

        {/* Live Coordinates & Battery List */}
        <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[540px]">
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">
              Live locations ({filteredDevices.length})
            </span>
            <span className="text-[11px] text-slate-500">Click to center pin</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredDevices.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No devices match your filters.
              </div>
            ) : (
              filteredDevices.map((d) => {
                const t = typeInfo(d.type);
                const isSel = selectedId === d.id;
                return (
                  <div
                    key={d.id}
                    onClick={() => handleFocusDevice(d)}
                    className={`px-3.5 py-2.5 cursor-pointer transition hover:bg-slate-50 ${
                      isSel ? 'bg-blue-50/70' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            d.powerSource === 'offline'
                              ? 'bg-red-600'
                              : d.powerSource === 'battery'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                          }`}
                        />
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {d.name}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                          d.powerSource === 'battery'
                            ? 'bg-amber-100 text-amber-800'
                            : d.powerSource === 'mains'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {d.powerSource === 'battery'
                          ? `BAT ${Math.round(d.batteryPct)}%`
                          : d.powerSource === 'mains'
                            ? `AC · ${Math.round(d.batteryPct)}%`
                            : 'OFF'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">
                        {d.placeName || d.location} · {t.label}
                      </span>
                      <span className="font-mono tabular-nums text-[10px] text-slate-600 shrink-0">
                        {d.lat.toFixed(4)}, {d.lng.toFixed(4)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* Mini Map embedded on Individual Device Detail Page */
const MiniMapInner: React.FC<{ device: Device }> = ({ device }) => {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="h-[240px] rounded-lg bg-slate-900 text-white flex flex-col items-center justify-center p-4 text-center">
        <MapPin className="w-6 h-6 text-blue-400 mb-1.5" />
        <div className="text-xs font-semibold">{device.location}</div>
        <div className="text-xs font-mono text-blue-300 tabular-nums mt-0.5">
          {device.lat.toFixed(6)}, {device.lng.toFixed(6)}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-[240px] rounded-lg overflow-hidden border border-slate-200">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        center={{ lat: device.lat, lng: device.lng }}
        zoom={15}
        gestureHandling="cooperative"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker position={{ lat: device.lat, lng: device.lng }} title={device.name}>
          <div
            className={`px-2 py-1 rounded-md border text-[11px] font-mono font-semibold text-white shadow-md flex items-center gap-1 ${
              device.powerSource === 'battery'
                ? 'bg-amber-600 border-amber-800'
                : device.powerSource === 'mains'
                  ? 'bg-[#1F5BD8] border-blue-900'
                  : 'bg-red-600 border-red-900'
            }`}
          >
            {device.powerSource === 'mains' ? (
              <BatteryCharging className="w-3 h-3" />
            ) : (
              <Battery className="w-3 h-3" />
            )}
            <span>{Math.round(device.batteryPct)}%</span>
          </div>
        </AdvancedMarker>
      </GoogleMap>
    </div>
  );
};

export const DeviceLocationMiniMap: React.FC<{ device: Device; quotaExceeded: boolean }> = ({
  device,
  quotaExceeded,
}) => {
  if (!MAPS_API_KEY || quotaExceeded) {
    return (
      <div className="h-[240px] rounded-lg bg-slate-900 text-white flex flex-col items-center justify-center p-4 text-center border border-slate-700">
        <MapPin className="w-6 h-6 text-blue-400 mb-1.5" />
        <div className="text-xs font-semibold">{device.location}</div>
        <div className="text-xs font-mono text-blue-300 tabular-nums mt-0.5">
          Lat {device.lat.toFixed(6)} · Lng {device.lng.toFixed(6)}
        </div>
      </div>
    );
  }
  return (
    <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="IN">
      <MiniMapInner device={device} />
    </APIProvider>
  );
};
