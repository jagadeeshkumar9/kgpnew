import React, { useState, useMemo } from 'react';
import {
  MapPin,
  Table2,
  PlugZap,
  Battery,
  BatteryCharging,
  BatteryWarning,
  PowerOff,
  AlertTriangle,
  ChevronRight,
  Bell,
  Search,
  BarChart3,
  ShieldAlert,
} from 'lucide-react';
import type { Device, PowerNotification } from '../types/iot';
import { typeInfo } from '../data/deviceTypes';
import { deviceHasAlert, fmtN } from '../data/seedDevices';
import { DeviceIcon } from './DeviceIcon';

interface OverviewViewProps {
  devices: Device[];
  notifications: PowerNotification[];
  userName: string;
  simMode: boolean;
  mqttConnected: boolean;
  canControl: boolean;
  onNavigate: (view: 'map' | 'sheet' | 'notifications' | 'emergency' | 'analytics' | 'devices') => void;
  onOpenDetail: (id: string) => void;
  onLocateOnMap: (id: string) => void;
  onToggleMains: (id: string) => void;
  onEmergencyAlert: (id: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  devices,
  notifications,
  userName,
  simMode,
  mqttConnected,
  canControl,
  onNavigate,
  onOpenDetail,
  onLocateOnMap,
  onToggleMains,
  onEmergencyAlert,
}) => {
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [supplyFilter, setSupplyFilter] = useState('');
  const [connFilter, setConnFilter] = useState('');
  const [locFilter, setLocFilter] = useState('');
  const [alertOnly, setAlertOnly] = useState('');

  const onlineCount = devices.filter((d) => d.status === 'online').length;
  const mainsCount = devices.filter((d) => d.powerSource === 'mains').length;
  const batteryCount = devices.filter((d) => d.powerSource === 'battery').length;
  const alertCount = devices.filter(deviceHasAlert).length;
  const sitesCount = new Set(devices.map((d) => d.location)).size;
  const onlinePct = devices.length ? Math.round((onlineCount * 100) / devices.length) : 0;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const unreadAlerts = notifications.filter((n) => !n.read);
  const latestAlert = unreadAlerts[0] || notifications[0];

  const typeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    devices.forEach((d) => {
      map[d.type] = (map[d.type] || 0) + 1;
    });
    return map;
  }, [devices]);

  const locations = useMemo(() => [...new Set(devices.map((d) => d.location))], [devices]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q) && !d.location.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter && d.status !== statusFilter) return false;
      if (supplyFilter && d.powerSource !== supplyFilter) return false;
      if (connFilter && d.conn !== connFilter) return false;
      if (locFilter && d.location !== locFilter) return false;
      if (typeFilter && d.type !== typeFilter) return false;
      if (alertOnly && !deviceHasAlert(d)) return false;
      return true;
    });
  }, [devices, search, statusFilter, supplyFilter, connFilter, locFilter, typeFilter, alertOnly]);

  return (
    <div className="space-y-5">
      {/* Executive Fleet Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0C1524] via-[#13213A] to-[#1A2F54] text-white p-6 border border-slate-800">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="text-xs text-blue-200/90 font-medium flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>
                {simMode ? 'Simulation mode' : mqttConnected ? 'MQTT connected' : 'MQTT disconnected'}
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                {new Date().toLocaleString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">
              {greeting}, {userName}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
              <strong className="text-white tabular-nums">
                {onlineCount} of {devices.length}
              </strong>{' '}
              devices are reporting across <strong className="text-white">{sitesCount} sites</strong>.{' '}
              <strong className="text-emerald-300 tabular-nums">{mainsCount}</strong> on mains power,{' '}
              <strong className="text-amber-300 tabular-nums">{batteryCount}</strong> running on
              automatic battery supply.
              {alertCount > 0 && (
                <span className="text-amber-300">
                  {' '}
                  {alertCount} device{alertCount === 1 ? ' needs' : 's need'} attention.
                </span>
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition"
              >
                <MapPin className="w-3.5 h-3.5" /> Open live map
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sheet')}
                className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition"
              >
                <Table2 className="w-3.5 h-3.5" /> Open live data sheet
              </button>
              <button
                type="button"
                onClick={() => onNavigate('emergency')}
                className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300" /> WhatsApp / SMS / Mail
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition"
              >
                <BarChart3 className="w-3.5 h-3.5" /> Analytics
              </button>
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0 bg-white/5 border border-white/10 rounded-xl px-5 py-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="10"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="10"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={`${onlinePct} 100`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-semibold font-mono tabular-nums">{onlinePct}%</span>
                <span className="text-[10px] text-slate-300 uppercase">Online</span>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs">
              <div>
                <dt className="text-slate-400 text-[11px]">Sites</dt>
                <dd className="font-mono font-semibold text-base tabular-nums">{sitesCount}</dd>
              </div>
              <div>
                <dt className="text-slate-400 text-[11px]">On Battery</dt>
                <dd className="font-mono font-semibold text-base text-amber-300 tabular-nums">
                  {batteryCount}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400 text-[11px]">Types</dt>
                <dd className="font-mono font-semibold text-base tabular-nums">
                  {Object.keys(typeCounts).length}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400 text-[11px]">Alerts</dt>
                <dd className="font-mono font-semibold text-base text-amber-300 tabular-nums">
                  {alertCount}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Live Power & Battery Portal Alert Banner */}
      {latestAlert && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            batteryCount > 0 || unreadAlerts.length > 0
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Bell className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-amber-700" />
            <div className="min-w-0 text-xs">
              <span className="font-semibold">
                Power &amp; Battery Portal Notification ({unreadAlerts.length} unread):
              </span>{' '}
              <span className="text-slate-800">{latestAlert.message}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100 shrink-0 cursor-pointer"
          >
            View all power alerts
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500 font-medium">Total devices</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {devices.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{sitesCount} active sites</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500 font-medium">Online</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-emerald-700 tabular-nums">
            {onlineCount} / {devices.length}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">Reporting telemetry</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500 font-medium">Mains powered</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-[#1F5BD8] tabular-nums">
            {mainsCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">AC grid supply available</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500 font-medium">On battery backup</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono text-amber-700 tabular-nums">
            {batteryCount}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Operating without mains</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 col-span-2 md:col-span-1">
          <div className="text-xs text-slate-500 font-medium">Needs attention</div>
          <div
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              alertCount > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {alertCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {alertCount > 0 ? 'Threshold or low battery' : 'All metrics nominal'}
          </div>
        </div>
      </div>

      {/* Device Type Filter Strip */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Device types</h3>
            <p className="text-xs text-slate-500">
              Filter by category, power supply, location, or alert status
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition ${
              typeFilter === ''
                ? 'bg-[#0C1524] text-white border-[#0C1524]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All types <span className="font-mono ml-1 opacity-75">{devices.length}</span>
          </button>
          {Object.entries(typeCounts).map(([tKey, count]) => {
            const t = typeInfo(tKey);
            return (
              <button
                key={tKey}
                type="button"
                onClick={() => setTypeFilter(typeFilter === tKey ? '' : tKey)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition ${
                  typeFilter === tKey
                    ? 'bg-[#1F5BD8] text-white border-[#1F5BD8]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <DeviceIcon icon={t.icon} className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                <span className="font-mono text-[11px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by device name or location..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
          />
        </div>
        <select
          value={supplyFilter}
          onChange={(e) => setSupplyFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="">All power supplies</option>
          <option value="mains">Mains power</option>
          <option value="battery">Battery supply</option>
          <option value="offline">Offline</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="">All statuses</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
        </select>
        <select
          value={locFilter}
          onChange={(e) => setLocFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="">All locations</option>
          {locations.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select
          value={alertOnly || connFilter}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'alert') {
              setAlertOnly('alert');
              setConnFilter('');
            } else if (val === 'WiFi' || val === 'LTE') {
              setConnFilter(val);
              setAlertOnly('');
            } else {
              setAlertOnly('');
              setConnFilter('');
            }
          }}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="">All conditions &amp; nets</option>
          <option value="alert">Needs attention</option>
          <option value="WiFi">Wi-Fi only</option>
          <option value="LTE">LTE only</option>
        </select>
      </div>

      {/* Device Cards Grid */}
      {filteredDevices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No devices match your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDevices.map((d) => {
            const t = typeInfo(d.type);
            const pv = d.values[t.primary];
            const dec = t.metrics.find((m) => m.k === t.primary)?.dec || 0;
            const others = t.metrics.filter((m) => m.k !== t.primary).slice(0, 4);
            const hasAlert = deviceHasAlert(d);

            return (
              <div
                key={d.id}
                onClick={() => onOpenDetail(d.id)}
                className="bg-white border border-slate-200 rounded-xl p-4 hover:border-[#1F5BD8]/60 transition cursor-pointer flex flex-col justify-between gap-3"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {d.photo ? (
                        <img
                          src={d.photo}
                          alt={d.name}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${t.color}18`, color: t.color }}
                        >
                          <DeviceIcon icon={t.icon} className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {d.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {d.placeName || d.location} · {d.location} · {t.label}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          d.restartStatus === 'restarting' || d.restartStatus === 'booting'
                            ? 'bg-amber-50 text-amber-800'
                            : d.status === 'online'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {d.restartStatus === 'restarting'
                          ? 'Restarting...'
                          : d.restartStatus === 'booting'
                            ? 'Booting...'
                            : d.status === 'online'
                              ? 'Online'
                              : 'Offline'}
                      </span>
                      {(d.otaStatus === 'uploading' ||
                        d.otaStatus === 'verifying' ||
                        d.otaStatus === 'restarting') && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#1F5BD8]">
                          OTA {d.otaStatus}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Primary Metric & Alert */}
                  <div className="mt-3 flex items-baseline justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <div className="text-[11px] text-slate-500">{t.primaryLabel}</div>
                      <div className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
                        {typeof pv === 'number' ? fmtN(pv, dec) : pv ?? '—'}
                        {typeof pv === 'number' && t.primaryUnit && (
                          <span className="text-xs font-normal text-slate-500 ml-1">
                            {t.primaryUnit}
                          </span>
                        )}
                      </div>
                    </div>
                    {hasAlert ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                        <AlertTriangle className="w-3 h-3" /> Attention
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500">
                        {d.power === 'on' ? 'Active' : 'Standby'}
                      </span>
                    )}
                  </div>

                  {/* Mains Power Availability + Battery % Bar */}
                  <div
                    className={`mt-2.5 rounded-lg p-2.5 border ${
                      d.powerSource === 'battery'
                        ? 'bg-amber-50/80 border-amber-200'
                        : d.powerSource === 'offline'
                          ? 'bg-red-50/80 border-red-200'
                          : 'bg-slate-50 border-slate-200/80'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold flex items-center gap-1.5">
                        {d.powerSource === 'mains' ? (
                          <>
                            <PlugZap className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-800">Mains Power Available</span>
                          </>
                        ) : d.powerSource === 'battery' ? (
                          <>
                            <Battery className="w-3.5 h-3.5 text-amber-700" />
                            <span className="text-amber-900">
                              No Mains · Operating on Battery
                            </span>
                          </>
                        ) : (
                          <>
                            <PowerOff className="w-3.5 h-3.5 text-red-600" />
                            <span className="text-red-800">No Power · Offline</span>
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={!canControl}
                        onClick={() => onToggleMains(d.id)}
                        className="text-[10px] font-semibold underline text-slate-700 hover:text-[#1F5BD8] cursor-pointer disabled:opacity-40"
                      >
                        {d.mainsAvailable ? 'Test power cut' : 'Restore mains'}
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        {d.mainsAvailable ? (
                          <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                        ) : d.batteryPct <= 25 ? (
                          <BatteryWarning className="w-3.5 h-3.5 text-red-600" />
                        ) : (
                          <Battery className="w-3.5 h-3.5 text-amber-600" />
                        )}
                        Battery {Math.round(d.batteryPct)}%
                      </span>
                      <span className="text-slate-500">
                        {d.batteryVoltage.toFixed(1)}V · ~{d.backupRuntimeMins}m
                      </span>
                    </div>
                    <div className="mt-1 w-full h-1.5 bg-slate-200/90 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          d.batteryPct <= 20
                            ? 'bg-red-600'
                            : d.powerSource === 'battery'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, d.batteryPct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Secondary Individual Readings */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {others.map((m) => {
                      const val = d.values[m.k];
                      return (
                        <div key={m.k} className="bg-slate-50/70 rounded px-2 py-1.5">
                          <div className="text-[10px] text-slate-500 truncate">{m.l}</div>
                          <div className="font-mono text-xs font-medium text-slate-900 tabular-nums truncate">
                            {typeof val === 'number' ? fmtN(val, m.dec || 0) : val ?? '—'}
                            {m.u ? ` ${m.u}` : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Card Footer */}
                <div
                  className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onLocateOnMap(d.id)}
                    className="inline-flex items-center gap-1 font-mono text-slate-600 hover:text-[#1F5BD8] tabular-nums cursor-pointer"
                  >
                    <MapPin className="w-3 h-3 text-[#1F5BD8]" />
                    {d.lat.toFixed(4)}, {d.lng.toFixed(4)}
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!canControl}
                      onClick={() => onEmergencyAlert(d.id)}
                      className="inline-flex items-center gap-1 text-red-600 hover:text-red-700 font-semibold cursor-pointer disabled:opacity-40"
                      title="Send WhatsApp, SMS, or Email emergency alert"
                    >
                      <ShieldAlert className="w-3 h-3" /> Alert
                    </button>
                    <span className="font-mono text-slate-400">{d.conn}</span>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(d.id)}
                      className="font-semibold text-[#1F5BD8] inline-flex items-center gap-0.5 cursor-pointer hover:underline"
                    >
                      Details <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
