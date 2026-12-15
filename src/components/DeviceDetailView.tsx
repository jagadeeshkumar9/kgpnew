import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Battery,
  BatteryCharging,
  BatteryWarning,
  Camera,
  Code2,
  MapPin,
  PlugZap,
  PowerOff,
  RefreshCw,
  Trash2,
  Upload,
  Clock,
  Play,
  Pause,
  ShieldAlert,
  MessageCircle,
  MessageSquare,
  Mail,
} from 'lucide-react';
import type { ControlMode, Device, DeviceAlertSettings } from '../types/iot';
import { typeInfo } from '../data/deviceTypes';
import { fmtN } from '../data/seedDevices';
import { DeviceIcon } from './DeviceIcon';
import { AreaSparkChart } from './TelemetryCharts';
import { DeviceLocationMiniMap } from './LiveDeviceMap';
import { extractExifGpsFromFile, readFileAsDataUrl } from '../utils/deviceMediaAndTools';
import { OtaStatusBadge, RestartStatusBadge } from './SecondaryViews';

interface DeviceDetailViewProps {
  device: Device;
  alertSettings: DeviceAlertSettings;
  canControl: boolean;
  canOta: boolean;
  quotaExceeded: boolean;
  otaProgress?: number;
  onBack: () => void;
  onLocateOnMap: (id: string) => void;
  onToggleMains: (id: string) => void;
  onRequestControl: (deviceId: string, mode: ControlMode, label: string) => void;
  onRequestReboot: (deviceId: string) => void;
  onPushOta: (deviceId: string) => void;
  onShowIno: (device: Device) => void;
  onUpdateAlertSettings: (deviceId: string, patch: Partial<DeviceAlertSettings>) => void;
  onEmergencyAlert: (deviceId: string) => void;
  onUpdateDeviceMedia: (deviceId: string, patch: Partial<Device>) => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'err' | 'ok') => void;
}

