import React, { useState, useMemo } from 'react';
import {
  Download,
  MapPin,
  PlugZap,
  PowerOff,
  Search,
  ArrowUpDown,
  ChevronRight,
  BatteryCharging,
  BatteryWarning,
  Battery,
  ShieldAlert,
} from 'lucide-react';
import type { Device } from '../types/iot';
import { typeInfo } from '../data/deviceTypes';
import { exportLiveSheetCsv, fmtN, SITE_CENTERS } from '../data/seedDevices';
import { DeviceIcon } from './DeviceIcon';

interface LiveDataSheetProps {
  devices: Device[];
  onToggleMains: (id: string) => void;
  onLocateOnMap: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onEmergencyAlert: (id: string) => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'err' | 'ok') => void;
  canControl: boolean;
}

type SortKey = 'name' | 'location' | 'batteryPct' | 'powerSource' | 'status';

export const LiveDataSheet: React.FC<LiveDataSheetProps> = ({
  devices,
  onToggleMains,
  onLocateOnMap,
  onOpenDetail,
  onEmergencyAlert,
  onToast,
  canControl,
}) => {
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [supplyFilter, setSupplyFilter] = useState<'all' | 'mains' | 'battery' | 'offline'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = devices.filter((d) => {
      if (
        q &&
        !d.name.toLowerCase().includes(q) &&
        !d.location.toLowerCase().includes(q) &&
        !typeInfo(d.type).label.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (siteFilter && d.location !== siteFilter) return false;
      if (supplyFilter !== 'all' && d.powerSource !== supplyFilter) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'batteryPct') cmp = a.batteryPct - b.batteryPct;
      else cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortAsc ? cmp : -cmp;
    });
  }, [devices, search, siteFilter, supplyFilter, sortKey, sortAsc]);

  const handleExportCsv = () => {
    const csv = exportLiveSheetCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kgp-live-iot-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Exported ${rows.length} live device rows to CSV.`, 'ok');
  };

  const mainsCount = devices.filter((d) => d.mainsAvailable).length;
  const batteryCount = devices.filter((d) => d.powerSource === 'battery').length;
  const avgBattery = devices.length
    ? Math.round(devices.reduce((s, d) => s + d.batteryPct, 0) / devices.length)
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Live telemetry, location &amp; power sheet
          </h2>
          <p className="text-xs text-slate-500">
            Synchronized tabular sheet of every device’s live GPS coordinates, mains power availability, operating supply, battery %, and sensor readings
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export live sheet (.csv)
          </button>
        </div>
      </div>

      {/* Compact Sheet Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[11px] font-medium text-slate-500">Mains power available</div>
          <div className="mt-1 text-xl font-semibold font-mono text-emerald-700 tabular-nums">
            {mainsCount} / {devices.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[11px] font-medium text-slate-500">Operating on battery supply</div>
          <div className="mt-1 text-xl font-semibold font-mono text-amber-700 tabular-nums">
            {batteryCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[11px] font-medium text-slate-500">Fleet average battery</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-900 tabular-nums">
            {avgBattery}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[11px] font-medium text-slate-500">Rows shown</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-900 tabular-nums">
            {rows.length}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter sheet by device, type, or location..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
          />
        </div>
        <select
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="">All locations</option>
          {Object.keys(SITE_CENTERS).map((site) => (
            <option key={site} value={site}>
              {site}
            </option>
          ))}
        </select>
        <select
          value={supplyFilter}
          onChange={(e) => setSupplyFilter(e.target.value as typeof supplyFilter)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
        >
          <option value="all">All power supplies</option>
          <option value="mains">Operating on Mains Power</option>
          <option value="battery">Operating on Battery Supply</option>
          <option value="offline">Offline / Depleted</option>
        </select>
      </div>

      {/* High-Density Spreadsheet Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                <th className="py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  >
                    Device <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('location')}
                    className="flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  >
                    Location &amp; Live GPS <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  >
                    Status <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Mains Power</th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('powerSource')}
                    className="flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  >
                    Operating On <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('batteryPct')}
                    className="flex items-center gap-1 cursor-pointer hover:text-slate-900"
                  >
                    Battery % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Individual Device Data</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Latest Power Notice</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    No matching devices in sheet.
                  </td>
                </tr>
              ) : (
                rows.map((d) => {
                  const t = typeInfo(d.type);
                  const pv = d.values[t.primary];
                  const dec = t.metrics.find((m) => m.k === t.primary)?.dec || 0;
                  const secondary = t.metrics.filter((m) => m.k !== t.primary).slice(0, 2);

                  return (
                    <tr key={d.id} className="hover:bg-slate-50/90 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {d.photo ? (
                            <img
                              src={d.photo}
                              alt={d.name}
                              className="w-7 h-7 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <span
                              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                              style={{ backgroundColor: `${t.color}18`, color: t.color }}
                            >
                              <DeviceIcon icon={t.icon} className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{d.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {t.label} · {d.vendor}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{d.placeName || d.location}</div>
                        <div className="text-[10px] text-slate-500">{d.location}</div>
                        <button
                          type="button"
                          onClick={() => onLocateOnMap(d.id)}
                          className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#1F5BD8] hover:underline tabular-nums cursor-pointer"
                          title="Pin on live map"
                        >
                          <MapPin className="w-3 h-3" />
                          {d.lat.toFixed(5)}, {d.lng.toFixed(5)}
                        </button>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              d.restartStatus === 'restarting' || d.restartStatus === 'booting'
                                ? 'bg-amber-50 text-amber-800'
                                : d.status === 'online'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {d.restartStatus === 'restarting'
                              ? 'Restarting'
                              : d.restartStatus === 'booting'
                                ? 'Booting'
                                : d.status === 'online'
                                  ? 'Online'
                                  : 'Offline'}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">{d.conn}</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
                          OTA: {d.otaStatus || 'idle'} · Reboots: {d.rebootCount ?? 0}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] font-semibold ${
                              d.mainsAvailable ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {d.mainsAvailable ? 'Available' : 'Unavailable'}
                          </span>
                          <button
                            type="button"
                            disabled={!canControl}
                            onClick={() => onToggleMains(d.id)}
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer disabled:opacity-40 ${
                              d.mainsAvailable
                                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                            title="Simulate power cut or restore mains"
                          >
                            {d.mainsAvailable ? (
                              <span className="inline-flex items-center gap-1">
                                <PowerOff className="w-2.5 h-2.5" /> Cut
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <PlugZap className="w-2.5 h-2.5" /> Restore
                              </span>
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {d.powerSource === 'mains' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                            <PlugZap className="w-3 h-3" /> Mains Power
                          </span>
                        ) : d.powerSource === 'battery' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Battery className="w-3 h-3" /> Battery Supply
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            Offline
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="w-32">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                              {d.mainsAvailable ? (
                                <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                              ) : d.batteryPct <= 25 ? (
                                <BatteryWarning className="w-3.5 h-3.5 text-red-600" />
                              ) : (
                                <Battery className="w-3.5 h-3.5 text-amber-600" />
                              )}
                              {Math.round(d.batteryPct)}%
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {d.batteryVoltage.toFixed(1)}V · {d.backupRuntimeMins}m
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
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
                      </td>

                      <td className="py-2.5 px-3 min-w-[210px]">
                        <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {t.primaryLabel}:{' '}
                          {typeof pv === 'number' ? fmtN(pv, dec) : pv ?? '—'}
                          {typeof pv === 'number' && t.primaryUnit ? ` ${t.primaryUnit}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                          {secondary
                            .map((m) => {
                              const val = d.values[m.k];
                              const formatted =
                                typeof val === 'number' ? fmtN(val, m.dec || 0) : val ?? '—';
                              return `${m.l}: ${formatted}${m.u ? ` ${m.u}` : ''}`;
                            })
                            .join(' · ')}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 max-w-[200px]">
                        <div className="text-[11px] text-slate-700 truncate" title={d.lastPowerEvent}>
                          {d.lastPowerEvent}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                          {d.lastPowerEventAt}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!canControl}
                            onClick={() => onEmergencyAlert(d.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-200 bg-red-50 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-40"
                            title="Dispatch WhatsApp / SMS / Email alert"
                          >
                            <ShieldAlert className="w-3 h-3" /> Alert
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(d.id)}
                            className="inline-flex items-center gap-0.5 font-semibold text-[#1F5BD8] hover:underline cursor-pointer"
                          >
                            View <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
