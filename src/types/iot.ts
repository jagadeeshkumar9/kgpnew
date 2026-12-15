export type ConnectivityType = 'WiFi' | 'LTE';
export type DeviceStatus = 'online' | 'offline';
export type DevicePowerState = 'on' | 'off';
export type ControlMode = 'auto' | 'manual_on' | 'manual_off';
export type PowerSource = 'mains' | 'battery' | 'offline';
export type UserRole = 'Admin' | 'Operator' | 'Viewer';

export interface MetricDef {
  k: string;
  l: string;
  u: string;
  dec?: number;
  text?: boolean;
}

export interface AlertRule {
  k: string;
  low?: number;
  high?: number;
}

export interface DeviceTypeDef {
  label: string;
  icon: string;
  controllable: boolean;
  energyMetric?: string;
  controlLabels?: {
    auto: string;
    on: string;
    off: string;
  };
  primary: string;
  primaryUnit: string;
  primaryLabel: string;
  alert?: AlertRule;
  metrics: MetricDef[];
  color: string;
}

export type DeviceValues = Record<string, number | string>;

export interface Device {
  id: string;
  type: string;
  name: string;
  location: string;
  vendor: string;
  conn: ConnectivityType;
  status: DeviceStatus;
  power: DevicePowerState;
  mode?: ControlMode;
  fw?: string | null;
  latestFw?: string | null;
  topic?: string;
  photo?: string;
  photoCapturedAt?: string;
  photoGpsSource?: 'EXIF GPS' | 'Live Device GPS' | 'Manual';
  placeName?: string;
  otaStatus?: 'idle' | 'uploading' | 'verifying' | 'restarting' | 'updated' | 'failed';
  restartStatus?: 'running' | 'restarting' | 'booting' | 'online' | 'offline';
  lastRestartAt?: string;
  lastRestartReason?: string;
  rebootCount?: number;
  lat: number;
  lng: number;
  isMobile?: boolean;
  heading?: number;
  mainsAvailable: boolean;
  powerSource: PowerSource;
  batteryPct: number;
  batteryVoltage: number;
  backupRuntimeMins: number;
  lastPowerEvent: string;
  lastPowerEventAt: string;
  values: DeviceValues;
  history: number[];
  dailyEnergy: number[];
  uptime: number;
}

export type PowerNotificationKind =
  | 'mains_lost'
  | 'mains_restored'
  | 'battery_low'
  | 'battery_critical'
  | 'battery_depleted';

export interface PowerNotification {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  location: string;
  kind: PowerNotificationKind;
  mainsAvailable: boolean;
  powerSource: PowerSource;
  batteryPct: number;
  message: string;
  read: boolean;
}

export interface AuditLog {
  id: string;
  time: string;
  device: string;
  user: string;
  action: string;
  reason: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  locations: string;
  password: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'warn' | 'err' | 'ok';
}

export type AppView =
  | 'overview'
  | 'map'
  | 'sheet'
  | 'notifications'
  | 'emergency'
  | 'devices'
  | 'detail'
  | 'analytics'
  | 'reports'
  | 'ota'
  | 'logs'
  | 'users'
  | 'settings';

export type AlertChannel = 'whatsapp' | 'sms' | 'email';

export interface EmergencyRecipient {
  id: string;
  name: string;
  role: string;
  site: string; // 'ALL' or specific site name
  whatsapp: string;
  sms: string;
  email: string;
  channels: {
    whatsapp: boolean;
    sms: boolean;
    email: boolean;
  };
  enabled: boolean;
}

export interface DeviceAlertSettings {
  autoAlert: boolean;
  whatsapp: boolean;
  sms: boolean;
  email: boolean;
  customRecipient?: string;
}

export interface AlertGatewayStatus {
  whatsapp: { configured: boolean; provider: string };
  sms: { configured: boolean; provider: string };
  email: { configured: boolean; provider: string };
}

export interface EmergencyDispatchResult {
  channel: AlertChannel;
  recipient: string;
  status: 'delivered' | 'provider_not_configured' | 'failed';
  provider: string;
  detail: string;
}

export interface EmergencyDispatchLog {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  location: string;
  trigger: string;
  severity: 'critical' | 'warning' | 'test';
  message: string;
  results: EmergencyDispatchResult[];
}

export interface MqttMessageSample {
  id: string;
  timestamp: string;
  topic: string;
  clientId: string;
  payloadPreview: string;
}

export interface MqttServerStats {
  running: boolean;
  wsPath: string;
  connectedClients: number;
  messagesIn: number;
  messagesOut: number;
  activeTopics: string[];
  lastMessageAt: string | null;
  recentMessages: MqttMessageSample[];
}

export interface MonthlyDeviceReport {
  month: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  location: string;
  placeName: string;
  energyKwh: number;
  estimatedBill: number;
  avgBatteryPct: number;
  outageEvents: number;
  outageMinutes: number;
  restartsCount: number;
  otaUpdatesCount: number;
  uptimePct: number;
  samplesCount: number;
}

export interface BackendSiteStat {
  site: string;
  deviceCount: number;
  onlineCount: number;
  batteryBackupCount: number;
  avgBatteryPct: number;
  totalEnergyKwh: number;
}

export interface BackendStatsSummary {
  totalPushes: number;
  lastPushAt: string | null;
  fleetOnline: number;
  fleetTotal: number;
  avgUptime: number;
  avgBatteryPct: number;
  totalEnergyKwh: number;
  totalOutageEvents: number;
  siteStats: BackendSiteStat[];
  availableMonths: string[];
  mqtt: MqttServerStats;
}


