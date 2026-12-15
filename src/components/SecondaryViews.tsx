import React, { useState } from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Download,
  FileCode2,
  MapPin,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Server,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AuditLog,
  BackendStatsSummary,
  Device,
  MonthlyDeviceReport,
  UserAccount,
  UserRole,
} from '../types/iot';
import { DEVICE_TYPES, typeInfo } from '../data/deviceTypes';
import { deviceHasAlert, fmtN } from '../data/seedDevices';
import { DeviceIcon } from './DeviceIcon';
import { AreaSparkChart, DonutChart } from './TelemetryCharts';
import { OtaAndExtractorPanel } from './OtaAndExtractorPanel';

export function RestartStatusBadge({ device }: { device: Device }) {
  const rs = device.restartStatus || (device.status === 'online' ? 'running' : 'offline');
  const cls =
    rs === 'restarting' || rs === 'booting'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : rs === 'offline'
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
  const label =
    rs === 'restarting'
      ? 'Restarting...'
      : rs === 'booting'
        ? 'Booting...'
        : rs === 'offline'
          ? 'Offline'
          : 'Running';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${cls}`}>
      {label}
    </span>
  );
}

export function OtaStatusBadge({ device }: { device: Device }) {
  const st = device.otaStatus || 'idle';
  const cls =
    st === 'uploading' || st === 'verifying' || st === 'restarting'
      ? 'bg-blue-50 text-[#1F5BD8] border-blue-200'
      : st === 'updated'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : st === 'failed'
          ? 'bg-red-50 text-red-700 border-red-200'
          : 'bg-slate-50 text-slate-600 border-slate-200';
  const label =
    st === 'uploading'
      ? 'Uploading'
      : st === 'verifying'
        ? 'Verifying'
        : st === 'restarting'
          ? 'Restarting'
          : st === 'updated'
            ? 'Updated'
            : st === 'failed'
              ? 'Failed'
              : device.fw === device.latestFw
                ? 'Synced'
                : 'Ready';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${cls}`}>
      {label}
    </span>
  );
}