export const DeviceDetailView: React.FC<DeviceDetailViewProps> = ({
  device,
  alertSettings,
  canControl,
  canOta,
  quotaExceeded,
  otaProgress,
  onBack,
  onLocateOnMap,
  onToggleMains,
  onRequestControl,
  onRequestReboot,
  onPushOta,
  onShowIno,
  onUpdateAlertSettings,
  onEmergencyAlert,
  onUpdateDeviceMedia,
  onToast,
}) => {
  const t = typeInfo(device.type);
  const pv = device.values[t.primary];
  const dec = t.metrics.find((m) => m.k === t.primary)?.dec || 0;
  const cl = t.controlLabels || { auto: 'Auto Mode', on: 'Manual ON', off: 'Manual OFF' };

  const [placeDraft, setPlaceDraft] = useState(device.placeName || device.location);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    setPlaceDraft(device.placeName || device.location);
  }, [device.id, device.placeName, device.location]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const [dataUrl, exifGps] = await Promise.all([
        readFileAsDataUrl(file),
        extractExifGpsFromFile(file),
      ]);
      const nowStr = new Date().toLocaleString('en-IN');
      if (exifGps) {
        onUpdateDeviceMedia(device.id, {
          photo: dataUrl,
          photoCapturedAt: nowStr,
          photoGpsSource: 'EXIF GPS',
          lat: exifGps.lat,
          lng: exifGps.lng,
          placeName: placeDraft.trim() || device.placeName || device.location,
        });
        onToast(
          `Uploaded photo for ${device.name} with embedded EXIF GPS (${exifGps.lat.toFixed(5)}, ${exifGps.lng.toFixed(5)}).`,
          'ok'
        );
      } else {
        onUpdateDeviceMedia(device.id, {
          photo: dataUrl,
          photoCapturedAt: nowStr,
          photoGpsSource: 'Live Device GPS',
          placeName: placeDraft.trim() || device.placeName || device.location,
        });
        onToast(
          `Uploaded photo tagged with live GPS (${device.lat.toFixed(5)}, ${device.lng.toFixed(5)}).`,
          'ok'
        );
      }
    } catch {
      onToast('Could not read selected photo file.', 'err');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSavePlace = () => {
    const clean = placeDraft.trim();
    if (!clean) return;
    onUpdateDeviceMedia(device.id, { placeName: clean });
    onToast(`Saved place identification "${clean}" for ${device.name}.`, 'ok');
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1F5BD8] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to fleet overview
      </button>

      <div className="grid grid-cols-1 xl:grid-cols-[1.05fr_1fr] gap-4">
        {/* Left Column: Summary, Power & Battery Supply, Controls, Remote Commands, OTA */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${t.color}18`, color: t.color }}
                >
                  <DeviceIcon icon={t.icon} className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{device.name}</h2>
                  <p className="text-xs text-slate-500">
                    {device.placeName || device.location} · {device.location} · {device.vendor} · {t.label}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <RestartStatusBadge device={device} />
                {device.fw && <OtaStatusBadge device={device} />}
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {device.conn}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-slate-100">
              <div>
                <div className="text-xs text-slate-500">{t.primaryLabel}</div>
                <div className="text-3xl font-semibold font-mono text-slate-900 tabular-nums">
                  {typeof pv === 'number' ? fmtN(pv, dec) : pv ?? '—'}
                  {typeof pv === 'number' && t.primaryUnit && (
                    <span className="text-sm font-normal text-slate-500 ml-1">
                      {t.primaryUnit}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right text-xs text-slate-500">
                <div>
                  Firmware:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {device.fw || 'Sensor only'}
                  </span>
                </div>
                <div className="text-[11px] font-mono tabular-nums mt-0.5">
                  Reboots: {device.rebootCount ?? 0}
                  {device.lastRestartAt ? ` · Last: ${device.lastRestartAt}` : ''}
                </div>
                {device.fw && device.latestFw && device.fw !== device.latestFw && (
                  <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                    Update {device.latestFw} available
                  </div>
                )}
              </div>
            </div>

            {/* Power Availability & Battery Backup Controller */}
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                device.powerSource === 'battery'
                  ? 'bg-amber-50/70 border-amber-200'
                  : device.powerSource === 'offline'
                    ? 'bg-red-50/70 border-red-200'
                    : 'bg-emerald-50/50 border-emerald-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {device.mainsAvailable ? (
                    <PlugZap className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <PowerOff className="w-4 h-4 text-amber-800" />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {device.mainsAvailable
                        ? 'Mains Power Available · Operating on AC Supply'
                        : device.status === 'offline'
                          ? 'No Mains Power & Battery Depleted · Offline'
                          : 'No Mains Power · Operating on Battery Supply'}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {device.lastPowerEvent} ({device.lastPowerEventAt})
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canControl}
                  onClick={() => onToggleMains(device.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                    device.mainsAvailable
                      ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                      : 'bg-white border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  }`}
                >
                  {device.mainsAvailable ? 'Simulate Power Cut' : 'Restore Mains Power'}
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    {device.mainsAvailable ? (
                      <BatteryCharging className="w-4 h-4 text-emerald-600" />
                    ) : device.batteryPct <= 25 ? (
                      <BatteryWarning className="w-4 h-4 text-red-600" />
                    ) : (
                      <Battery className="w-4 h-4 text-amber-600" />
                    )}
                    Battery Charge: {Math.round(device.batteryPct)}%
                  </span>
                  <span className="text-slate-600">
                    {device.batteryVoltage.toFixed(2)} V · Est. {device.backupRuntimeMins} mins backup
                  </span>
                </div>
                <div className="w-full h-2 bg-white/80 border border-slate-200 rounded-full overflow-hidden">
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
            </div>

            {/* Device Control Options */}
            {t.controllable ? (
              <div className="pt-2">
                <div className="text-xs font-semibold text-slate-900">Device control</div>
                <p className="text-[11px] text-slate-500 mb-2.5">
                  Requires password and audit reason confirmation
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      ['auto', cl.auto, 'Schedule based', Clock],
                      ['manual_on', cl.on, 'Force active', Play],
                      ['manual_off', cl.off, 'Force inactive', Pause],
                    ] as const
                  ).map(([modeKey, label, sub, Icon]) => {
                    const selected = device.mode === modeKey;
                    return (
                      <button
                        key={modeKey}
                        type="button"
                        disabled={!canControl}
                        onClick={() => onRequestControl(device.id, modeKey, label)}
                        className={`p-3 rounded-lg border text-left transition cursor-pointer disabled:opacity-50 ${
                          selected
                            ? 'border-[#1F5BD8] bg-blue-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mb-1.5 ${
                            selected ? 'text-[#1F5BD8]' : 'text-slate-500'
                          }`}
                        />
                        <div className="text-xs font-semibold text-slate-900">{label}</div>
                        <div className="text-[11px] text-slate-500">{sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                <strong className="text-slate-800">Monitoring only:</strong> This sensor reports telemetry and battery backup metrics automatically.
              </div>
            )}
          </div>

          {/* Remote Commands & Restart Status */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Remote commands, restart status &amp; firmware sketch
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Restart state: <strong>{device.restartStatus || 'running'}</strong> · Reason:{' '}
                  {device.lastRestartReason || 'Normal power-on'}
                </p>
              </div>
              <RestartStatusBadge device={device} />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!canControl}
                onClick={() => onRequestReboot(device.id)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reboot device
              </button>
              <button
                type="button"
                onClick={() => onShowIno(device)}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-[#1F5BD8]" /> Get Arduino (.ino) code
              </button>
              <button
                type="button"
                disabled={!canControl}
                onClick={() => onEmergencyAlert(device.id)}
                className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ShieldAlert className="w-3.5 h-3.5" /> Send Emergency Alert
              </button>
            </div>
          </div>

          {/* Emergency Notification Channels for This Device */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Emergency notification channels
                </h3>
                <p className="text-xs text-slate-500">
                  Auto-notify via WhatsApp, SMS &amp; Email on outage, low battery, or sensor fault
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canControl}
                  checked={alertSettings.autoAlert}
                  onChange={(e) =>
                    onUpdateAlertSettings(device.id, { autoAlert: e.target.checked })
                  }
                />
                Auto-dispatch
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['whatsapp', 'WhatsApp', MessageCircle, 'text-emerald-600'],
                  ['sms', 'SMS', MessageSquare, 'text-[#1F5BD8]'],
                  ['email', 'Email', Mail, 'text-indigo-600'],
                ] as const
              ).map(([ch, lbl, Icon, colorCls]) => (
                <label
                  key={ch}
                  className={`p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 cursor-pointer ${
                    alertSettings[ch]
                      ? 'bg-slate-50 border-slate-300 text-slate-900'
                      : 'bg-white border-slate-200 text-slate-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!canControl}
                    checked={alertSettings[ch]}
                    onChange={(e) => onUpdateAlertSettings(device.id, { [ch]: e.target.checked })}
                  />
                  <Icon className={`w-3.5 h-3.5 ${colorCls}`} />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          {/* OTA Firmware */}
          {device.fw && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">OTA firmware status</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    Current: {device.fw} · Latest: {device.latestFw} · State: {device.otaStatus || 'idle'}
                  </p>
                </div>
                {device.fw === device.latestFw && otaProgress === undefined ? (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                    Up to date
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!canOta || otaProgress !== undefined}
                    onClick={() => onPushOta(device.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Upload className="w-3.5 h-3.5" /> Push update
                  </button>
                )}
              </div>
              {otaProgress !== undefined && (
                <div className="space-y-1">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1F5BD8] transition-all"
                      style={{ width: `${Math.min(100, otaProgress)}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {otaProgress}% · {device.otaStatus || 'uploading'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Device Photo & Place ID, Live Telemetry, Live GPS Map, Historical Chart */}
        <div className="space-y-4">
          {/* Device Photo with GPS Coordinates & Place Identification */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Device photo, GPS stamp &amp; place identification
                </h3>
                <p className="text-xs text-slate-500">
                  Upload field photo (auto-reads EXIF GPS if present) and tag landmark/place for fast identification
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <label className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  {uploadingPhoto ? 'Processing...' : device.photo ? 'Replace Photo' : 'Upload / Capture Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {device.photo && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDeviceMedia(device.id, {
                        photo: undefined,
                        photoCapturedAt: undefined,
                        photoGpsSource: undefined,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Remove photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {device.photo ? (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <img
                  src={device.photo}
                  alt={`${device.name} field installation`}
                  className="w-full h-52 object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent p-3 text-white">
                  <div className="text-xs font-semibold">
                    {device.placeName || device.location} · {device.location}
                  </div>
                  <div className="text-[11px] font-mono text-blue-200 tabular-nums mt-0.5">
                    GPS: {device.lat.toFixed(6)}, {device.lng.toFixed(6)} ·{' '}
                    {device.photoGpsSource || 'Live Device GPS'}
                    {device.photoCapturedAt ? ` · ${device.photoCapturedAt}` : ''}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-800">No installation photo attached</div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                    Assigned Place: {device.placeName || device.location} · GPS: {device.lat.toFixed(6)},{' '}
                    {device.lng.toFixed(6)}
                  </div>
                </div>
                <Camera className="w-6 h-6 text-slate-400 shrink-0" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={placeDraft}
                onChange={(e) => setPlaceDraft(e.target.value)}
                placeholder="Landmark / Place Identification (e.g. ASR Stadium East Gate)"
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1F5BD8]"
              />
              <button
                type="button"
                disabled={!canControl}
                onClick={handleSavePlace}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-40"
              >
                Save Place Tag
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Individual live telemetry</h3>
                <p className="text-xs text-slate-500">All sensor channels + power &amp; battery data</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {t.metrics.map((m) => {
                const val = device.values[m.k];
                return (
                  <div
                    key={m.k}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200/70"
                  >
                    <div className="text-[11px] text-slate-500 truncate">{m.l}</div>
                    <div className="mt-1 text-base font-semibold font-mono text-slate-900 tabular-nums truncate">
                      {typeof val === 'number' ? fmtN(val, m.dec || 0) : val ?? '—'}
                      {m.u ? ` ${m.u}` : ''}
                    </div>
                  </div>
                );
              })}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Supply Mode</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">
                  {device.powerSource === 'mains'
                    ? 'Mains Power'
                    : device.powerSource === 'battery'
                      ? 'Battery Backup'
                      : 'Offline'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Battery %</div>
                <div className="mt-1 text-base font-semibold font-mono text-slate-900 tabular-nums">
                  {Math.round(device.batteryPct)}%
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Live device location</h3>
                <p className="text-xs font-mono text-slate-500 tabular-nums">
                  {device.placeName || device.location} ({device.location}) · Lat {device.lat.toFixed(6)}, Lng {device.lng.toFixed(6)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLocateOnMap(device.id)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#1F5BD8] hover:bg-blue-50 flex items-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" /> Full fleet map
              </button>
            </div>
            <DeviceLocationMiniMap device={device} quotaExceeded={quotaExceeded} />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900">{t.primaryLabel} trend</h3>
            <p className="text-xs text-slate-500 mb-3">Last 24 readings</p>
            <AreaSparkChart
              values={device.history}
              color={t.color}
              unit={t.primaryUnit}
              height={190}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

