import React, { useState, useMemo } from 'react';
import {
  Mail,
  MessageCircle,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Search,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  AlertChannel,
  AlertGatewayStatus,
  Device,
  DeviceAlertSettings,
  EmergencyDispatchLog,
  EmergencyRecipient,
} from '../types/iot';
import { typeInfo } from '../data/deviceTypes';
import { SITE_CENTERS, deviceHasAlert } from '../data/seedDevices';
import { DeviceIcon } from './DeviceIcon';

interface EmergencyAlertsViewProps {
  devices: Device[];
  recipients: EmergencyRecipient[];
  deviceAlertMap: Record<string, DeviceAlertSettings>;
  gatewayStatus: AlertGatewayStatus;
  dispatchLogs: EmergencyDispatchLog[];
  canControl: boolean;
  onRefreshGateway: () => void;
  onAddRecipient: (recipient: Omit<EmergencyRecipient, 'id'>) => void;
  onToggleRecipient: (id: string) => void;
  onRemoveRecipient: (id: string) => void;
  onUpdateDeviceAlert: (deviceId: string, patch: Partial<DeviceAlertSettings>) => void;
  onBulkSetAllDevices: (patch: Partial<DeviceAlertSettings>) => void;
  onOpenDispatchModal: (deviceId: string, defaultTrigger?: string) => void;
  onSendTestBroadcast: (channels: AlertChannel[], deviceId: string, message: string) => Promise<void>;
}

