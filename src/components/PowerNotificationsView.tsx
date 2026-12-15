import React, { useState, useMemo } from 'react';
import {
  Bell,
  BatteryCharging,
  BatteryWarning,
  Battery,
  PlugZap,
  PowerOff,
  CheckCheck,
  Trash2,
  MapPin,
  ChevronRight,
} from 'lucide-react';
import type { Device, PowerNotification } from '../types/iot';
import { SITE_CENTERS } from '../data/seedDevices';

interface PowerNotificationsViewProps {
  devices: Device[];
  notifications: PowerNotification[];
  canControl: boolean;
  onToggleMains: (deviceId: string) => void;
  onToggleSiteMains: (site: string, available: boolean) => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearNotifications: () => void;
  onOpenDetail: (deviceId: string) => void;
  onLocateOnMap: (deviceId: string) => void;
}

export const PowerNotificationsView: React.FC<PowerNotificationsViewProps> = ({
  devices,
  notifications,
  canControl,
  onToggleMains,
  onToggleSiteMains,
  onMarkAllRead,
  onMarkRead,
  onClearNotifications,
  onOpenDetail,
  onLocateOnMap,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'outage' | 'battery' | 'restored'>('all');

  const mainsCount = devices.filter((d) => d.mainsAvailable).length;
  const batteryOperating = devices.filter((d) => d.powerSource === 'battery').length;
  const lowBattery = devices.filter((d) => d.batteryPct <= 25).length;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredNotifs = useMemo(() => {
    return notifications.filter((n) => {
      if (filterKind === 'outage') return n.kind === 'mains_lost' || n.kind === 'battery_depleted';
      if (filterKind === 'battery') {
        return n.kind === 'battery_low' || n.kind === 'battery_critical' || n.kind === 'battery_depleted';
      }
      if (filterKind === 'restored') return n.kind === 'mains_restored';
      return true;
    });
  }, [notifications, filterKind]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Power availability &amp; battery notifications
          </h2>
          <p className="text-xs text-slate-500">
            Every device automatically switches to battery supply when mains power is unavailable and posts real-time alerts to this portal
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            disabled={unreadCount === 0}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <CheckCheck className="w-3.5 h-3.5 text-emerald-600" /> Mark all read ({unreadCount})
          </button>
          <button
            type="button"
            onClick={onClearNotifications}
            disabled={notifications.length === 0}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5 text-slate-500" /> Clear log
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <PlugZap className="w-4 h-4 text-emerald-600" /> Mains available
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-emerald-700 tabular-nums">
            {mainsCount} / {devices.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <Battery className="w-4 h-4 text-amber-600" /> On battery supply
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-amber-700 tabular-nums">
            {batteryOperating}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <BatteryWarning className="w-4 h-4 text-red-600" /> Low / critical battery (≤25%)
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-red-600 tabular-nums">
            {lowBattery}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <Bell className="w-4 h-4 text-[#1F5BD8]" /> Unread power alerts
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {unreadCount}
          </div>
        </div>
      </div>

      {/* Site Grid Power Simulator */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Site grid power availability simulator
            </h3>
            <p className="text-xs text-slate-500">
              Simulate a site power outage or restore mains power to verify automatic battery failover and live notifications
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canControl}
              onClick={() => onToggleSiteMains('ALL', false)}
              className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-40"
            >
              Cut all sites
            </button>
            <button
              type="button"
              disabled={!canControl}
              onClick={() => onToggleSiteMains('ALL', true)}
              className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer disabled:opacity-40"
            >
              Restore all sites
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {Object.keys(SITE_CENTERS).map((site) => {
            const siteDevs = devices.filter((d) => d.location === site);
            const mainsOn = siteDevs.filter((d) => d.mainsAvailable).length;
            const onBattery = siteDevs.filter((d) => d.powerSource === 'battery').length;
            const avgBat = siteDevs.length
              ? Math.round(siteDevs.reduce((s, d) => s + d.batteryPct, 0) / siteDevs.length)
              : 0;
            const anyOutage = onBattery > 0 || mainsOn < siteDevs.length;

            return (
              <div
                key={site}
                className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900">{site}</span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        anyOutage
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {anyOutage ? `${onBattery} on Battery` : 'Grid Normal'}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
                    Mains: {mainsOn}/{siteDevs.length} · Avg Bat: {avgBat}%
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canControl}
                    onClick={() => onToggleSiteMains(site, false)}
                    className="flex-1 px-2 py-1 rounded border border-amber-300 bg-white text-[11px] font-semibold text-amber-800 hover:bg-amber-50 cursor-pointer disabled:opacity-40"
                  >
                    Cut power
                  </button>
                  <button
                    type="button"
                    disabled={!canControl}
                    onClick={() => onToggleSiteMains(site, true)}
                    className="flex-1 px-2 py-1 rounded border border-emerald-300 bg-white text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer disabled:opacity-40"
                  >
                    Restore
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Two-Column: Live Power Notifications + Devices on Battery */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-4">
        {/* Notifications Stream */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Live power &amp; battery notifications
            </span>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
              {(
                [
                  ['all', 'All'],
                  ['outage', 'No power'],
                  ['battery', 'Low battery'],
                  ['restored', 'Restored'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterKind(k)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition ${
                    filterKind === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
            {filteredNotifs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No power or battery notifications in this category yet.
              </div>
            ) : (
              filteredNotifs.map((n) => {
                const isAlert =
                  n.kind === 'mains_lost' ||
                  n.kind === 'battery_low' ||
                  n.kind === 'battery_critical' ||
                  n.kind === 'battery_depleted';
                return (
                  <div
                    key={n.id}
                    onClick={() => onMarkRead(n.id)}
                    className={`p-3.5 flex items-start justify-between gap-3 transition cursor-pointer hover:bg-slate-50 ${
                      !n.read ? 'bg-amber-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          n.kind === 'mains_restored'
                            ? 'bg-emerald-100 text-emerald-700'
                            : n.kind === 'battery_critical' || n.kind === 'battery_depleted'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {n.kind === 'mains_restored' ? (
                          <BatteryCharging className="w-4 h-4" />
                        ) : n.kind === 'battery_critical' || n.kind === 'battery_depleted' ? (
                          <BatteryWarning className="w-4 h-4" />
                        ) : (
                          <PowerOff className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {n.deviceName}
                          </span>
                          <span className="text-[11px] text-slate-500">{n.location}</span>
                          {!n.read && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#1F5BD8] text-white">
                              NEW
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{n.message}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-500 tabular-nums">
                          <span>{n.timestamp}</span>
                          <span
                            className={
                              isAlert ? 'text-amber-800 font-semibold' : 'text-emerald-700 font-semibold'
                            }
                          >
                            {n.powerSource === 'mains'
                              ? 'Mains Supply'
                              : n.powerSource === 'battery'
                                ? 'Battery Supply'
                                : 'Offline'}
                          </span>
                          <span>Battery: {Math.round(n.batteryPct)}%</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onLocateOnMap(n.deviceId);
                        }}
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-white cursor-pointer"
                        title="Locate on map"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDetail(n.deviceId);
                        }}
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-white cursor-pointer"
                        title="Open device details"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Devices Currently Without Mains Power */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">
              Devices running on battery / outage
            </span>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {devices.filter((d) => !d.mainsAvailable).length} devices
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
            {devices.filter((d) => !d.mainsAvailable).length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                All devices currently have mains grid power available.
              </div>
            ) : (
              devices
                .filter((d) => !d.mainsAvailable)
                .map((d) => (
                  <div key={d.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onOpenDetail(d.id)}
                          className="text-xs font-semibold text-slate-900 hover:text-[#1F5BD8] cursor-pointer text-left"
                        >
                          {d.name}
                        </button>
                        <div className="text-[11px] text-slate-500">
                          {d.location} · {d.lat.toFixed(4)}, {d.lng.toFixed(4)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canControl}
                        onClick={() => onToggleMains(d.id)}
                        className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-40"
                      >
                        Restore mains
                      </button>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                        <span className="text-amber-800 font-semibold">
                          {d.status === 'offline' ? 'Offline (Depleted)' : 'Operating on Battery Supply'}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {Math.round(d.batteryPct)}% (~{d.backupRuntimeMins}m)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            d.batteryPct <= 20 ? 'bg-red-600' : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.max(0, Math.min(100, d.batteryPct))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