/* ======================== ALL DEVICES REGISTRY ======================== */
export const DevicesRegistryView: React.FC<{
  devices: Device[];
  canControl: boolean;
  onDownloadTemplate: () => void;
  onExportJson: () => void;
  onOpenImport: () => void;
  onRebootAll: () => void;
  onAddDevice: () => void;
  onRebootDevice: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onLocateOnMap: (id: string) => void;
}> = ({
  devices,
  canControl,
  onDownloadTemplate,
  onExportJson,
  onOpenImport,
  onRebootAll,
  onAddDevice,
  onRebootDevice,
  onOpenDetail,
  onLocateOnMap,
}) => (
  <div className="space-y-4">
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Device registry</h2>
        <p className="text-xs text-slate-500">
          Full hardware inventory with place identification, GPS photos, restart status, and battery backup state
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onDownloadTemplate}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
        >
          <FileCode2 className="w-3.5 h-3.5" /> Import template
        </button>
        <button
          type="button"
          onClick={onExportJson}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export JSON
        </button>
        <button
          type="button"
          onClick={onOpenImport}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" /> Import JSON
        </button>
        <button
          type="button"
          disabled={!canControl}
          onClick={onRebootAll}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Reboot all
        </button>
        <button
          type="button"
          onClick={onAddDevice}
          className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add device
        </button>
      </div>
    </div>

    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
              <th className="py-2.5 px-3">Device &amp; Photo</th>
              <th className="py-2.5 px-3">Type</th>
              <th className="py-2.5 px-3">Place &amp; GPS</th>
              <th className="py-2.5 px-3">Power &amp; Battery</th>
              <th className="py-2.5 px-3">Restart &amp; Status</th>
              <th className="py-2.5 px-3">Key reading</th>
              <th className="py-2.5 px-3">Firmware / OTA</th>
              <th className="py-2.5 px-3">Command</th>
              <th className="py-2.5 px-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {devices.map((d) => {
              const t = typeInfo(d.type);
              const pv = d.values[t.primary];
              const dec = t.metrics.find((m) => m.k === t.primary)?.dec || 0;
              return (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      {d.photo ? (
                        <img
                          src={d.photo}
                          alt={d.name}
                          className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <span
                          className="w-8 h-8 rounded border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-400"
                          title="No device photo attached yet"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <div>
                        <div>{d.name}</div>
                        <div className="text-[10px] font-normal text-slate-500">{d.vendor}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <DeviceIcon icon={t.icon} className="w-3.5 h-3.5 text-slate-500" />
                      {t.label}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-medium text-slate-900">{d.placeName || d.location}</div>
                    <div className="text-[10px] text-slate-500">{d.location}</div>
                    <button
                      type="button"
                      onClick={() => onLocateOnMap(d.id)}
                      className="text-[11px] font-mono text-[#1F5BD8] hover:underline inline-flex items-center gap-1 cursor-pointer tabular-nums"
                    >
                      <MapPin className="w-3 h-3" /> {d.lat.toFixed(4)}, {d.lng.toFixed(4)}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums">
                    <span
                      className={`text-[11px] font-semibold ${
                        d.powerSource === 'battery'
                          ? 'text-amber-700'
                          : d.powerSource === 'mains'
                            ? 'text-emerald-700'
                            : 'text-red-600'
                      }`}
                    >
                      {d.powerSource === 'mains'
                        ? 'Mains'
                        : d.powerSource === 'battery'
                          ? 'Battery'
                          : 'Offline'}{' '}
                      ({Math.round(d.batteryPct)}%)
                    </span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <RestartStatusBadge device={d} />
                      <span className="text-[11px] font-mono text-slate-500">{d.conn}</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
                      Reboots: {d.rebootCount ?? 0}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                    {typeof pv === 'number' ? fmtN(pv, dec) : pv ?? '—'}{' '}
                    {typeof pv === 'number' ? t.primaryUnit : ''}
                  </td>
                  <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                    <div>{d.fw || '—'}</div>
                    {d.fw && (
                      <div className="mt-0.5">
                        <OtaStatusBadge device={d} />
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      disabled={!canControl}
                      onClick={() => onRebootDevice(d.id)}
                      className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw className="w-3 h-3" /> Reboot
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(d.id)}
                      className="font-semibold text-[#1F5BD8] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      View <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

/* ======================== ANALYTICS VIEW ======================== */
export const AnalyticsView: React.FC<{
  devices: Device[];
  backendStats: BackendStatsSummary | null;
  onPushStatsToBackend: () => Promise<void>;
  onPublishMqttTest: () => Promise<void>;
}> = ({ devices, backendStats, onPushStatsToBackend, onPublishMqttTest }) => {
  const [selectedId, setSelectedId] = useState(devices[0]?.id || '');
  const [pushing, setPushing] = useState(false);
  const activeDevice = devices.find((d) => d.id === selectedId) || devices[0];
  const t = activeDevice ? typeInfo(activeDevice.type) : typeInfo('street_light');

  const onlineCount = devices.filter((d) => d.status === 'online').length;
  const batteryCount = devices.filter((d) => d.powerSource === 'battery').length;
  const alertCount = devices.filter(deviceHasAlert).length;
  const avgUptime = devices.length
    ? (devices.reduce((s, d) => s + d.uptime, 0) / devices.length).toFixed(1)
    : '0.0';

  const typeCounts: Record<string, number> = {};
  devices.forEach((d) => {
    typeCounts[d.type] = (typeCounts[d.type] || 0) + 1;
  });

  const typeSegments = Object.entries(typeCounts).map(([k, count]) => ({
    label: typeInfo(k).label,
    value: count,
    color: typeInfo(k).color,
  }));

  const powerSegments = [
    {
      label: 'Mains Power (AC)',
      value: devices.filter((d) => d.powerSource === 'mains').length,
      color: '#1F5BD8',
    },
    {
      label: 'Battery Supply',
      value: batteryCount,
      color: '#D97706',
    },
    {
      label: 'Offline',
      value: devices.filter((d) => d.powerSource === 'offline').length,
      color: '#DC2626',
    },
  ];

  const pv = activeDevice ? activeDevice.values[t.primary] : undefined;

  const handleManualPush = async () => {
    setPushing(true);
    try {
      await onPushStatsToBackend();
    } finally {
      setPushing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Fleet analytics &amp; backend telemetry push</h2>
          <p className="text-xs text-slate-500">
            Live telemetry trends, power backup mix, backend statistics store, and embedded MQTT broker activity
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pushing}
            onClick={handleManualPush}
            className="px-3 py-2 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Server className="w-3.5 h-3.5" />
            {pushing ? 'Pushing...' : 'Push Stats to Backend'}
          </button>
          <select
            value={activeDevice?.id || ''}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.location})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Backend Data Push + Embedded MQTT Server Monitor */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-blue-50 text-[#1F5BD8] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </span>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Backend Statistics Engine &amp; Built-in MQTT Broker ({backendStats?.mqtt.wsPath || '/mqtt'})
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Backend Pushes: {backendStats?.totalPushes ?? 0} · Last Push:{' '}
                {backendStats?.lastPushAt
                  ? new Date(backendStats.lastPushAt).toLocaleTimeString('en-IN')
                  : 'Syncing...'}{' '}
                · MQTT Clients: {backendStats?.mqtt.connectedClients ?? 0} · Messages In:{' '}
                {backendStats?.mqtt.messagesIn ?? 0}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                backendStats?.mqtt.running
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {backendStats?.mqtt.running ? 'MQTT Server Active' : 'Checking MQTT Server...'}
            </span>
            <button
              type="button"
              onClick={() => void onPublishMqttTest()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              Publish MQTT Test Frame
            </button>
          </div>
        </div>

        {backendStats && backendStats.mqtt.recentMessages.length > 0 && (
          <div className="border-t border-slate-100 pt-2.5">
            <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
              Recent Built-in MQTT Server Payloads
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {backendStats.mqtt.recentMessages.slice(0, 4).map((m) => (
                <div
                  key={m.id}
                  className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] font-mono"
                >
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-semibold text-[#1F5BD8] truncate">{m.topic}</span>
                    <span className="shrink-0 ml-2">{m.timestamp}</span>
                  </div>
                  <div className="text-slate-700 truncate mt-0.5">{m.payloadPreview}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500">Fleet uptime (avg)</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {avgUptime}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500">Devices online</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-emerald-700 tabular-nums">
            {onlineCount} / {devices.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500">On battery / alerts</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-amber-700 tabular-nums">
            {batteryCount} / {alertCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-xs text-slate-500">{t.primaryLabel}</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-900 tabular-nums truncate">
            {typeof pv === 'number' ? fmtN(pv, 1) : pv ?? '—'}{' '}
            {typeof pv === 'number' ? t.primaryUnit : ''}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Primary metric · {activeDevice?.name}
          </h3>
          <p className="text-xs text-slate-500 mb-3">Last 24 readings</p>
          {activeDevice && (
            <AreaSparkChart
              values={activeDevice.history}
              color={t.color}
              unit={t.primaryUnit}
              height={210}
            />
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Power supply distribution</h3>
          <p className="text-xs text-slate-500 mb-3">
            Mains Grid vs Automatic Battery Backup vs Offline
          </p>
          <DonutChart
            segments={powerSegments}
            centerValue={devices.length}
            centerLabel="devices"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Fleet by device type</h3>
          <p className="text-xs text-slate-500 mb-3">Share across {Object.keys(typeCounts).length} categories</p>
          <DonutChart
            segments={typeSegments}
            centerValue={devices.length}
            centerLabel="devices"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Battery &amp; status by location</h3>
          <p className="text-xs text-slate-500 mb-3">Site-by-site mains availability and battery health</p>
          <div className="space-y-3">
            {[...new Set(devices.map((d) => d.location))].map((site) => {
              const sDevs = devices.filter((d) => d.location === site);
              const mains = sDevs.filter((d) => d.powerSource === 'mains').length;
              const bat = sDevs.filter((d) => d.powerSource === 'battery').length;
              const off = sDevs.filter((d) => d.powerSource === 'offline').length;
              const avgBat = Math.round(
                sDevs.reduce((s, d) => s + d.batteryPct, 0) / sDevs.length
              );
              return (
                <div key={site} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{site}</span>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                      Mains {mains} · Battery {bat} · Offline {off} · Avg Bat {avgBat}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                    <div
                      className="bg-[#1F5BD8] h-full"
                      style={{ width: `${(mains / sDevs.length) * 100}%` }}
                    />
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${(bat / sDevs.length) * 100}%` }}
                    />
                    <div
                      className="bg-red-600 h-full"
                      style={{ width: `${(off / sDevs.length) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ======================== REPORTS & BILLING VIEW ======================== */
export const ReportsView: React.FC<{
  devices: Device[];
  tariffRate: number;
  fixedCharge: number;
  canBilling: boolean;
  backendMonthlyReports: MonthlyDeviceReport[];
  availableMonths: string[];
  selectedBackendMonth: string;
  onSelectBackendMonth: (month: string) => void;
  onGenerateBackendMonthlyReport: (month: string) => Promise<void>;
  onGenerateBill: (month: string) => void;
  onOpenInvoice: (device: Device, month: string) => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'err' | 'ok') => void;
}> = ({
  devices,
  tariffRate,
  fixedCharge,
  canBilling,
  backendMonthlyReports,
  availableMonths,
  selectedBackendMonth,
  onSelectBackendMonth,
  onGenerateBackendMonthlyReport,
  onGenerateBill,
  onOpenInvoice,
  onToast,
}) => {
  const [tab, setTab] = useState<'monthly_backend' | 'energy' | 'monitor'>('monthly_backend');
  const [month, setMonth] = useState('July 2026');
  const [typeFilter, setTypeFilter] = useState('');
  const [generatingMonthly, setGeneratingMonthly] = useState(false);

  const meteredRows = devices
    .filter((d) => typeInfo(d.type).energyMetric)
    .map((d) => {
      const t = typeInfo(d.type);
      const energy = Number(d.values[t.energyMetric!] || 0);
      return { device: d, energy, amount: energy * tariffRate + fixedCharge };
    });

  const totalKwh = meteredRows.reduce((s, r) => s + r.energy, 0);
  const totalAmt = meteredRows.reduce((s, r) => s + r.amount, 0);

  const monitorList = typeFilter ? devices.filter((d) => d.type === typeFilter) : devices;

  const monthlyTotalEnergy = backendMonthlyReports.reduce((s, r) => s + r.energyKwh, 0);
  const monthlyTotalBill = backendMonthlyReports.reduce((s, r) => s + r.estimatedBill, 0);
  const monthlyTotalOutages = backendMonthlyReports.reduce((s, r) => s + r.outageEvents, 0);
  const monthlyTotalRestarts = backendMonthlyReports.reduce((s, r) => s + r.restartsCount, 0);

  const handleGenerateMonthly = async () => {
    setGeneratingMonthly(true);
    try {
      await onGenerateBackendMonthlyReport(selectedBackendMonth);
    } finally {
      setGeneratingMonthly(false);
    }
  };

  const handleExportMonthlyCsv = () => {
    const header = [
      'Month',
      'Device ID',
      'Device Name',
      'Type',
      'Location',
      'Place Name',
      'Energy (kWh)',
      'Estimated Bill (INR)',
      'Avg Battery (%)',
      'Outage Events',
      'Outage Minutes',
      'Restarts Count',
      'OTA Updates',
      'Uptime (%)',
      'Samples',
    ];
    const rows = backendMonthlyReports.map((r) =>
      [
        r.month,
        r.deviceId,
        r.deviceName,
        r.deviceType,
        r.location,
        r.placeName,
        r.energyKwh.toFixed(2),
        r.estimatedBill.toFixed(2),
        r.avgBatteryPct.toFixed(1),
        String(r.outageEvents),
        String(r.outageMinutes),
        String(r.restartsCount),
        String(r.otaUpdatesCount),
        r.uptimePct.toFixed(1),
        String(r.samplesCount),
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kgp-monthly-report-${selectedBackendMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Exported backend monthly report for ${selectedBackendMonth}.`, 'ok');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Reports, billing &amp; monthly backend ledger</h2>
          <p className="text-xs text-slate-500">
            Persisted backend monthly reports (outages, battery, restarts, OTA &amp; kWh), energy billing, and monitoring summaries
          </p>
        </div>
        <div className="inline-flex bg-slate-200/80 p-1 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setTab('monthly_backend')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer transition ${
              tab === 'monthly_backend' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Backend monthly reports
          </button>
          <button
            type="button"
            onClick={() => setTab('energy')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer transition ${
              tab === 'energy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Energy billing
          </button>
          <button
            type="button"
            onClick={() => setTab('monitor')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer transition ${
              tab === 'monitor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Monitoring report
          </button>
        </div>
      </div>

      {tab === 'monthly_backend' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedBackendMonth}
              onChange={(e) => onSelectBackendMonth(e.target.value)}
              className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!canBilling || generatingMonthly}
              onClick={handleGenerateMonthly}
              className="px-3 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Server className="w-3.5 h-3.5" />
              {generatingMonthly ? 'Syncing...' : 'Generate & Push Monthly Snapshot'}
            </button>
            <button
              type="button"
              onClick={handleExportMonthlyCsv}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Monthly CSV
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Report Month ({backendMonthlyReports.length} devices)</div>
              <div className="mt-1 text-xl font-semibold font-mono text-slate-900 tabular-nums">
                {selectedBackendMonth}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Monthly Energy / Est. Bill</div>
              <div className="mt-1 text-xl font-semibold font-mono text-[#1F5BD8] tabular-nums">
                {monthlyTotalEnergy.toFixed(1)} kWh · ₹{monthlyTotalBill.toFixed(0)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Monthly Power Outage Events</div>
              <div className="mt-1 text-xl font-semibold font-mono text-amber-700 tabular-nums">
                {monthlyTotalOutages}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Device Restarts Logged</div>
              <div className="mt-1 text-xl font-semibold font-mono text-slate-900 tabular-nums">
                {monthlyTotalRestarts}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Device</th>
                    <th className="py-2.5 px-3">Site &amp; Place</th>
                    <th className="py-2.5 px-3">Energy (kWh)</th>
                    <th className="py-2.5 px-3">Est. Bill (₹)</th>
                    <th className="py-2.5 px-3">Avg Battery</th>
                    <th className="py-2.5 px-3">Outages (Mins)</th>
                    <th className="py-2.5 px-3">Restarts</th>
                    <th className="py-2.5 px-3">OTA Updates</th>
                    <th className="py-2.5 px-3">Uptime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backendMonthlyReports.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Click &ldquo;Generate &amp; Push Monthly Snapshot&rdquo; to populate this month&apos;s backend ledger.
                      </td>
                    </tr>
                  ) : (
                    backendMonthlyReports.map((r) => (
                      <tr key={`${r.month}_${r.deviceId}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {r.deviceName}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div>{r.placeName || r.location}</div>
                          <div className="text-[10px] text-slate-500">{r.location}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{r.energyKwh.toFixed(1)}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold tabular-nums">
                          ₹{r.estimatedBill.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{r.avgBatteryPct.toFixed(1)}%</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {r.outageEvents} ({r.outageMinutes}m)
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{r.restartsCount}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{r.otaUpdatesCount}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{r.uptimePct.toFixed(1)}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'energy' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option>July 2026</option>
              <option>June 2026</option>
              <option>May 2026</option>
            </select>
            <button
              type="button"
              disabled={!canBilling}
              onClick={() => onGenerateBill(month)}
              className="px-3 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] cursor-pointer disabled:opacity-40"
            >
              Generate bill
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Billing period</div>
              <div className="mt-1 text-lg font-semibold text-slate-900">{month}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Metered devices</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                {meteredRows.length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Total energy</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">
                {totalKwh.toFixed(1)} kWh
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-xs text-slate-500">Total amount due</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-[#1F5BD8] tabular-nums">
                ₹{totalAmt.toFixed(1)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Device</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Energy (kWh)</th>
                    <th className="py-2.5 px-3">Rate (₹/kWh)</th>
                    <th className="py-2.5 px-3">Amount (₹)</th>
                    <th className="py-2.5 px-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {meteredRows.map(({ device, energy, amount }) => (
                    <tr key={device.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{device.name}</td>
                      <td className="py-2.5 px-3">{typeInfo(device.type).label}</td>
                      <td className="py-2.5 px-3">{device.location}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">{energy.toFixed(1)}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">₹{tariffRate}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold tabular-nums">
                        ₹{amount.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(device, month)}
                          className="font-semibold text-[#1F5BD8] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          View invoice <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="">All device types</option>
              {Object.entries(DEVICE_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print report
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Device</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Primary Metric</th>
                    <th className="py-2.5 px-3">Avg</th>
                    <th className="py-2.5 px-3">Min</th>
                    <th className="py-2.5 px-3">Max</th>
                    <th className="py-2.5 px-3">Battery %</th>
                    <th className="py-2.5 px-3">Uptime</th>
                    <th className="py-2.5 px-3">Alerts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monitorList.map((d) => {
                    const t = typeInfo(d.type);
                    const h = d.history.length ? d.history : [0];
                    const avg = h.reduce((a, b) => a + b, 0) / h.length;
                    const min = Math.min(...h);
                    const max = Math.max(...h);
                    const hasAlert = deviceHasAlert(d);
                    return (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{d.name}</td>
                        <td className="py-2.5 px-3">{t.label}</td>
                        <td className="py-2.5 px-3">{t.primaryLabel}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {avg.toFixed(1)} {t.primaryUnit}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {min.toFixed(1)} {t.primaryUnit}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {max.toFixed(1)} {t.primaryUnit}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {Math.round(d.batteryPct)}%
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {d.uptime.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3">
                          {hasAlert ? (
                            <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold">
                              1
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ======================== OTA FIRMWARE VIEW ======================== */
export const OtaView: React.FC<{
  devices: Device[];
  canOta: boolean;
  otaProgressMap: Record<string, number>;
  onPushOta: (id: string, targetVersionOverride?: string, sourceLabel?: string) => void;
  onPushAllOta: () => void;
  onImportDevicesFromExtractor: (rawJson: string) => string | null;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'err' | 'ok') => void;
}> = ({
  devices,
  canOta,
  otaProgressMap,
  onPushOta,
  onPushAllOta,
  onImportDevicesFromExtractor,
  onToast,
}) => {
  const withFw = devices.filter((d) => d.fw);
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            OTA firmware updates, .bin-to-.html &amp; .biz extractor
          </h2>
          <p className="text-xs text-slate-500">
            Convert .bin firmware to standalone .html flashers, extract .biz bundles online, and monitor OTA &amp; device restart status
          </p>
        </div>
        <button
          type="button"
          disabled={!canOta}
          onClick={onPushAllOta}
          className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <Upload className="w-3.5 h-3.5" /> Push update to all eligible
        </button>
      </div>

      <OtaAndExtractorPanel
        devices={devices}
        canOta={canOta}
        onDeployFirmwareVersion={(deviceId, newVersion, sourceLabel) =>
          onPushOta(deviceId, newVersion, sourceLabel)
        }
        onImportDevicesFromExtractor={onImportDevicesFromExtractor}
        onToast={onToast}
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <th className="py-2.5 px-3">Device</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Current</th>
                <th className="py-2.5 px-3">Latest</th>
                <th className="py-2.5 px-3">OTA Update Status</th>
                <th className="py-2.5 px-3">Device Restart Status</th>
                <th className="py-2.5 px-3">Progress</th>
                <th className="py-2.5 px-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {withFw.map((d) => {
                const t = typeInfo(d.type);
                const upToDate = d.fw === d.latestFw;
                const pct = otaProgressMap[d.id];
                return (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      <div>{d.name}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {d.placeName || d.location}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">{t.label}</td>
                    <td className="py-2.5 px-3 font-mono">{d.fw}</td>
                    <td className="py-2.5 px-3 font-mono">{d.latestFw}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <OtaStatusBadge device={d} />
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            upToDate
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {upToDate ? 'Up to date' : 'Update ready'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <RestartStatusBadge device={d} />
                        <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                          #{d.rebootCount ?? 0}
                        </span>
                      </div>
                      {d.lastRestartAt && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Last: {d.lastRestartAt}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 min-w-[140px]">
                      {pct !== undefined ? (
                        <div className="space-y-1">
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1F5BD8] transition-all"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                            {pct}% · {d.otaStatus || 'uploading'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Idle</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {upToDate ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canOta || pct !== undefined}
                          onClick={() => onPushOta(d.id)}
                          className="px-2.5 py-1 rounded bg-[#1F5BD8] text-white text-[11px] font-semibold hover:bg-[#194BB6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <Upload className="w-3 h-3" /> Push
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ======================== AUDIT LOGS VIEW ======================== */
export const LogsView: React.FC<{ logs: AuditLog[] }> = ({ logs }) => (
  <div className="space-y-4">
    <div>
      <h2 className="text-lg font-semibold text-slate-900">Audit logs</h2>
      <p className="text-xs text-slate-500">
        Every control change, reboot, OTA update, and mains-to-battery transition with operator and reason
      </p>
    </div>
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
              <th className="py-2.5 px-3">Time</th>
              <th className="py-2.5 px-3">Device</th>
              <th className="py-2.5 px-3">Operator / Source</th>
              <th className="py-2.5 px-3">Action</th>
              <th className="py-2.5 px-3">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  No control or power changes logged yet.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                    {l.time}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{l.device}</td>
                  <td className="py-2.5 px-3">{l.user}</td>
                  <td className="py-2.5 px-3">{l.action}</td>
                  <td className="py-2.5 px-3 text-slate-600">{l.reason}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

/* ======================== USERS & ROLES VIEW ======================== */
export const UsersView: React.FC<{
  users: UserAccount[];
  canManageUsers: boolean;
  onAddUser: () => void;
  onRemoveUser: (id: string) => void;
}> = ({ users, canManageUsers, onAddUser, onRemoveUser }) => (
  <div className="space-y-4">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Users &amp; roles</h2>
        <p className="text-xs text-slate-500">
          Role-based access controls what each operator can view or change
        </p>
      </div>
      <button
        type="button"
        onClick={onAddUser}
        className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> Add user
      </button>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Role permissions</h3>
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
              <th className="py-2">Capability</th>
              <th className="py-2 text-center">Admin</th>
              <th className="py-2 text-center">Operator</th>
              <th className="py-2 text-center">Viewer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(
              [
                ['View devices, map & sheet', true, true, true],
                ['Control devices & power tests', true, true, false],
                ['Push OTA updates', true, false, false],
                ['Generate reports & bills', true, true, false],
                ['Manage users', true, false, false],
              ] as const
            ).map(([cap, a, o, v]) => (
              <tr key={cap}>
                <td className="py-2 text-slate-800">{cap}</td>
                {[a, o, v].map((yes, idx) => (
                  <td key={idx} className="py-2 text-center">
                    {yes ? (
                      <Check className="w-4 h-4 text-emerald-600 inline" />
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Role summary</h3>
        <div className="grid grid-cols-3 gap-3">
          {(['Admin', 'Operator', 'Viewer'] as UserRole[]).map((role) => (
            <div key={role} className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="text-xs text-slate-500">{role}s</div>
              <div className="mt-1 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
                {users.filter((u) => u.role === role).length}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>

    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
              <th className="py-2.5 px-3">User</th>
              <th className="py-2.5 px-3">Email</th>
              <th className="py-2.5 px-3">Role</th>
              <th className="py-2.5 px-3">Locations</th>
              <th className="py-2.5 px-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-semibold text-slate-900 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#1F5BD8] text-white text-[11px] flex items-center justify-center">
                    {u.name[0].toUpperCase()}
                  </span>
                  {u.name}
                </td>
                <td className="py-2.5 px-3 text-slate-600">{u.email}</td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                    {u.role}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-slate-600">{u.locations}</td>
                <td className="py-2.5 px-3 text-right">
                  {u.id !== 'u1' && canManageUsers && (
                    <button
                      type="button"
                      onClick={() => onRemoveUser(u.id)}
                      className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

/* ======================== SETTINGS VIEW ======================== */
export const SettingsView: React.FC<{
  simMode: boolean;
  mqttConnected: boolean;
  tariffRate: number;
  fixedCharge: number;
  backendStats: BackendStatsSummary | null;
  onConnectMqtt: (url: string, user: string, pass: string, topic: string) => void;
  onConnectBuiltinMqtt: () => void;
  onPushStatsToBackend: () => Promise<void>;
  onPublishMqttTest: () => Promise<void>;
  onUseSimulation: () => void;
  onSaveBilling: (tariff: number, fixed: number) => void;
}> = ({
  simMode,
  mqttConnected,
  tariffRate,
  fixedCharge,
  backendStats,
  onConnectMqtt,
  onConnectBuiltinMqtt,
  onPushStatsToBackend,
  onPublishMqttTest,
  onUseSimulation,
  onSaveBilling,
}) => {
  const [url, setUrl] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [topic, setTopic] = useState('devices/+/telemetry');
  const [rate, setRate] = useState(String(tariffRate));
  const [fixed, setFixed] = useState(String(fixedCharge));

  const builtinMqttUrl =
    typeof window !== 'undefined'
      ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/mqtt`
      : 'ws://localhost:3000/mqtt';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Settings &amp; built-in MQTT server</h2>
        <p className="text-xs text-slate-500">
          Embedded MQTT broker connectivity, backend statistics synchronization, and energy billing rates
        </p>
      </div>

      {/* Built-in MQTT Server & Backend Push Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Built-in MQTT Server (WebSocket Broker at /mqtt)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Endpoint:{' '}
              <code className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                {builtinMqttUrl}
              </code>{' '}
              · Status:{' '}
              <strong className={backendStats?.mqtt.running ? 'text-emerald-700' : 'text-slate-700'}>
                {backendStats?.mqtt.running ? 'Running' : 'Initializing'}
              </strong>{' '}
              · Clients: <strong>{backendStats?.mqtt.connectedClients ?? 0}</strong> · Messages In:{' '}
              <strong>{backendStats?.mqtt.messagesIn ?? 0}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onConnectBuiltinMqtt}
              className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold cursor-pointer"
            >
              Connect Console to Built-in MQTT
            </button>
            <button
              type="button"
              onClick={() => void onPublishMqttTest()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              Publish MQTT Test Frame
            </button>
            <button
              type="button"
              onClick={() => void onPushStatsToBackend()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              Push Stats Snapshot Now
            </button>
          </div>
        </div>
        <div className="text-[11px] font-mono bg-slate-950 text-slate-200 rounded-lg p-3 overflow-x-auto">
          HTTP Telemetry Ingest: POST /api/telemetry/push — Body:{' '}
          {'{"device":"BHIMAVARAM-ST-LIGHT-01","location":"Bhimavaram","mainsAvailable":true,"batteryPct":96,"lat":16.5449,"lng":81.5212,"values":{"current":4.2,"energy":28.5}}'}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">External / Custom MQTT broker</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect via WebSocket (<code>wss://</code>) to stream real Wi-Fi &amp; LTE telemetry, GPS coordinates, and mains/battery power states. Current mode:{' '}
              <strong>
                {simMode ? 'Simulation mode' : mqttConnected ? 'MQTT connected' : 'Disconnected'}
              </strong>
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Broker WebSocket URL
            </label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={builtinMqttUrl}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
              <input
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="optional"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="optional"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Base Topic</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="devices/+/telemetry"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onConnectMqtt(url || builtinMqttUrl, user, pass, topic)}
              className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] cursor-pointer"
            >
              Connect
            </button>
            <button
              type="button"
              onClick={onUseSimulation}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Use simulation
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Billing configuration</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tariff applied to energy-metered devices (street lights, smart meters, EV chargers, solar)
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tariff rate (₹ per kWh)
            </label>
            <input
              type="number"
              step="0.1"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fixed monthly charge per device (₹)
            </label>
            <input
              type="number"
              step="1"
              value={fixed}
              onChange={(e) => setFixed(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
            />
          </div>
          <button
            type="button"
            onClick={() => onSaveBilling(parseFloat(rate) || 7.5, parseFloat(fixed) || 0)}
            className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] cursor-pointer"
          >
            Save configuration
          </button>
        </div>
      </div>

      {/* Standalone HTML File Download */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Download Portal Website (.html)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Download a standalone single-file HTML bundle of this upgraded console or your originally uploaded console HTML file.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/api/export/portal-html"
            download="kgp-iot-console-portal.html"
            className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Download Current Console (.html)
          </a>
          <a
            href="/api/export/original-html"
            download="kgp-iot-console-website.html"
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Download Original Uploaded (.html)
          </a>
        </div>
      </div>
    </div>
  );
};