export const EmergencyAlertsView: React.FC<EmergencyAlertsViewProps> = ({
  devices,
  recipients,
  deviceAlertMap,
  gatewayStatus,
  dispatchLogs,
  canControl,
  onRefreshGateway,
  onAddRecipient,
  onToggleRecipient,
  onRemoveRecipient,
  onUpdateDeviceAlert,
  onBulkSetAllDevices,
  onOpenDispatchModal,
  onSendTestBroadcast,
}) => {
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add contact state
  const [name, setName] = useState('');
  const [role, setRole] = useState('Field Engineer');
  const [site, setSite] = useState('ALL');
  const [whatsapp, setWhatsapp] = useState('');
  const [sms, setSms] = useState('');
  const [email, setEmail] = useState('');
  const [formErr, setFormErr] = useState('');

  // Quick broadcast test state
  const [testDeviceId, setTestDeviceId] = useState(devices[0]?.id || '');
  const [testChannels, setTestChannels] = useState<Record<AlertChannel, boolean>>({
    whatsapp: true,
    sms: true,
    email: true,
  });
  const [testMsg, setTestMsg] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q) && !d.location.toLowerCase().includes(q)) {
        return false;
      }
      if (siteFilter && d.location !== siteFilter) return false;
      return true;
    });
  }, [devices, search, siteFilter]);

  const activeAlertCount = devices.filter(
    (d) => deviceHasAlert(d) || !d.mainsAvailable || d.batteryPct <= 25
  ).length;

  const autoEnabledCount = devices.filter((d) => deviceAlertMap[d.id]?.autoAlert !== false).length;

  const handleCreateRecipient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormErr('Contact name is required.');
      return;
    }
    if (!whatsapp.trim() && !sms.trim() && !email.trim()) {
      setFormErr('Provide at least one WhatsApp number, SMS number, or Email address.');
      return;
    }
    setFormErr('');
    onAddRecipient({
      name: name.trim(),
      role: role.trim() || 'Operator',
      site,
      whatsapp: whatsapp.trim(),
      sms: sms.trim(),
      email: email.trim(),
      channels: {
        whatsapp: Boolean(whatsapp.trim()),
        sms: Boolean(sms.trim()),
        email: Boolean(email.trim()),
      },
      enabled: true,
    });
    setName('');
    setWhatsapp('');
    setSms('');
    setEmail('');
    setShowAddForm(false);
  };

  const handleSendTest = async () => {
    const selectedChannels = (['whatsapp', 'sms', 'email'] as AlertChannel[]).filter(
      (c) => testChannels[c]
    );
    if (selectedChannels.length === 0) return;
    setSendingTest(true);
    try {
      await onSendTestBroadcast(selectedChannels, testDeviceId || devices[0]?.id || '', testMsg);
    } finally {
      setSendingTest(false);
    }
  };

  const selectedTestDev = devices.find((d) => d.id === testDeviceId) || devices[0];
  const primaryContact = recipients.find((r) => r.enabled) || recipients[0];
  const fallbackBody =
    testMsg.trim() ||
    (selectedTestDev
      ? `[KGP EMERGENCY ALERT] ${selectedTestDev.name} (${selectedTestDev.location}) · Power: ${
          selectedTestDev.mainsAvailable ? 'Mains' : 'Battery Backup'
        } (${Math.round(selectedTestDev.batteryPct)}%) · Map: https://www.google.com/maps?q=${selectedTestDev.lat.toFixed(
          5
        )},${selectedTestDev.lng.toFixed(5)}`
      : 'KGP IoT Emergency Alert Test');

  const waTargetDigits = (primaryContact?.whatsapp || '').replace(/[^\d]/g, '');
  const smsTargetNum = (primaryContact?.sms || '').replace(/[^\d+]/g, '');
  const mailTarget = primaryContact?.email || '';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Emergency Alert Integration (WhatsApp · SMS · Email)
          </h2>
          <p className="text-xs text-slate-500">
            Automated &amp; one-click multi-channel emergency dispatch across all{' '}
            <span className="font-mono font-semibold text-slate-700">{devices.length}</span> devices for power outages, battery depletion, and sensor emergencies
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefreshGateway}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Check server gateways
          </button>
          <button
            type="button"
            disabled={!canControl}
            onClick={() => setShowAddForm((s) => !s)}
            className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" /> Add emergency contact
          </button>
        </div>
      </div>

      {/* 3 Channel Gateway Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <MessageCircle className="w-4 h-4" />
              </span>
              WhatsApp Alerts
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                gatewayStatus.whatsapp.configured
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {gatewayStatus.whatsapp.configured ? 'Connected' : 'Ready (Secret Pending)'}
            </span>
          </div>
          <div className="text-xs text-slate-600">{gatewayStatus.whatsapp.provider}</div>
          <div className="text-[11px] text-slate-500 font-mono">
            Secrets: TWILIO_WHATSAPP_FROM or WHATSAPP_CLOUD_TOKEN
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#1F5BD8] flex items-center justify-center">
                <MessageSquare className="w-4 h-4" />
              </span>
              SMS Alerts
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                gatewayStatus.sms.configured
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {gatewayStatus.sms.configured ? 'Connected' : 'Ready (Secret Pending)'}
            </span>
          </div>
          <div className="text-xs text-slate-600">{gatewayStatus.sms.provider}</div>
          <div className="text-[11px] text-slate-500 font-mono">
            Secrets: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_SMS_FROM
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </span>
              Email Alerts
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                gatewayStatus.email.configured
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {gatewayStatus.email.configured ? 'Connected' : 'Ready (Secret Pending)'}
            </span>
          </div>
          <div className="text-xs text-slate-600">{gatewayStatus.email.provider}</div>
          <div className="text-[11px] text-slate-500 font-mono">
            Secrets: SMTP_HOST / SMTP_USER / SMTP_PASS or RESEND_API_KEY
          </div>
        </div>
      </div>

      {/* Add Emergency Recipient Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateRecipient}
          className="bg-white border border-blue-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Add emergency alert recipient</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          {formErr && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formErr}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full name *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Subba Rao (Grid Shift Lead)"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Field Engineer"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Site scope</label>
              <select
                value={site}
                onChange={(e) => setSite(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              >
                <option value="ALL">All Sites (Fleet-wide)</option>
                {Object.keys(SITE_CENTERS).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                WhatsApp number (with country code)
              </label>
              <input
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+919876543210"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                SMS number (with country code)
              </label>
              <input
                value={sms}
                onChange={(e) => setSms(e.target.value)}
                placeholder="+919876543210"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alerts@kgpinovation.com"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold hover:bg-[#194BB6] cursor-pointer"
            >
              Save emergency contact
            </button>
          </div>
        </form>
      )}

      {/* Two Column: Recipients + Test Emergency Broadcast */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-4">
        {/* Emergency Recipients List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Emergency notification contacts</h3>
              <p className="text-xs text-slate-500">
                Recipients notified automatically when a device triggers an emergency
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {recipients.filter((r) => r.enabled).length} active
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {recipients.map((r) => (
              <div key={r.id} className="p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{r.name}</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {r.role}
                    </span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-[#1F5BD8] font-medium">
                      {r.site === 'ALL' ? 'All Sites' : r.site}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-600">
                    {r.whatsapp && (
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="w-3 h-3 text-emerald-600" /> {r.whatsapp}
                      </span>
                    )}
                    {r.sms && (
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3 h-3 text-[#1F5BD8]" /> {r.sms}
                      </span>
                    )}
                    {r.email && (
                      <span className="inline-flex items-center gap-1 font-sans">
                        <Mail className="w-3 h-3 text-indigo-600" /> {r.email}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canControl}
                    onClick={() => onToggleRecipient(r.id)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer disabled:opacity-40 ${
                      r.enabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}
                  >
                    {r.enabled ? 'Enabled' : 'Paused'}
                  </button>
                  {recipients.length > 1 && canControl && (
                    <button
                      type="button"
                      onClick={() => onRemoveRecipient(r.id)}
                      className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Remove contact"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Instant Emergency Dispatch / Test Console */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Test or broadcast emergency alert
            </h3>
            <p className="text-xs text-slate-500">
              Dispatch a real alert via server API or launch device apps directly
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Target device</label>
            <select
              value={testDeviceId}
              onChange={(e) => setTestDeviceId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.location}) · {Math.round(d.batteryPct)}%
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {(
              [
                ['whatsapp', 'WhatsApp', MessageCircle],
                ['sms', 'SMS', MessageSquare],
                ['email', 'Email', Mail],
              ] as const
            ).map(([ch, lbl, Icon]) => (
              <label key={ch} className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={testChannels[ch]}
                  onChange={(e) =>
                    setTestChannels((prev) => ({ ...prev, [ch]: e.target.checked }))
                  }
                />
                <Icon className="w-3.5 h-3.5 text-slate-600" />
                <span>{lbl}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Custom emergency message (optional)
            </label>
            <textarea
              rows={2}
              value={testMsg}
              onChange={(e) => setTestMsg(e.target.value)}
              placeholder="Leave blank to auto-include live GPS, mains/battery state, and sensor reading..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canControl || sendingTest}
              onClick={handleSendTest}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingTest ? 'Dispatching...' : 'Dispatch via Server API'}
            </button>
          </div>

          {/* Direct Client Launchers (instant fallback when Twilio/SMTP secrets aren't set yet) */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-slate-500">Quick-launch on device:</span>
            {waTargetDigits && (
              <a
                href={`https://wa.me/${waTargetDigits}?text=${encodeURIComponent(fallbackBody)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100"
              >
                WhatsApp <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {smsTargetNum && (
              <a
                href={`sms:${smsTargetNum}?body=${encodeURIComponent(fallbackBody)}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 bg-blue-50 text-blue-800 font-semibold hover:bg-blue-100"
              >
                SMS <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {mailTarget && (
              <a
                href={`mailto:${encodeURIComponent(mailTarget)}?subject=${encodeURIComponent(
                  `[KGP Emergency Alert] ${selectedTestDev?.name || 'Fleet'}`
                )}&body=${encodeURIComponent(fallbackBody)}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-indigo-200 bg-indigo-50 text-indigo-800 font-semibold hover:bg-indigo-100"
              >
                Email <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* All-Devices Emergency Alert Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              All devices emergency alert matrix ({autoEnabledCount}/{devices.length} auto-protected ·{' '}
              {activeAlertCount} active anomaly)
            </h3>
            <p className="text-xs text-slate-500">
              Configure WhatsApp, SMS, and Email emergency alerting per device or trigger a dispatch immediately
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canControl}
              onClick={() =>
                onBulkSetAllDevices({
                  autoAlert: true,
                  whatsapp: true,
                  sms: true,
                  email: true,
                })
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-40"
            >
              Enable all channels (All {devices.length})
            </button>
          </div>
        </div>

        <div className="p-3 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter devices by name or location..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
          >
            <option value="">All locations</option>
            {Object.keys(SITE_CENTERS).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase z-10">
              <tr>
                <th className="py-2.5 px-3">Device</th>
                <th className="py-2.5 px-3">Site &amp; Supply</th>
                <th className="py-2.5 px-3 text-center">Auto-Alert</th>
                <th className="py-2.5 px-3 text-center">WhatsApp</th>
                <th className="py-2.5 px-3 text-center">SMS</th>
                <th className="py-2.5 px-3 text-center">Email</th>
                <th className="py-2.5 px-3 text-right">Instant Dispatch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDevices.map((d) => {
                const t = typeInfo(d.type);
                const cfg = deviceAlertMap[d.id] || {
                  autoAlert: true,
                  whatsapp: true,
                  sms: true,
                  email: true,
                };
                const hasEmergency = deviceHasAlert(d) || !d.mainsAvailable || d.batteryPct <= 25;

                return (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${t.color}18`, color: t.color }}
                        >
                          <DeviceIcon icon={t.icon} className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <div className="font-semibold text-slate-900">{d.name}</div>
                          <div className="text-[11px] text-slate-500">{t.label}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="text-slate-800 font-medium">{d.location}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {d.mainsAvailable ? 'Mains' : 'Battery'} · {Math.round(d.batteryPct)}%
                        {hasEmergency && (
                          <span className="ml-1.5 text-amber-700 font-sans font-semibold">
                            · Alert condition
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="checkbox"
                        disabled={!canControl}
                        checked={cfg.autoAlert}
                        onChange={(e) =>
                          onUpdateDeviceAlert(d.id, { autoAlert: e.target.checked })
                        }
                        aria-label={`Auto alert for ${d.name}`}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="checkbox"
                        disabled={!canControl}
                        checked={cfg.whatsapp}
                        onChange={(e) =>
                          onUpdateDeviceAlert(d.id, { whatsapp: e.target.checked })
                        }
                        aria-label={`WhatsApp alerts for ${d.name}`}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="checkbox"
                        disabled={!canControl}
                        checked={cfg.sms}
                        onChange={(e) => onUpdateDeviceAlert(d.id, { sms: e.target.checked })}
                        aria-label={`SMS alerts for ${d.name}`}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="checkbox"
                        disabled={!canControl}
                        checked={cfg.email}
                        onChange={(e) => onUpdateDeviceAlert(d.id, { email: e.target.checked })}
                        aria-label={`Email alerts for ${d.name}`}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={!canControl}
                        onClick={() =>
                          onOpenDispatchModal(
                            d.id,
                            !d.mainsAvailable
                              ? 'Mains Power Outage (Operating on Battery)'
                              : deviceHasAlert(d)
                                ? 'Sensor Threshold Emergency'
                                : 'Manual Emergency Dispatch'
                          )
                        }
                        className="px-2.5 py-1 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <ShieldAlert className="w-3 h-3" /> Send Alert
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Emergency notification dispatch history
            </h3>
            <p className="text-xs text-slate-500">
              Live server delivery receipts across WhatsApp, SMS, and Email
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {dispatchLogs.length} dispatches
          </span>
        </div>
        <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
          {dispatchLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No WhatsApp, SMS, or Email emergency dispatches yet. Trigger a test or click &ldquo;Send Alert&rdquo; on any device above.
            </div>
          ) : (
            dispatchLogs.map((log) => (
              <div key={log.id} className="p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        log.severity === 'critical'
                          ? 'bg-red-100 text-red-800'
                          : log.severity === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {log.severity}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">{log.deviceName}</span>
                    <span className="text-xs text-slate-500">· {log.trigger}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {log.timestamp}
                  </span>
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-line bg-slate-50 border border-slate-200/70 rounded-lg p-2.5 font-mono">
                  {log.message}
                </p>
                <div className="flex flex-wrap gap-2">
                  {log.results.map((r, i) => (
                    <div
                      key={`${log.id}_${i}`}
                      className={`px-2.5 py-1 rounded-md border text-[11px] flex items-center gap-1.5 ${
                        r.status === 'delivered'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : r.status === 'provider_not_configured'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {r.status === 'delivered' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      <span className="uppercase font-semibold">{r.channel}</span>
                      <span>→ {r.recipient}:</span>
                      <span>{r.detail}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
