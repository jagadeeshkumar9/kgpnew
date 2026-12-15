import React, { useState, useEffect, useCallback, useRef } from 'react';
import mqtt, { type MqttClient } from 'mqtt';
import {
  Activity,
  BarChart3,
  Bell,
  Cpu,
  Download,
  History,
  LayoutGrid,
  MapPin,
  Menu,
  Plus,
  Radio,
  Receipt,
  Settings,
  Table2,
  Upload,
  Users,
  X,
  AlertTriangle,
  BatteryWarning,
  PlugZap,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type {
  AlertChannel,
  AlertGatewayStatus,
  AppView,
  AuditLog,
  BackendStatsSummary,
  ControlMode,
  Device,
  DeviceAlertSettings,
  EmergencyDispatchLog,
  EmergencyRecipient,
  MonthlyDeviceReport,
  PowerNotification,
  ToastItem,
  UserAccount,
} from './types/iot';
import { typeInfo } from './data/deviceTypes';
import {
  INITIAL_USERS,
  createInitialPowerNotifications,
  createSeedDevices,
  deviceHasAlert,
  estimateBackupMinutes,
  estimateBatteryVoltage,
  uid,
} from './data/seedDevices';
import { applyMainsChange, stepFleetSimulation } from './utils/simulation';
import { OverviewView } from './components/OverviewView';
import { LiveDeviceMap } from './components/LiveDeviceMap';
import { LiveDataSheet } from './components/LiveDataSheet';
import { PowerNotificationsView } from './components/PowerNotificationsView';
import { EmergencyAlertsView } from './components/EmergencyAlertsView';
import { DeviceDetailView } from './components/DeviceDetailView';
import {
  AnalyticsView,
  DevicesRegistryView,
  LogsView,
  OtaView,
  ReportsView,
  SettingsView,
  UsersView,
} from './components/SecondaryViews';
import {
  AddDeviceModal,
  AddUserModal,
  ControlConfirmModal,
  EmergencyDispatchModal,
  ImportDevicesModal,
  InoCodeModal,
  InvoiceModal,
} from './components/Modals';

const DEFAULT_RECIPIENTS: EmergencyRecipient[] = [
  {
    id: 'rec_primary',
    name: 'Primary Operations Admin',
    role: 'Admin',
    site: 'ALL',
    whatsapp: '+919848012345',
    sms: '+919848012345',
    email: 'kunapareddyjagadeeshkumar@gmail.com',
    channels: { whatsapp: true, sms: true, email: true },
    enabled: true,
  },
  {
    id: 'rec_bhimavaram',
    name: 'Bhimavaram Grid Shift Engineer',
    role: 'Field Engineer',
    site: 'Bhimavaram',
    whatsapp: '+919849054321',
    sms: '+919849054321',
    email: 'bhimavaram-ops@kgpinovation.com',
    channels: { whatsapp: true, sms: true, email: true },
    enabled: true,
  },
];

const VIEW_META: Record<AppView, { title: string; subtitle: string }> = {
  overview: {
    title: 'Fleet Overview',
    subtitle: 'Real-time devices, power availability, battery supply & live metrics',
  },
  map: {
    title: 'Live Fleet Location Map',
    subtitle: 'Google Maps telemetry pins, live mobile trackers & site power failover',
  },
  sheet: {
    title: 'Live Telemetry & Power Sheet',
    subtitle: 'Synchronized fleet spreadsheet with coordinates, supply state, battery % & CSV export',
  },
  notifications: {
    title: 'Power & Battery Notifications',
    subtitle: 'Mains outage alerts, automatic battery backup switchovers & grid simulation',
  },
  emergency: {
    title: 'Emergency Alerts (WhatsApp · SMS · Email)',
    subtitle: 'Multi-channel emergency alert routing, recipients & delivery logs for all devices',
  },
  devices: {
    title: 'All Devices Registry',
    subtitle: 'Hardware inventory, JSON import/export & remote commands',
  },
  detail: {
    title: 'Device Detail & Telemetry',
    subtitle: 'Individual live readings, GPS location, battery backup & control actions',
  },
  analytics: {
    title: 'Fleet Analytics',
    subtitle: 'Historical sensor curves, power backup distribution & site battery health',
  },
  reports: {
    title: 'Reports & Billing',
    subtitle: 'Energy billing statements and fleet-wide monitoring summaries',
  },
  ota: {
    title: 'OTA Firmware Updates',
    subtitle: 'Over-the-air firmware deployment & progress tracking',
  },
  logs: {
    title: 'Audit Logs',
    subtitle: 'Traceable control actions, reboots, OTA rollouts & power transitions',
  },
  users: {
    title: 'Users & Roles',
    subtitle: 'Role-based access permissions across operators and sites',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Live MQTT WebSocket telemetry & energy billing configuration',
  },
};

export default function App() {
  const [devices, setDevices] = useState<Device[]>(() => createSeedDevices());
  const [notifications, setNotifications] = useState<PowerNotification[]>(() =>
    createInitialPowerNotifications(devices)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserAccount[]>(INITIAL_USERS);
  const [currentUserId, setCurrentUserId] = useState<string>('u1');

  const [view, setView] = useState<AppView>('overview');
  const [currentDeviceId, setCurrentDeviceId] = useState<string>('');
  const [mapFocusDeviceId, setMapFocusDeviceId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [simMode, setSimMode] = useState(true);
  const [mqttConnected, setMqttConnected] = useState(false);
  const mqttRef = useRef<MqttClient | null>(null);

  const [tariffRate, setTariffRate] = useState(7.5);
  const [fixedCharge, setFixedCharge] = useState(25);
  const [otaProgressMap, setOtaProgressMap] = useState<Record<string, number>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Backend Statistics, Built-in MQTT Server & Monthly Reports State
  const [backendStats, setBackendStats] = useState<BackendStatsSummary | null>(null);
  const [selectedBackendMonth, setSelectedBackendMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [backendMonthlyReports, setBackendMonthlyReports] = useState<MonthlyDeviceReport[]>([]);
  const devicesRef = useRef<Device[]>(devices);
  devicesRef.current = devices;

  // Modals state
  const [controlTarget, setControlTarget] = useState<{
    deviceId: string;
    mode: ControlMode;
    label: string;
  } | null>(null);
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [inoDevice, setInoDevice] = useState<Device | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [invoiceTarget, setInvoiceTarget] = useState<{
    device: Device;
    month: string;
  } | null>(null);
  const [confirmReboot, setConfirmReboot] = useState<{
    mode: 'single' | 'all';
    deviceId?: string;
    label: string;
  } | null>(null);

  // Emergency WhatsApp, SMS & Email Alert State
  const [recipients, setRecipients] = useState<EmergencyRecipient[]>(() => {
    try {
      const saved = localStorage.getItem('kgp_emergency_recipients_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_RECIPIENTS;
  });

  const [deviceAlertMap, setDeviceAlertMap] = useState<Record<string, DeviceAlertSettings>>(() => {
    try {
      const saved = localStorage.getItem('kgp_device_alerts_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const [gatewayStatus, setGatewayStatus] = useState<AlertGatewayStatus>({
    whatsapp: { configured: false, provider: 'Checking server...' },
    sms: { configured: false, provider: 'Checking server...' },
    email: { configured: false, provider: 'Checking server...' },
  });
  const [dispatchLogs, setDispatchLogs] = useState<EmergencyDispatchLog[]>([]);
  const [emergencyModal, setEmergencyModal] = useState<{
    device: Device;
    trigger: string;
  } | null>(null);
  const autoCooldownRef = useRef<Record<string, number>>({});

  const currentUser = users.find((u) => u.id === currentUserId) || users[0];

  const can = useCallback(
    (perm: 'control' | 'ota' | 'billing' | 'users'): boolean => {
      if (currentUser.role === 'Admin') return true;
      if (currentUser.role === 'Operator') return perm === 'control' || perm === 'billing';
      return false;
    },
    [currentUser.role]
  );

  const addToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = uid('toast');
      setToasts((prev) => [{ id, message, tone }, ...prev].slice(0, 5));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const addAuditLog = useCallback(
    (device: string, action: string, reason: string, userOverride?: string) => {
      const entry: AuditLog = {
        id: uid('log'),
        time: new Date().toLocaleString(),
        device,
        user: userOverride || `${currentUser.name} (${currentUser.role})`,
        action,
        reason,
      };
      setAuditLogs((prev) => [entry, ...prev].slice(0, 200));
    },
    [currentUser.name, currentUser.role]
  );

  // Listen for Google Maps quota / auth exhaustion event
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Persist safe emergency contacts & per-device channel toggles
  useEffect(() => {
    try {
      localStorage.setItem('kgp_emergency_recipients_v1', JSON.stringify(recipients));
    } catch {
      // ignore
    }
  }, [recipients]);

  useEffect(() => {
    try {
      localStorage.setItem('kgp_device_alerts_v1', JSON.stringify(deviceAlertMap));
    } catch {
      // ignore
    }
  }, [deviceAlertMap]);

  const refreshGatewayStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/alerts/status');
      if (resp.ok) {
        const data = (await resp.json()) as { gateway?: AlertGatewayStatus };
        if (data.gateway) setGatewayStatus(data.gateway);
      }
      const logsResp = await fetch('/api/alerts/logs');
      if (logsResp.ok) {
        const logsData = (await logsResp.json()) as { logs?: EmergencyDispatchLog[] };
        if (logsData.logs) setDispatchLogs(logsData.logs);
      }
    } catch {
      // ignore initial offline check
    }
  }, []);

  useEffect(() => {
    void refreshGatewayStatus();
  }, [refreshGatewayStatus]);

  const serializeDevicesForBackend = useCallback((list: Device[]) => {
    return list.map((d) => {
      const t = typeInfo(d.type);
      const energyKwh = t.energyMetric ? Number(d.values[t.energyMetric] || 0) : 0;
      return {
        id: d.id,
        name: d.name,
        type: d.type,
        location: d.location,
        placeName: d.placeName || d.location,
        status: d.status,
        mainsAvailable: d.mainsAvailable,
        powerSource: d.powerSource,
        batteryPct: d.batteryPct,
        energyKwh,
        uptime: d.uptime,
        rebootCount: d.rebootCount ?? 0,
        otaStatus: d.otaStatus || 'idle',
        restartStatus: d.restartStatus || (d.status === 'online' ? 'running' : 'offline'),
        lat: d.lat,
        lng: d.lng,
      };
    });
  }, []);

  const fetchMonthlyReports = useCallback(async (monthKey: string) => {
    try {
      const resp = await fetch(`/api/reports/monthly?month=${encodeURIComponent(monthKey)}`);
      if (resp.ok) {
        const data = (await resp.json()) as { reports?: MonthlyDeviceReport[] };
        if (data.reports) setBackendMonthlyReports(data.reports);
      }
    } catch {
      // ignore offline polling failure
    }
  }, []);

  const pushStatsToBackend = useCallback(
    async (listOverride?: Device[], silent = false) => {
      try {
        const payloadDevices = serializeDevicesForBackend(listOverride || devicesRef.current);
        const resp = await fetch('/api/stats/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            devices: payloadDevices,
            tariffRate,
            fixedCharge,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { summary?: BackendStatsSummary };
          if (data.summary) setBackendStats(data.summary);
          await fetchMonthlyReports(selectedBackendMonth);
          if (!silent) {
            addToast('Pushed live fleet statistics snapshot to backend.', 'ok');
          }
        }
      } catch {
        if (!silent) addToast('Failed to push stats to backend.', 'err');
      }
    },
    [serializeDevicesForBackend, tariffRate, fixedCharge, fetchMonthlyReports, selectedBackendMonth, addToast]
  );

  const handleGenerateBackendMonthlyReport = useCallback(
    async (monthKey: string) => {
      try {
        const resp = await fetch('/api/reports/monthly/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            month: monthKey,
            tariffRate,
            fixedCharge,
            devices: serializeDevicesForBackend(devicesRef.current),
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { reports?: MonthlyDeviceReport[] };
          if (data.reports) setBackendMonthlyReports(data.reports);
          addAuditLog('REPORTS', `Generated backend monthly report (${monthKey})`, 'Backend ledger sync');
          addToast(`Synced backend monthly report for ${monthKey}.`, 'ok');
        }
      } catch {
        addToast('Failed to generate backend monthly report.', 'err');
      }
    },
    [tariffRate, fixedCharge, serializeDevicesForBackend, addAuditLog, addToast]
  );

  const handlePublishMqttTest = useCallback(async () => {
    try {
      const resp = await fetch('/api/mqtt/publish-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: 'devices/bhimavaram-node-01/telemetry',
          payload: {
            device: devicesRef.current[0]?.name || 'MQTT-SERVER-TEST',
            location: devicesRef.current[0]?.location || 'Bhimavaram',
            mainsAvailable: true,
            batteryPct: 98,
            lat: devicesRef.current[0]?.lat || 16.5449,
            lng: devicesRef.current[0]?.lng || 81.5212,
            timestamp: new Date().toISOString(),
          },
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { summary?: BackendStatsSummary };
        if (data.summary) setBackendStats(data.summary);
        addToast('Published live test payload to built-in MQTT server.', 'ok');
      }
    } catch {
      addToast('Failed to publish MQTT test message.', 'err');
    }
  }, [addToast]);

  // Initial backend stats sync + 15s background push for statistics & monthly reports
  useEffect(() => {
    void pushStatsToBackend(devicesRef.current, true);
    const timer = window.setInterval(() => {
      void pushStatsToBackend(devicesRef.current, true);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [pushStatsToBackend]);

  useEffect(() => {
    void fetchMonthlyReports(selectedBackendMonth);
  }, [selectedBackendMonth, fetchMonthlyReports]);

  const getDeviceAlertConfig = useCallback(
    (deviceId: string): DeviceAlertSettings =>
      deviceAlertMap[deviceId] || {
        autoAlert: true,
        whatsapp: true,
        sms: true,
        email: true,
      },
    [deviceAlertMap]
  );

  const dispatchEmergencyAlert = useCallback(
    async (opts: {
      device: Device;
      trigger: string;
      severity: 'critical' | 'warning' | 'test';
      channels?: AlertChannel[];
      whatsappNumbers?: string[];
      smsNumbers?: string[];
      emails?: string[];
      message?: string;
      quiet?: boolean;
    }) => {
      const cfg = getDeviceAlertConfig(opts.device.id);
      const channels =
        opts.channels ||
        (['whatsapp', 'sms', 'email'] as AlertChannel[]).filter((c) => cfg[c]);
      if (channels.length === 0) return;

      const matched = recipients.filter(
        (r) => r.enabled && (r.site === 'ALL' || r.site === opts.device.location)
      );
      const activeContacts = matched.length > 0 ? matched : recipients.filter((r) => r.enabled);

      const whatsappNumbers =
        opts.whatsappNumbers ||
        activeContacts
          .filter((r) => r.channels.whatsapp && r.whatsapp)
          .map((r) => r.whatsapp);
      const smsNumbers =
        opts.smsNumbers ||
        activeContacts.filter((r) => r.channels.sms && r.sms).map((r) => r.sms);
      const emails =
        opts.emails ||
        activeContacts.filter((r) => r.channels.email && r.email).map((r) => r.email);

      try {
        const resp = await fetch('/api/alerts/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: opts.device.id,
            deviceName: opts.device.name,
            location: opts.device.location,
            lat: opts.device.lat,
            lng: opts.device.lng,
            batteryPct: opts.device.batteryPct,
            mainsAvailable: opts.device.mainsAvailable,
            powerSource: opts.device.powerSource,
            trigger: opts.trigger,
            severity: opts.severity,
            channels,
            recipients: {
              whatsapp: whatsappNumbers,
              sms: smsNumbers,
              email: emails,
            },
            message: opts.message || '',
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            log?: EmergencyDispatchLog;
            gateway?: AlertGatewayStatus;
          };
          if (data.gateway) setGatewayStatus(data.gateway);
          if (data.log) {
            setDispatchLogs((prev) => [data.log!, ...prev].slice(0, 150));
            const deliveredCount = data.log.results.filter((r) => r.status === 'delivered').length;
            addAuditLog(
              opts.device.name,
              `Emergency Alert (${channels.join(', ').toUpperCase()})`,
              `${opts.trigger} — ${deliveredCount}/${data.log.results.length} delivered`
            );
            if (!opts.quiet) {
              addToast(
                deliveredCount > 0
                  ? `Emergency alert sent via ${channels.join('/')} for ${opts.device.name}.`
                  : `Emergency alert logged for ${opts.device.name} (configure Twilio/SMTP Secrets for live delivery).`,
                deliveredCount > 0 ? 'ok' : 'info'
              );
            }
          }
        }
      } catch {
        if (!opts.quiet) {
          addToast('Failed to reach emergency alert server endpoint.', 'err');
        }
      }
    },
    [getDeviceAlertConfig, recipients, addAuditLog, addToast]
  );

  const maybeAutoDispatch = useCallback(
    (device: Device, triggerKey: string, triggerLabel: string, severity: 'critical' | 'warning') => {
      const cfg = getDeviceAlertConfig(device.id);
      if (!cfg.autoAlert) return;
      const cacheKey = `${device.id}_${triggerKey}`;
      const now = Date.now();
      const last = autoCooldownRef.current[cacheKey] || 0;
      if (now - last < 120_000) return;
      autoCooldownRef.current[cacheKey] = now;
      void dispatchEmergencyAlert({
        device,
        trigger: triggerLabel,
        severity,
        quiet: true,
      });
    },
    [getDeviceAlertConfig, dispatchEmergencyAlert]
  );

  // Fleet 3s telemetry + mobile GPS + battery backup simulation loop
  useEffect(() => {
    if (!simMode) return;
    const timer = window.setInterval(() => {
      setDevices((prev) => {
        const { devices: nextDevices, newNotifications } = stepFleetSimulation(prev);
        if (newNotifications.length > 0) {
          setNotifications((nPrev) => [...newNotifications, ...nPrev].slice(0, 150));
          newNotifications.forEach((n) => {
            addToast(
              n.message,
              n.kind === 'battery_depleted' || n.kind === 'battery_critical' ? 'err' : 'warn'
            );
            const dev = nextDevices.find((d) => d.id === n.deviceId);
            if (dev) {
              maybeAutoDispatch(
                dev,
                n.kind,
                n.message,
                n.kind === 'battery_depleted' || n.kind === 'battery_critical'
                  ? 'critical'
                  : 'warning'
              );
            }
          });
        }
        nextDevices.forEach((d) => {
          if (deviceHasAlert(d)) {
            const t = typeInfo(d.type);
            maybeAutoDispatch(
              d,
              'sensor_emergency',
              `${t.primaryLabel} threshold alert (${d.values[t.primary]} ${t.primaryUnit})`,
              'critical'
            );
          }
        });
        return nextDevices;
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [simMode, addToast, maybeAutoDispatch]);

  // Clean up MQTT client on unmount
  useEffect(() => {
    return () => {
      if (mqttRef.current) {
        mqttRef.current.end(true);
        mqttRef.current = null;
      }
    };
  }, []);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const handleNavigate = (nextView: AppView) => {
    setView(nextView);
    setMobileMenuOpen(false);
  };

  const handleOpenDetail = (id: string) => {
    setCurrentDeviceId(id);
    setView('detail');
    setMobileMenuOpen(false);
  };

  const handleLocateOnMap = (id: string) => {
    setMapFocusDeviceId(id);
    setView('map');
    setMobileMenuOpen(false);
  };

  /* ======================== POWER & BATTERY FAILOVER ======================== */
  const handleToggleMains = useCallback(
    (deviceId: string) => {
      if (!can('control')) {
        addToast('Viewers cannot toggle mains power state.', 'warn');
        return;
      }
      setDevices((prev) => {
        const target = prev.find((d) => d.id === deviceId);
        if (!target) return prev;
        const nextAvail = !target.mainsAvailable;
        const { device: updated, notification } = applyMainsChange(target, nextAvail);
        setNotifications((nPrev) => [notification, ...nPrev].slice(0, 150));
        addToast(
          nextAvail
            ? `${updated.name}: Mains restored — charging battery (${Math.round(updated.batteryPct)}%).`
            : `${updated.name}: No mains power — switched to Battery Supply (${Math.round(updated.batteryPct)}%).`,
          nextAvail ? 'ok' : 'warn'
        );
        addAuditLog(
          updated.name,
          nextAvail ? 'Mains Power Restored' : 'Mains Power Cut -> Battery Supply',
          'Operator power availability test'
        );
        if (!nextAvail) {
          maybeAutoDispatch(
            updated,
            'mains_lost',
            `Mains Power Cut — Switched to Battery (${Math.round(updated.batteryPct)}%)`,
            updated.batteryPct <= 25 ? 'critical' : 'warning'
          );
        }
        return prev.map((d) => (d.id === deviceId ? updated : d));
      });
    },
    [can, addToast, addAuditLog, maybeAutoDispatch]
  );

  const handleToggleSiteMains = useCallback(
    (site: string, available: boolean) => {
      if (!can('control')) {
        addToast('Viewers cannot modify site power availability.', 'warn');
        return;
      }
      setDevices((prev) => {
        const createdNotifs: PowerNotification[] = [];
        let changedCount = 0;

        const nextDevices = prev.map((d) => {
          const match = site === 'ALL' || d.location === site;
          if (!match || d.mainsAvailable === available) return d;
          changedCount += 1;
          const { device: updated, notification } = applyMainsChange(d, available);
          createdNotifs.push(notification);
          return updated;
        });

        if (changedCount === 0) {
          addToast(
            `${site === 'ALL' ? 'All sites' : site} already have mains ${
              available ? 'available' : 'cut off'
            }.`,
            'info'
          );
          return prev;
        }

        setNotifications((nPrev) => [...createdNotifs, ...nPrev].slice(0, 150));
        const siteLabel = site === 'ALL' ? 'All Sites' : site;
        addToast(
          available
            ? `${siteLabel}: Mains power restored across ${changedCount} device(s).`
            : `${siteLabel}: Mains power unavailable — ${changedCount} device(s) running on Battery Supply.`,
          available ? 'ok' : 'warn'
        );
        addAuditLog(
          siteLabel,
          available ? `Site Mains Restored (${changedCount})` : `Site Outage -> Battery Backup (${changedCount})`,
          'Grid power availability simulation'
        );
        if (!available) {
          const firstAffected = nextDevices.find(
            (d) => (site === 'ALL' || d.location === site) && !d.mainsAvailable
          );
          if (firstAffected) {
            maybeAutoDispatch(
              firstAffected,
              `site_outage_${siteLabel}`,
              `Site Grid Power Outage at ${siteLabel} (${changedCount} devices switched to Battery Supply)`,
              'critical'
            );
          }
        }
        return nextDevices;
      });
    },
    [can, addToast, addAuditLog, maybeAutoDispatch]
  );

  /* ======================== DEVICE CONTROL & REBOOT ======================== */
  const handleConfirmControl = (reason: string) => {
    if (!controlTarget) return;
    const { deviceId, mode, label } = controlTarget;
    setDevices((prev) =>
      prev.map((d) => {
        if (d.id !== deviceId) return d;
        const next: Device = { ...d, mode, values: { ...d.values } };
        if (mode === 'manual_off') {
          next.power = 'off';
          if ('current' in next.values) next.values.current = 0;
          if ('load' in next.values) next.values.load = 0;
          if ('valveStatus' in next.values) next.values.valveStatus = 'Closed';
          if ('pump' in next.values) next.values.pump = 'Idle';
        } else if (mode === 'manual_on') {
          next.power = 'on';
          if ('valveStatus' in next.values) next.values.valveStatus = 'Open';
          if ('pump' in next.values) next.values.pump = 'Running';
        } else {
          next.power = 'on';
        }
        return next;
      })
    );
    const dev = devices.find((d) => d.id === deviceId);
    if (dev) {
      addAuditLog(dev.name, `Mode -> ${label}`, reason);
      addToast(`${dev.name} changed to ${label}.`, 'ok');
    }
    setControlTarget(null);
  };

  const handleRequestReboot = (deviceId: string) => {
    const dev = devices.find((d) => d.id === deviceId);
    if (!dev || !can('control')) return;
    setConfirmReboot({
      mode: 'single',
      deviceId,
      label: `Send remote reboot command to ${dev.name} over ${dev.conn}?`,
    });
  };

  const handleRequestRebootAll = () => {
    if (!can('control')) return;
    setConfirmReboot({
      mode: 'all',
      label: `Reboot all ${devices.length} devices across the fleet?`,
    });
  };

  const handleExecuteReboot = () => {
    if (!confirmReboot) return;
    const nowTime = new Date().toLocaleTimeString('en-IN');
    if (confirmReboot.mode === 'single' && confirmReboot.deviceId) {
      const id = confirmReboot.deviceId;
      const dev = devices.find((d) => d.id === id);
      if (dev) {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: 'offline',
                  restartStatus: 'restarting',
                  lastRestartAt: nowTime,
                  lastRestartReason: 'Operator remote reboot',
                  rebootCount: (d.rebootCount ?? 0) + 1,
                }
              : d
          )
        );
        addAuditLog(dev.name, 'Remote Reboot', 'Operator remote command');
        addToast(`Restarting ${dev.name}...`, 'info');
        window.setTimeout(() => {
          setDevices((prev) =>
            prev.map((d) => (d.id === id ? { ...d, restartStatus: 'booting' } : d))
          );
        }, 1200);
        window.setTimeout(() => {
          setDevices((prev) =>
            prev.map((d) =>
              d.id === id && d.batteryPct > 0
                ? {
                    ...d,
                    status: 'online',
                    restartStatus: 'running',
                    powerSource: d.mainsAvailable ? 'mains' : 'battery',
                  }
                : d
            )
          );
          addToast(`${dev.name} restarted and came back online.`, 'ok');
        }, 2800);
      }
    } else {
      setDevices((prev) =>
        prev.map((d) =>
          d.batteryPct > 0
            ? {
                ...d,
                status: 'offline',
                restartStatus: 'restarting',
                lastRestartAt: nowTime,
                lastRestartReason: 'Fleet bulk reboot',
                rebootCount: (d.rebootCount ?? 0) + 1,
              }
            : d
        )
      );
      addAuditLog('ALL DEVICES', 'Fleet Bulk Reboot', 'Operator bulk reboot command');
      addToast(`Restarting ${devices.length} devices across the fleet...`, 'info');
      window.setTimeout(() => {
        setDevices((prev) =>
          prev.map((d) => (d.batteryPct > 0 ? { ...d, restartStatus: 'booting' } : d))
        );
      }, 1200);
      window.setTimeout(() => {
        setDevices((prev) =>
          prev.map((d) =>
            d.batteryPct > 0
              ? {
                  ...d,
                  status: 'online',
                  restartStatus: 'running',
                  powerSource: d.mainsAvailable ? 'mains' : 'battery',
                }
              : d
          )
        );
        addToast('All eligible fleet devices restarted and online.', 'ok');
      }, 2800);
    }
    setConfirmReboot(null);
  };

  /* ======================== OTA FIRMWARE ======================== */
  const handlePushOta = useCallback(
    (deviceId: string, targetVersionOverride?: string, sourceLabel?: string) => {
      if (!can('ota')) {
        addToast('Only Admins can push OTA firmware updates.', 'warn');
        return;
      }
      const target = devices.find((d) => d.id === deviceId);
      const nextFw = targetVersionOverride?.trim() || target?.latestFw || target?.fw;
      if (!target || !nextFw || otaProgressMap[deviceId] !== undefined) return;

      setOtaProgressMap((prev) => ({ ...prev, [deviceId]: 12 }));
      setDevices((prev) =>
        prev.map((d) => (d.id === deviceId ? { ...d, otaStatus: 'uploading' } : d))
      );

      let pct = 12;
      const timer = window.setInterval(() => {
        pct += 18;
        if (pct < 60) {
          setOtaProgressMap((prev) => ({ ...prev, [deviceId]: pct }));
          setDevices((prev) =>
            prev.map((d) => (d.id === deviceId ? { ...d, otaStatus: 'uploading' } : d))
          );
        } else if (pct < 82) {
          setOtaProgressMap((prev) => ({ ...prev, [deviceId]: pct }));
          setDevices((prev) =>
            prev.map((d) => (d.id === deviceId ? { ...d, otaStatus: 'verifying' } : d))
          );
        } else if (pct < 100) {
          setOtaProgressMap((prev) => ({ ...prev, [deviceId]: pct }));
          setDevices((prev) =>
            prev.map((d) =>
              d.id === deviceId
                ? { ...d, otaStatus: 'restarting', restartStatus: 'restarting', status: 'offline' }
                : d
            )
          );
        } else {
          window.clearInterval(timer);
          setOtaProgressMap((prev) => {
            const copy = { ...prev };
            delete copy[deviceId];
            return copy;
          });
          const nowStr = new Date().toLocaleTimeString('en-IN');
          setDevices((prev) =>
            prev.map((d) =>
              d.id === deviceId
                ? {
                    ...d,
                    fw: nextFw,
                    latestFw: nextFw,
                    otaStatus: 'updated',
                    status: d.batteryPct > 0 ? 'online' : 'offline',
                    restartStatus: d.batteryPct > 0 ? 'running' : 'offline',
                    lastRestartAt: nowStr,
                    lastRestartReason: `OTA update -> ${nextFw}`,
                    rebootCount: (d.rebootCount ?? 0) + 1,
                  }
                : d
            )
          );
          addAuditLog(
            target.name,
            `OTA Update -> ${nextFw}`,
            sourceLabel || 'Over-the-air rollout + device restart'
          );
          addToast(`${target.name} updated to ${nextFw} and restarted successfully.`, 'ok');
        }
      }, 420);
    },
    [can, devices, otaProgressMap, addAuditLog, addToast]
  );

  const handlePushAllOta = () => {
    if (!can('ota')) return;
    const eligible = devices.filter((d) => d.fw && d.latestFw && d.fw !== d.latestFw);
    if (!eligible.length) {
      addToast('All devices are already running latest firmware.', 'info');
      return;
    }
    eligible.forEach((d) => handlePushOta(d.id));
    addToast(`Started OTA rollout for ${eligible.length} devices.`, 'info');
  };

  const handleUpdateDeviceMedia = useCallback(
    (deviceId: string, patch: Partial<Device>) => {
      setDevices((prev) =>
        prev.map((d) => (d.id === deviceId ? { ...d, ...patch } : d))
      );
      const dev = devicesRef.current.find((d) => d.id === deviceId);
      if (dev && patch.placeName) {
        addAuditLog(dev.name, 'Place Identification Updated', patch.placeName);
      }
      if (dev && patch.photo) {
        addAuditLog(
          dev.name,
          'Device Photo Uploaded',
          `${patch.photoGpsSource || 'Live Device GPS'} (${(patch.lat ?? dev.lat).toFixed(5)}, ${(patch.lng ?? dev.lng).toFixed(5)})`
        );
      }
    },
    [addAuditLog]
  );

  /* ======================== ADD / IMPORT / EXPORT DEVICES ======================== */
  const handleAddDevice = (payload: {
    type: string;
    name: string;
    location: string;
    placeName: string;
    vendor: string;
    conn: 'WiFi' | 'LTE';
    topic: string;
    lat: number;
    lng: number;
    mainsAvailable: boolean;
    photo?: string;
    photoCapturedAt?: string;
    photoGpsSource?: 'EXIF GPS' | 'Live Device GPS';
  }) => {
    const t = typeInfo(payload.type);
    const values: Record<string, number | string> = {};
    t.metrics.forEach((m) => {
      values[m.k] = m.text ? 'Normal' : 0;
    });
    const batteryPct = payload.mainsAvailable ? 98 : 82;
    const nowStr = new Date().toLocaleTimeString();

    const newDev: Device = {
      id: uid('dev'),
      type: payload.type,
      name: payload.name,
      location: payload.location,
      placeName: payload.placeName,
      vendor: payload.vendor,
      conn: payload.conn,
      status: 'online',
      power: 'on',
      mode: t.controllable ? 'auto' : undefined,
      fw: 'v1.0.0',
      latestFw: 'v1.0.0',
      otaStatus: 'idle',
      restartStatus: 'running',
      lastRestartAt: nowStr,
      lastRestartReason: 'Initial commissioning',
      rebootCount: 0,
      topic: payload.topic || `devices/${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/telemetry`,
      photo: payload.photo,
      photoCapturedAt: payload.photoCapturedAt,
      photoGpsSource: payload.photoGpsSource,
      lat: payload.lat,
      lng: payload.lng,
      isMobile: payload.type === 'gps_tracker' || payload.type === 'fleet_gateway',
      mainsAvailable: payload.mainsAvailable,
      powerSource: payload.mainsAvailable ? 'mains' : 'battery',
      batteryPct,
      batteryVoltage: estimateBatteryVoltage(batteryPct),
      backupRuntimeMins: estimateBackupMinutes(batteryPct, payload.type),
      lastPowerEvent: payload.mainsAvailable
        ? 'Operating on Mains Power'
        : 'No Mains Power · Initialized on Battery Supply',
      lastPowerEventAt: nowStr,
      values,
      history: Array(24).fill(0),
      dailyEnergy: Array(14).fill(0),
      uptime: 100,
    };

    setDevices((prev) => [newDev, ...prev]);
    if (!payload.mainsAvailable) {
      setNotifications((prev) => [
        {
          id: uid('notif'),
          timestamp: new Date().toLocaleString(),
          deviceId: newDev.id,
          deviceName: newDev.name,
          location: newDev.location,
          kind: 'mains_lost',
          mainsAvailable: false,
          powerSource: 'battery',
          batteryPct,
          message: `${newDev.name} added without mains power — operating on Battery Supply (${batteryPct}%).`,
          read: false,
        },
        ...prev,
      ]);
    }
    addAuditLog(newDev.name, 'Device Added', `Registered at ${newDev.placeName || newDev.location} (${newDev.lat.toFixed(4)}, ${newDev.lng.toFixed(4)})`);
    addToast(`Added ${newDev.name} and generated Arduino .ino sketch.`, 'ok');
    setShowAddDevice(false);
    setInoDevice(newDev);
  };

  const downloadFile = (filename: string, content: string, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    downloadFile('kgp-iot-devices-export.json', JSON.stringify(devices, null, 2));
    addToast(`Exported ${devices.length} devices to JSON.`, 'ok');
  };

  const handleDownloadTemplate = () => {
    const sample = [
      {
        type: 'street_light',
        name: 'NEW-STREET-LIGHT-01',
        location: 'Bhimavaram',
        vendor: 'Signify',
        conn: 'WiFi',
        lat: 16.545,
        lng: 81.522,
        mainsAvailable: true,
        batteryPct: 95,
      },
    ];
    downloadFile('kgp-iot-import-template.json', JSON.stringify(sample, null, 2));
    addToast('Downloaded import JSON template.', 'info');
  };

  const handleImportDevices = (rawJson: string): string | null => {
    try {
      const parsed = JSON.parse(rawJson);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const imported: Device[] = [];
      const nowStr = new Date().toLocaleTimeString();

      list.forEach((item) => {
        if (!item || typeof item !== 'object' || !item.name || !item.type || !item.location) return;
        const t = typeInfo(item.type);
        const bat = typeof item.batteryPct === 'number' ? item.batteryPct : 92;
        const mains = item.mainsAvailable !== false;
        const values: Record<string, number | string> = { ...(item.values || {}) };
        t.metrics.forEach((m) => {
          if (values[m.k] === undefined) values[m.k] = m.text ? 'Normal' : 0;
        });

        imported.push({
          id: uid('dev'),
          type: item.type,
          name: String(item.name).toUpperCase(),
          location: String(item.location),
          vendor: String(item.vendor || 'Imported'),
          conn: item.conn === 'LTE' ? 'LTE' : 'WiFi',
          status: 'online',
          power: 'on',
          mode: t.controllable ? 'auto' : undefined,
          fw: item.fw || 'v1.0.0',
          latestFw: item.latestFw || 'v1.0.0',
          topic: item.topic || '',
          lat: typeof item.lat === 'number' ? item.lat : 16.5449 + (Math.random() * 0.01 - 0.005),
          lng: typeof item.lng === 'number' ? item.lng : 81.5212 + (Math.random() * 0.01 - 0.005),
          mainsAvailable: mains,
          powerSource: mains ? 'mains' : 'battery',
          batteryPct: bat,
          batteryVoltage: estimateBatteryVoltage(bat),
          backupRuntimeMins: estimateBackupMinutes(bat, item.type),
          lastPowerEvent: mains ? 'Imported · Mains Power' : 'Imported · Battery Supply',
          lastPowerEventAt: nowStr,
          values,
          history: Array(24).fill(0),
          dailyEnergy: Array(14).fill(0),
          uptime: 99,
        });
      });

      if (!imported.length) {
        return 'No valid device objects found (require type, name, location).';
      }
      setDevices((prev) => [...imported, ...prev]);
      addAuditLog('IMPORT', `Imported ${imported.length} device(s)`, 'JSON fleet import');
      addToast(`Imported ${imported.length} device(s) into console.`, 'ok');
      setShowImport(false);
      return null;
    } catch {
      return 'Invalid JSON format. Please check syntax and try again.';
    }
  };

  /* ======================== MQTT CONNECTION ======================== */
  const handleConnectMqtt = (url: string, username: string, password: string, topic: string) => {
    if (!url.trim()) {
      addToast('Enter a valid WebSocket MQTT broker URL (wss://...).', 'warn');
      return;
    }
    if (mqttRef.current) {
      mqttRef.current.end(true);
      mqttRef.current = null;
    }
    try {
      const client = mqtt.connect(url.trim(), {
        username: username.trim() || undefined,
        password: password || undefined,
        reconnectPeriod: 5000,
      });
      mqttRef.current = client;

      client.on('connect', () => {
        setMqttConnected(true);
        setSimMode(false);
        client.subscribe(topic.trim() || 'devices/+/telemetry');
        addToast('Connected to live MQTT broker.', 'ok');
      });

      client.on('error', () => {
        addToast('MQTT connection error — verify broker URL and credentials.', 'err');
      });

      client.on('close', () => {
        setMqttConnected(false);
      });

      client.on('message', (msgTopic, payload) => {
        try {
          const data = JSON.parse(payload.toString());
          setDevices((prev) => {
            const idx = prev.findIndex(
              (d) =>
                (d.topic && d.topic === msgTopic) ||
                (data.device && d.name.toLowerCase() === String(data.device).toLowerCase())
            );
            if (idx === -1) return prev;
            const target = prev[idx];
            let nextDev: Device = {
              ...target,
              status: 'online',
              values: { ...target.values, ...(data.values || {}) },
              history: [...target.history],
            };
            if (typeof data.lat === 'number') nextDev.lat = data.lat;
            if (typeof data.lng === 'number') nextDev.lng = data.lng;
            if (typeof data.batteryPct === 'number') {
              nextDev.batteryPct = Math.max(0, Math.min(100, data.batteryPct));
              nextDev.batteryVoltage = estimateBatteryVoltage(nextDev.batteryPct);
              nextDev.backupRuntimeMins = estimateBackupMinutes(nextDev.batteryPct, nextDev.type);
            }
            if (typeof data.mainsAvailable === 'boolean' && data.mainsAvailable !== target.mainsAvailable) {
              const res = applyMainsChange(nextDev, data.mainsAvailable);
              nextDev = res.device;
              setNotifications((nPrev) => [res.notification, ...nPrev].slice(0, 150));
              addToast(res.notification.message, data.mainsAvailable ? 'ok' : 'warn');
            }
            const t = typeInfo(nextDev.type);
            const pv = nextDev.values[t.primary];
            if (typeof pv === 'number') {
              nextDev.history.push(pv);
              if (nextDev.history.length > 24) nextDev.history.shift();
            }
            const nextList = [...prev];
            nextList[idx] = nextDev;
            return nextList;
          });
        } catch {
          // Ignore malformed MQTT JSON frames
        }
      });
    } catch {
      addToast('Failed to initialize MQTT WebSocket client.', 'err');
    }
  };

  const handleConnectBuiltinMqtt = () => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const builtinUrl = `${proto}://${window.location.host}/mqtt`;
    handleConnectMqtt(builtinUrl, '', '', 'devices/+/telemetry');
  };

  const handleUseSimulation = () => {
    if (mqttRef.current) {
      mqttRef.current.end(true);
      mqttRef.current = null;
    }
    setMqttConnected(false);
    setSimMode(true);
    addToast('Switched back to live Simulation Mode.', 'info');
  };

  /* ======================== USERS ======================== */
  const handleCreateUser = (name: string, email: string, role: UserAccount['role'], password: string) => {
    const newUser: UserAccount = {
      id: uid('u'),
      name,
      email,
      role,
      locations: 'All',
      password,
    };
    setUsers((prev) => [...prev, newUser]);
    addAuditLog('USERS', `Created user ${name} (${role})`, 'User management');
    addToast(`User ${name} created.`, 'ok');
    setShowAddUser(false);
  };

  const handleRemoveUser = (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target || id === 'u1') return;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    if (currentUserId === id) setCurrentUserId('u1');
    addAuditLog('USERS', `Removed user ${target.name}`, 'User management');
    addToast(`Removed user ${target.name}.`, 'info');
  };

  const activeDevice = devices.find((d) => d.id === currentDeviceId) || devices[0];

  const navItems: Array<{
    section: 'Operations' | 'Administration';
    items: Array<{ id: AppView; label: string; icon: React.ReactNode; badge?: number }>;
  }> = [
    {
      section: 'Operations',
      items: [
        { id: 'overview', label: 'Fleet overview', icon: <LayoutGrid className="w-4 h-4" /> },
        { id: 'map', label: 'Live map', icon: <MapPin className="w-4 h-4" /> },
        { id: 'sheet', label: 'Live data sheet', icon: <Table2 className="w-4 h-4" /> },
        {
          id: 'notifications',
          label: 'Power & alerts',
          icon: <Bell className="w-4 h-4" />,
          badge: unreadNotifCount,
        },
        {
          id: 'emergency',
          label: 'WhatsApp · SMS · Mail',
          icon: <ShieldAlert className="w-4 h-4" />,
        },
        { id: 'devices', label: 'All devices', icon: <Cpu className="w-4 h-4" /> },
        { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
        { id: 'reports', label: 'Reports & billing', icon: <Receipt className="w-4 h-4" /> },
        { id: 'ota', label: 'OTA updates', icon: <Upload className="w-4 h-4" /> },
        { id: 'logs', label: 'Audit logs', icon: <History className="w-4 h-4" /> },
      ],
    },
    {
      section: 'Administration',
      items: [
        { id: 'users', label: 'Users & roles', icon: <Users className="w-4 h-4" /> },
        { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
      ],
    },
  ];

  const activeMeta = VIEW_META[view];
  const batteryCount = devices.filter((d) => d.powerSource === 'battery').length;

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#0C1524] text-slate-200 flex flex-col shrink-0 transition-transform duration-200 print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-4 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1F5BD8] text-white flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white leading-tight">KGP Inovation</div>
              <div className="text-[11px] text-slate-400">Unified IoT Console</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navItems.map((group) => (
            <div key={group.section}>
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.section}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive =
                    view === item.id || (view === 'detail' && item.id === 'overview');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                        isActive
                          ? 'bg-[#1F5BD8] text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums ${
                            isActive ? 'bg-white text-[#1F5BD8]' : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Live Fleet Power Summary Footer inside Sidebar */}
        <div className="p-3 m-3 rounded-xl bg-white/5 border border-white/10 text-[11px] space-y-1.5">
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5">
              <PlugZap className="w-3.5 h-3.5 text-emerald-400" />
              Mains Active
            </span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {devices.filter((d) => d.mainsAvailable).length}/{devices.length}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5">
              <BatteryWarning className="w-3.5 h-3.5 text-amber-400" />
              On Battery Backup
            </span>
            <span className="font-mono font-semibold text-amber-300 tabular-nums">
              {batteryCount}
            </span>
          </div>
          <div className="pt-1 border-t border-white/10 flex items-center justify-between text-slate-400">
            <span>Broker</span>
            <span className="font-mono text-emerald-400">
              {simMode ? 'SIM LIVE' : mqttConnected ? 'MQTT ON' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Case A Required Google Maps Quota Banner (persists at root across child routes) */}
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Topbar */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-slate-900 truncate">{activeMeta.title}</h1>
              <p className="text-xs text-slate-500 truncate hidden sm:block">{activeMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/api/export/portal-html"
              download="kgp-iot-console-portal.html"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              title="Download standalone self-contained HTML portal"
            >
              <Download className="w-3.5 h-3.5 text-[#1F5BD8]" />
              <span className="hidden md:inline">Download HTML</span>
            </a>

            <button
              type="button"
              onClick={() => handleNavigate('notifications')}
              className="relative px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              title="Power & Battery Portal Notifications"
            >
              <Bell className={`w-3.5 h-3.5 ${unreadNotifCount > 0 ? 'text-amber-600' : 'text-slate-500'}`} />
              <span className="hidden md:inline">Power Alerts</span>
              {unreadNotifCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono tabular-nums leading-none">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('settings')}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              <span>{simMode ? 'Simulation' : mqttConnected ? 'MQTT Live' : 'Offline'}</span>
            </button>

            <select
              aria-label="Active operator profile"
              value={currentUserId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCurrentUserId(nextId);
                const nextU = users.find((u) => u.id === nextId);
                if (nextU) addToast(`Signed in as ${nextU.name} (${nextU.role}).`, 'info');
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#1F5BD8]"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAddDevice(true)}
              className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add device</span>
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {view === 'overview' && (
            <OverviewView
              devices={devices}
              notifications={notifications}
              userName={currentUser.name}
              simMode={simMode}
              mqttConnected={mqttConnected}
              canControl={can('control')}
              onNavigate={handleNavigate}
              onOpenDetail={handleOpenDetail}
              onLocateOnMap={handleLocateOnMap}
              onToggleMains={handleToggleMains}
              onEmergencyAlert={(id) => {
                const dev = devices.find((d) => d.id === id);
                if (dev) {
                  setEmergencyModal({
                    device: dev,
                    trigger: !dev.mainsAvailable
                      ? 'Mains Power Unavailable (Operating on Battery)'
                      : 'Manual Emergency Notification',
                  });
                }
              }}
            />
          )}

          {view === 'map' && (
            <LiveDeviceMap
              devices={devices}
              focusDeviceId={mapFocusDeviceId}
              onClearFocus={() => setMapFocusDeviceId(null)}
              onToggleMains={handleToggleMains}
              onToggleSiteMains={handleToggleSiteMains}
              onOpenDetail={handleOpenDetail}
              onOpenSheet={() => handleNavigate('sheet')}
              onEmergencyAlert={(id) => {
                const dev = devices.find((d) => d.id === id);
                if (dev) {
                  setEmergencyModal({
                    device: dev,
                    trigger: !dev.mainsAvailable
                      ? 'Mains Power Unavailable (Operating on Battery)'
                      : 'Map Pin Emergency Alert',
                  });
                }
              }}
              canControl={can('control')}
              quotaExceeded={quotaExceeded}
            />
          )}

          {view === 'sheet' && (
            <LiveDataSheet
              devices={devices}
              onToggleMains={handleToggleMains}
              onLocateOnMap={handleLocateOnMap}
              onOpenDetail={handleOpenDetail}
              onEmergencyAlert={(id) => {
                const dev = devices.find((d) => d.id === id);
                if (dev) {
                  setEmergencyModal({
                    device: dev,
                    trigger: !dev.mainsAvailable
                      ? 'Mains Power Unavailable (Operating on Battery)'
                      : 'Live Data Sheet Emergency Alert',
                  });
                }
              }}
              onToast={addToast}
              canControl={can('control')}
            />
          )}

          {view === 'notifications' && (
            <PowerNotificationsView
              devices={devices}
              notifications={notifications}
              canControl={can('control')}
              onToggleMains={handleToggleMains}
              onToggleSiteMains={handleToggleSiteMains}
              onMarkAllRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onMarkRead={(id) =>
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                )
              }
              onClearNotifications={() => {
                setNotifications([]);
                addToast('Cleared power notification log.', 'info');
              }}
              onOpenDetail={handleOpenDetail}
              onLocateOnMap={handleLocateOnMap}
            />
          )}

          {view === 'emergency' && (
            <EmergencyAlertsView
              devices={devices}
              recipients={recipients}
              deviceAlertMap={deviceAlertMap}
              gatewayStatus={gatewayStatus}
              dispatchLogs={dispatchLogs}
              canControl={can('control')}
              onRefreshGateway={() => void refreshGatewayStatus()}
              onAddRecipient={(rec) => {
                setRecipients((prev) => [...prev, { id: uid('rec'), ...rec }]);
                addToast(`Added emergency contact ${rec.name}.`, 'ok');
              }}
              onToggleRecipient={(id) =>
                setRecipients((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
                )
              }
              onRemoveRecipient={(id) =>
                setRecipients((prev) => prev.filter((r) => r.id !== id))
              }
              onUpdateDeviceAlert={(deviceId, patch) =>
                setDeviceAlertMap((prev) => ({
                  ...prev,
                  [deviceId]: { ...getDeviceAlertConfig(deviceId), ...patch },
                }))
              }
              onBulkSetAllDevices={(patch) => {
                setDeviceAlertMap((prev) => {
                  const next = { ...prev };
                  devices.forEach((d) => {
                    next[d.id] = { ...getDeviceAlertConfig(d.id), ...patch };
                  });
                  return next;
                });
                addToast(`Updated alert channels for all ${devices.length} devices.`, 'ok');
              }}
              onOpenDispatchModal={(deviceId, defaultTrigger) => {
                const dev = devices.find((d) => d.id === deviceId);
                if (dev) {
                  setEmergencyModal({
                    device: dev,
                    trigger: defaultTrigger || 'Manual Emergency Dispatch',
                  });
                }
              }}
              onSendTestBroadcast={async (channels, deviceId, message) => {
                const dev = devices.find((d) => d.id === deviceId) || devices[0];
                if (!dev) return;
                await dispatchEmergencyAlert({
                  device: dev,
                  trigger: 'Emergency Channel Test Broadcast',
                  severity: 'test',
                  channels,
                  message,
                });
              }}
            />
          )}

          {view === 'devices' && (
            <DevicesRegistryView
              devices={devices}
              canControl={can('control')}
              onDownloadTemplate={handleDownloadTemplate}
              onExportJson={handleExportJson}
              onOpenImport={() => setShowImport(true)}
              onRebootAll={handleRequestRebootAll}
              onAddDevice={() => setShowAddDevice(true)}
              onRebootDevice={handleRequestReboot}
              onOpenDetail={handleOpenDetail}
              onLocateOnMap={handleLocateOnMap}
            />
          )}

          {view === 'detail' && activeDevice && (
            <DeviceDetailView
              device={activeDevice}
              alertSettings={getDeviceAlertConfig(activeDevice.id)}
              canControl={can('control')}
              canOta={can('ota')}
              quotaExceeded={quotaExceeded}
              otaProgress={otaProgressMap[activeDevice.id]}
              onBack={() => handleNavigate('overview')}
              onLocateOnMap={handleLocateOnMap}
              onToggleMains={handleToggleMains}
              onRequestControl={(deviceId, mode, label) =>
                setControlTarget({ deviceId, mode, label })
              }
              onRequestReboot={handleRequestReboot}
              onPushOta={handlePushOta}
              onShowIno={(dev) => setInoDevice(dev)}
              onUpdateAlertSettings={(deviceId, patch) => {
                setDeviceAlertMap((prev) => ({
                  ...prev,
                  [deviceId]: { ...getDeviceAlertConfig(deviceId), ...patch },
                }));
                addToast('Updated emergency alert channels for device.', 'ok');
              }}
              onEmergencyAlert={(id) => {
                const dev = devices.find((d) => d.id === id);
                if (dev) {
                  setEmergencyModal({
                    device: dev,
                    trigger: !dev.mainsAvailable
                      ? 'Mains Power Unavailable (Operating on Battery)'
                      : 'Device Emergency Alert',
                  });
                }
              }}
              onUpdateDeviceMedia={handleUpdateDeviceMedia}
              onToast={addToast}
            />
          )}

          {view === 'analytics' && (
            <AnalyticsView
              devices={devices}
              backendStats={backendStats}
              onPushStatsToBackend={() => pushStatsToBackend(devices, false)}
              onPublishMqttTest={handlePublishMqttTest}
            />
          )}

          {view === 'reports' && (
            <ReportsView
              devices={devices}
              tariffRate={tariffRate}
              fixedCharge={fixedCharge}
              canBilling={can('billing')}
              backendMonthlyReports={backendMonthlyReports}
              availableMonths={backendStats?.availableMonths || [selectedBackendMonth]}
              selectedBackendMonth={selectedBackendMonth}
              onSelectBackendMonth={setSelectedBackendMonth}
              onGenerateBackendMonthlyReport={handleGenerateBackendMonthlyReport}
              onGenerateBill={(month) => {
                addAuditLog('BILLING', `Generated energy bill (${month})`, 'Monthly billing run');
                addToast(`Energy bill for ${month} generated.`, 'ok');
              }}
              onOpenInvoice={(device, month) => setInvoiceTarget({ device, month })}
              onToast={addToast}
            />
          )}

          {view === 'ota' && (
            <OtaView
              devices={devices}
              canOta={can('ota')}
              otaProgressMap={otaProgressMap}
              onPushOta={handlePushOta}
              onPushAllOta={handlePushAllOta}
              onImportDevicesFromExtractor={handleImportDevices}
              onToast={addToast}
            />
          )}

          {view === 'logs' && <LogsView logs={auditLogs} />}

          {view === 'users' && (
            <UsersView
              users={users}
              canManageUsers={can('users')}
              onAddUser={() => setShowAddUser(true)}
              onRemoveUser={handleRemoveUser}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              simMode={simMode}
              mqttConnected={mqttConnected}
              tariffRate={tariffRate}
              fixedCharge={fixedCharge}
              backendStats={backendStats}
              onConnectMqtt={handleConnectMqtt}
              onConnectBuiltinMqtt={handleConnectBuiltinMqtt}
              onPushStatsToBackend={() => pushStatsToBackend(devices, false)}
              onPublishMqttTest={handlePublishMqttTest}
              onUseSimulation={handleUseSimulation}
              onSaveBilling={(rate, fixed) => {
                setTariffRate(rate);
                setFixedCharge(fixed);
                addToast(`Saved tariff ₹${rate}/kWh and fixed charge ₹${fixed}.`, 'ok');
              }}
            />
          )}
        </main>
      </div>

      {/* Live Portal Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 print:hidden">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 shadow-lg text-xs flex items-start gap-2.5 ${
              t.tone === 'err'
                ? 'bg-red-950 border-red-800 text-red-50'
                : t.tone === 'warn'
                  ? 'bg-amber-950 border-amber-700 text-amber-50'
                  : t.tone === 'ok'
                    ? 'bg-emerald-950 border-emerald-700 text-emerald-50'
                    : 'bg-slate-900 border-slate-700 text-slate-100'
            }`}
          >
            {t.tone === 'err' || t.tone === 'warn' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            ) : t.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            ) : (
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
            )}
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Modals */}
      {controlTarget && (
        <ControlConfirmModal
          deviceName={devices.find((d) => d.id === controlTarget.deviceId)?.name || 'Device'}
          targetLabel={controlTarget.label}
          expectedPassword={currentUser.password}
          onCancel={() => setControlTarget(null)}
          onConfirm={handleConfirmControl}
        />
      )}

      {confirmReboot && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Confirm reboot</h3>
              <button
                type="button"
                onClick={() => setConfirmReboot(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{confirmReboot.label}</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmReboot(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteReboot}
                className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold cursor-pointer"
              >
                Reboot now
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddDevice && (
        <AddDeviceModal onCancel={() => setShowAddDevice(false)} onSave={handleAddDevice} />
      )}

      {inoDevice && (
        <InoCodeModal
          device={inoDevice}
          onClose={() => setInoDevice(null)}
          onToast={addToast}
        />
      )}

      {showImport && (
        <ImportDevicesModal onCancel={() => setShowImport(false)} onImport={handleImportDevices} />
      )}

      {showAddUser && (
        <AddUserModal onCancel={() => setShowAddUser(false)} onSave={handleCreateUser} />
      )}

      {invoiceTarget && (
        <InvoiceModal
          device={invoiceTarget.device}
          month={invoiceTarget.month}
          tariffRate={tariffRate}
          fixedCharge={fixedCharge}
          onClose={() => setInvoiceTarget(null)}
        />
      )}

      {emergencyModal && (
        <EmergencyDispatchModal
          device={emergencyModal.device}
          defaultTrigger={emergencyModal.trigger}
          recipients={recipients}
          onClose={() => setEmergencyModal(null)}
          onDispatch={async ({
            device,
            trigger,
            severity,
            channels,
            whatsappNumbers,
            smsNumbers,
            emails,
            message,
          }) => {
            await dispatchEmergencyAlert({
              device,
              trigger,
              severity,
              channels,
              whatsappNumbers,
              smsNumbers,
              emails,
              message,
            });
          }}
        />
      )}
    </div>
  );
}
