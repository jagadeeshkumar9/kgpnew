import type {
  Device,
  PowerNotification,
  UserAccount,
  ConnectivityType,
  DeviceStatus,
  DevicePowerState,
  ControlMode,
  DeviceValues,
} from '../types/iot';
import { typeInfo } from './deviceTypes';

export const SITE_CENTERS: Record<string, { lat: number; lng: number; label: string }> = {
  Bhimavaram: { lat: 16.5449, lng: 81.5212, label: 'Bhimavaram HQ' },
  Palakollu: { lat: 16.5167, lng: 81.7333, label: 'Palakollu Grid' },
  Tadepalligudem: { lat: 16.8147, lng: 81.5272, label: 'Tadepalligudem Zone' },
  Undi: { lat: 16.588, lng: 81.467, label: 'Undi Agri Sector' },
  Narsapur: { lat: 16.4342, lng: 81.7005, label: 'Narsapur Coastal' },
};

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function fmtN(n: number | string | undefined, dec = 0): string {
  if (n === undefined || n === null || n === '') return '—';
  if (typeof n !== 'number' || Number.isNaN(n)) return String(n);
  const factor = Math.pow(10, dec);
  return (Math.round(n * factor) / factor).toFixed(dec);
}

export function deviceHasAlert(d: Device): boolean {
  if (d.status === 'online' && d.batteryPct <= 20) return true;
  const t = typeInfo(d.type);
  if (!t.alert || d.status !== 'online') return false;
  const v = d.values[t.alert.k];
  if (typeof v !== 'number') return false;
  if (t.alert.low !== undefined && v < t.alert.low) return true;
  if (t.alert.high !== undefined && v > t.alert.high) return true;
  return false;
}

export function estimateBackupMinutes(batteryPct: number, type: string): number {
  const highDraw = ['motor', 'ev_charger', 'industrial_machine', 'street_light', 'smart_meter', 'cctv_gateway'];
  const multiplier = highDraw.includes(type) ? 3.2 : 8.5;
  return Math.max(0, Math.round(batteryPct * multiplier));
}

export function estimateBatteryVoltage(batteryPct: number): number {
  return Number((10.8 + (batteryPct / 100) * 2.1).toFixed(2));
}

interface RawSeed {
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
  lat: number;
  lng: number;
  isMobile?: boolean;
  heading?: number;
  mainsAvailable: boolean;
  batteryPct: number;
  values: DeviceValues;
}

const RAW_SEED_DEVICES: RawSeed[] = [
  { type: 'street_light', name: 'GUNUPUDI-STREET-LIGHT', location: 'Bhimavaram', vendor: 'Signify', conn: 'WiFi', status: 'online', power: 'off', mode: 'auto', fw: 'v2.3.1', latestFw: 'v2.4.0', lat: 16.5482, lng: 81.5184, mainsAvailable: true, batteryPct: 94, values: { voltage: 269, current: 0, load: 0, energy: 79.04, pf: 0, temp: 39.1 } },
  { type: 'street_light', name: 'PALAKOLLU-STREET-LIGHT', location: 'Palakollu', vendor: 'Signify', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v2.2.0', latestFw: 'v2.4.0', lat: 16.5184, lng: 81.7295, mainsAvailable: true, batteryPct: 88, values: { voltage: 231, current: 1.8, load: 412, energy: 154.32, pf: 0.94, temp: 34.6 } },
  { type: 'smart_meter', name: 'TADEPALLIGUDEM-SMART-METER', location: 'Tadepalligudem', vendor: 'L&T', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v1.9.4', latestFw: 'v2.0.0', lat: 16.8162, lng: 81.5298, mainsAvailable: true, batteryPct: 96, values: { voltage: 238, current: 5.2, load: 1180, energy: 602.8, pf: 0.97, freq: 50.1 } },
  { type: 'tank', name: 'OHSS-OVERHEAD-TANK', location: 'Bhimavaram', vendor: 'AquaSense', conn: 'WiFi', status: 'online', power: 'on', lat: 16.5425, lng: 81.5255, mainsAvailable: true, batteryPct: 91, values: { level: 62, volume: 3100, temp: 27.4, pump: 'Running' } },
  { type: 'motor', name: 'BOREWELL-MOTOR-01', location: 'Undi', vendor: 'Kirloskar', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v1.4.0', latestFw: 'v1.4.0', lat: 16.5912, lng: 81.4648, mainsAvailable: true, batteryPct: 85, values: { voltage: 414, current: 8.2, rpm: 1440, vibration: 1.2, temp: 46, runHours: 812 } },
  { type: 'traffic', name: 'MAIN-JN-TRAFFIC-SIGNAL', location: 'Bhimavaram', vendor: 'Q-Free', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v3.1.0', latestFw: 'v3.2.0', lat: 16.5446, lng: 81.5218, mainsAvailable: false, batteryPct: 74, values: { phase: 'Green', cycle: 90, vehicles: 128, health: 96 } },
  { type: 'parking', name: 'RTC-COMPLEX-PARKING', location: 'Bhimavaram', vendor: 'ParkSmart', conn: 'WiFi', status: 'online', power: 'on', lat: 16.5418, lng: 81.5191, mainsAvailable: true, batteryPct: 99, values: { total: 120, occupied: 87, available: 33, occupancy: 72.5, entries: 214, exits: 198, avgDuration: 46, revenue: 3860 } },
  { type: 'water_quality', name: 'GODAVARI-WATER-QUALITY', location: 'Narsapur', vendor: 'HydroLab', conn: 'LTE', status: 'online', power: 'on', lat: 16.4375, lng: 81.6968, mainsAvailable: true, batteryPct: 79, values: { ph: 7.2, tds: 310, turbidity: 3.1, temp: 24.5 } },
  { type: 'air_quality', name: 'BHIMAVARAM-AQI-STATION', location: 'Bhimavaram', vendor: 'AirSense', conn: 'WiFi', status: 'online', power: 'on', lat: 16.5494, lng: 81.5246, mainsAvailable: true, batteryPct: 92, values: { aqi: 118, pm25: 62, pm10: 88, co2: 480, co: 1.2, no2: 34, so2: 12, o3: 28, temp: 33.4, humidity: 58 } },
  { type: 'air_quality', name: 'TADEPALLIGUDEM-AQI-STATION', location: 'Tadepalligudem', vendor: 'AirSense', conn: 'LTE', status: 'online', power: 'on', lat: 16.8114, lng: 81.5231, mainsAvailable: true, batteryPct: 89, values: { aqi: 76, pm25: 38, pm10: 55, co2: 410, co: 0.7, no2: 19, so2: 7, o3: 34, temp: 31.8, humidity: 64 } },
  { type: 'dustbin', name: 'MARKET-SMART-DUSTBIN-04', location: 'Palakollu', vendor: 'CleanTech', conn: 'LTE', status: 'online', power: 'on', lat: 16.5152, lng: 81.7364, mainsAvailable: false, batteryPct: 64, values: { fill: 78, weight: 34, lid: 'Closed', battery: 64 } },
  { type: 'solar', name: 'ROOFTOP-SOLAR-ANALYZER', location: 'Tadepalligudem', vendor: 'Luminous', conn: 'WiFi', status: 'online', power: 'on', mode: 'auto', fw: 'v2.0.1', latestFw: 'v2.1.0', lat: 16.8189, lng: 81.5315, mainsAvailable: true, batteryPct: 82, values: { panelVoltage: 380, panelCurrent: 9.5, power: 3420, generated: 18.6, battery: 82 } },
  { type: 'dustbin', name: 'BUSSTAND-SMART-DUSTBIN-01', location: 'Narsapur', vendor: 'CleanTech', conn: 'LTE', status: 'offline', power: 'off', lat: 16.4328, lng: 81.7038, mainsAvailable: false, batteryPct: 8, values: { fill: 12, weight: 5, lid: 'Closed', battery: 8 } },
  { type: 'soil_moisture', name: 'PADDY-FIELD-SOIL-SENSOR-01', location: 'Undi', vendor: 'AgroSense', conn: 'LTE', status: 'online', power: 'on', lat: 16.5844, lng: 81.4712, mainsAvailable: false, batteryPct: 71, values: { moisture: 38, soilTemp: 26.2, ec: 1.4, battery: 71 } },
  { type: 'weather_station', name: 'BHIMAVARAM-WEATHER-STATION', location: 'Bhimavaram', vendor: 'Davis Instruments', conn: 'WiFi', status: 'online', power: 'on', lat: 16.5515, lng: 81.5155, mainsAvailable: true, batteryPct: 95, values: { temp: 33.6, humidity: 61, rainfall: 2.4, windSpeed: 14.5, pressure: 1008 } },
  { type: 'gas_leak', name: 'LPG-GODOWN-GAS-DETECTOR-01', location: 'Palakollu', vendor: 'SafeAir', conn: 'LTE', status: 'online', power: 'on', lat: 16.5212, lng: 81.7385, mainsAvailable: true, batteryPct: 90, values: { gasLevel: 82, status: 'Safe', temp: 31.2, battery: 90 } },
  { type: 'irrigation_valve', name: 'FIELD-B-IRRIGATION-VALVE', location: 'Undi', vendor: 'AgroSense', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v1.1.0', latestFw: 'v1.1.0', lat: 16.5861, lng: 81.4622, mainsAvailable: true, batteryPct: 84, values: { flowRate: 42.5, valveStatus: 'Open', pressure: 2.4, totalFlow: 1860 } },
  { type: 'ev_charger', name: 'RTC-COMPLEX-EV-CHARGER-01', location: 'Bhimavaram', vendor: 'Exicom', conn: 'WiFi', status: 'online', power: 'on', mode: 'auto', fw: 'v3.0.2', latestFw: 'v3.1.0', lat: 16.5404, lng: 81.5205, mainsAvailable: true, batteryPct: 100, values: { voltage: 230, current: 16, power: 3.7, sessionEnergy: 9.8, connector: 'Connected' } },
  { type: 'rain_wind', name: 'BHIMAVARAM-RAIN-WIND-STATION', location: 'Bhimavaram', vendor: 'Davis Instruments', conn: 'LTE', status: 'online', power: 'on', lat: 16.5391, lng: 81.5284, mainsAvailable: true, batteryPct: 87, values: { rainfall: 2.4, totalRainfall: 18.6, windSpeed: 16.5, windGust: 28.2, windDirection: 'SW' } },
  { type: 'rain_wind', name: 'NARSAPUR-COASTAL-WEATHER-BUOY', location: 'Narsapur', vendor: 'Davis Instruments', conn: 'LTE', status: 'online', power: 'on', lat: 16.4285, lng: 81.7091, mainsAvailable: false, batteryPct: 58, values: { rainfall: 6.8, totalRainfall: 42.1, windSpeed: 34.2, windGust: 52.6, windDirection: 'SE' } },
  { type: 'industrial_machine', name: 'COMPRESSOR-UNIT-01', location: 'Tadepalligudem', vendor: 'Siemens', conn: 'WiFi', status: 'online', power: 'on', mode: 'auto', fw: 'v1.6.0', latestFw: 'v1.7.0', lat: 16.8205, lng: 81.5218, mainsAvailable: true, batteryPct: 93, values: { status: 'Running', rpm: 2950, current: 14.2, vibration: 2.8, temp: 58.4, health: 92, runHours: 4210 } },
  { type: 'industrial_machine', name: 'PACKAGING-LINE-CNC-04', location: 'Tadepalligudem', vendor: 'FANUC', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v2.1.3', latestFw: 'v2.1.3', lat: 16.8221, lng: 81.5245, mainsAvailable: true, batteryPct: 91, values: { status: 'Running', rpm: 1800, current: 9.6, vibration: 5.4, temp: 47.1, health: 74, runHours: 9870 } },
  { type: 'agri_controller', name: 'GREENHOUSE-AGRI-CONTROLLER-01', location: 'Undi', vendor: 'AgroSense', conn: 'WiFi', status: 'online', power: 'on', mode: 'auto', fw: 'v1.2.0', latestFw: 'v1.2.0', lat: 16.5934, lng: 81.4694, mainsAvailable: true, batteryPct: 86, values: { soilMoisture: 44, soilTemp: 28.1, humidity: 66, lightIntensity: 18500, pump: 'Idle' } },
  { type: 'gps_tracker', name: 'DELIVERY-VAN-GPS-07', location: 'Bhimavaram', vendor: 'Concox', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v4.0.1', latestFw: 'v4.0.1', lat: 16.5468, lng: 81.5312, isMobile: true, heading: 45, mainsAvailable: false, batteryPct: 78, values: { speed: 42, fuelLevel: 58, ignition: 'ON', odometer: 48210, location: 'NH16, Bhimavaram' } },
  { type: 'building_gateway', name: 'CIVIC-CENTER-BUILDING-GATEWAY', location: 'Bhimavaram', vendor: 'Honeywell', conn: 'WiFi', status: 'online', power: 'on', lat: 16.5458, lng: 81.5172, mainsAvailable: true, batteryPct: 98, values: { connectedDevices: 86, temp: 26.5, humidity: 52, energyLoad: 42.6, uptime: 99.4 } },
  { type: 'cctv_gateway', name: 'MARKET-JN-CCTV-GATEWAY', location: 'Bhimavaram', vendor: 'Hikvision', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v5.2.0', latestFw: 'v5.3.0', lat: 16.5432, lng: 81.5229, mainsAvailable: true, batteryPct: 89, values: { camerasOnline: 16, storageUsed: 68.4, bandwidth: 24.5, motionEvents: 142, recording: 'Active' } },
  { type: 'fleet_gateway', name: 'MUNICIPAL-FLEET-GATEWAY', location: 'Bhimavaram', vendor: 'Concox', conn: 'LTE', status: 'online', power: 'on', lat: 16.5401, lng: 81.5142, isMobile: true, heading: 130, mainsAvailable: true, batteryPct: 92, values: { vehiclesConnected: 24, avgSpeed: 31.5, activeTrips: 9, alertsToday: 2 } },
  { type: 'smart_home', name: 'RESIDENCY-VILLA-12-CONTROLLER', location: 'Bhimavaram', vendor: 'Google Nest', conn: 'WiFi', status: 'online', power: 'on', mode: 'auto', lat: 16.5501, lng: 81.5278, mainsAvailable: true, batteryPct: 97, values: { devicesConnected: 18, temp: 24.8, humidity: 55, energyUsage: 6.4, mode: 'Home' } },
  { type: 'fire_alarm_gateway', name: 'IT-PARK-FIRE-ALARM-GATEWAY', location: 'Tadepalligudem', vendor: 'Honeywell', conn: 'WiFi', status: 'online', power: 'on', lat: 16.8132, lng: 81.5342, mainsAvailable: true, batteryPct: 96, values: { zonesMonitored: 12, activeAlarms: 0, batteryBackup: 96, status: 'Normal' } },
  { type: 'smoke_detector', name: 'WAREHOUSE-SMOKE-DETECTOR-03', location: 'Palakollu', vendor: 'Honeywell', conn: 'LTE', status: 'online', power: 'on', lat: 16.5135, lng: 81.7308, mainsAvailable: true, batteryPct: 82, values: { smokeLevel: 4, temp: 29.6, battery: 82, status: 'Clear' } },
  { type: 'irrigation_controller', name: 'ORCHARD-IRRIGATION-CONTROLLER', location: 'Undi', vendor: 'AgroSense', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v2.0.0', latestFw: 'v2.0.0', lat: 16.5898, lng: 81.4742, mainsAvailable: false, batteryPct: 24, values: { activeZone: 'Zone 2', flowRate: 38.4, soilMoisture: 41, waterUsedToday: 2140, schedule: 'Active' } },
  { type: 'machine_monitor_unit', name: 'PLANT-FLOOR-MACHINE-MONITOR', location: 'Tadepalligudem', vendor: 'Siemens', conn: 'WiFi', status: 'online', power: 'on', lat: 16.8191, lng: 81.5204, mainsAvailable: true, batteryPct: 94, values: { machinesMonitored: 8, avgVibration: 3.2, faultsToday: 1, avgHealth: 81 } },
  { type: 'water_flow_meter', name: 'MAIN-PIPELINE-FLOW-METER-02', location: 'Bhimavaram', vendor: 'Itron', conn: 'LTE', status: 'online', power: 'on', mode: 'auto', fw: 'v1.0.5', latestFw: 'v1.0.5', lat: 16.5378, lng: 81.5201, mainsAvailable: true, batteryPct: 88, values: { flowRate: 126.4, totalVolume: 48250, pressure: 3.2, temp: 26.1 } },
  { type: 'generator_monitor', name: 'HOSPITAL-BACKUP-GENERATOR-01', location: 'Bhimavaram', vendor: 'Cummins', conn: 'WiFi', status: 'online', power: 'on', mode: 'auto', fw: 'v1.3.0', latestFw: 'v1.3.0', lat: 16.5472, lng: 81.5236, mainsAvailable: true, batteryPct: 99, values: { status: 'Standby', fuelLevel: 72, voltage: 415, load: 0, runHours: 312, temp: 34 } },
];

const PLACE_LANDMARKS: Record<string, string> = {
  'GUNUPUDI-STREET-LIGHT': 'Gunupudi Main Rd, Bhimavaram',
  'PALAKOLLU-STREET-LIGHT': 'Market Yard Feeder, Palakollu',
  'TADEPALLIGUDEM-SMART-METER': 'Substation Sector 2, Tadepalligudem',
  'OHSS-OVERHEAD-TANK': 'Municipal Water Tank, Bhimavaram',
  'BOREWELL-MOTOR-01': 'Canal Pump House, Undi',
  'MAIN-JN-TRAFFIC-SIGNAL': 'Juvvalapalem Junction, Bhimavaram',
  'RTC-COMPLEX-PARKING': 'APSRTC Bus Complex, Bhimavaram',
  'GODAVARI-WATER-QUALITY': 'Vasishta Godavari Intake, Narsapur',
  'BHIMAVARAM-AQI-STATION': 'Town Hall Circle, Bhimavaram',
  'TADEPALLIGUDEM-AQI-STATION': 'Railway Gate Zone, Tadepalligudem',
  'MARKET-SMART-DUSTBIN-04': 'Vegetable Market Lane, Palakollu',
  'ROOFTOP-SOLAR-ANALYZER': 'Industrial Estate Block B, Tadepalligudem',
  'BUSSTAND-SMART-DUSTBIN-01': 'Bus Stand Bay 1, Narsapur',
  'PADDY-FIELD-SOIL-SENSOR-01': 'Paddy Plot North, Undi',
  'BHIMAVARAM-WEATHER-STATION': 'SRKR Engineering Campus, Bhimavaram',
  'LPG-GODOWN-GAS-DETECTOR-01': 'Cylinder Depot East, Palakollu',
  'FIELD-B-IRRIGATION-VALVE': 'Agri Sector B, Undi',
  'RTC-COMPLEX-EV-CHARGER-01': 'EV Charging Bay 1, Bhimavaram',
  'BHIMAVARAM-RAIN-WIND-STATION': 'DNR College Ground, Bhimavaram',
  'NARSAPUR-COASTAL-WEATHER-BUOY': 'Coastal Estuary Pier, Narsapur',
  'COMPRESSOR-UNIT-01': 'Plant Hall A, Tadepalligudem',
  'PACKAGING-LINE-CNC-04': 'Packaging Bay 4, Tadepalligudem',
  'GREENHOUSE-AGRI-CONTROLLER-01': 'Polyhouse Unit 1, Undi',
  'DELIVERY-VAN-GPS-07': 'NH16 Corridor, Bhimavaram',
  'CIVIC-CENTER-BUILDING-GATEWAY': 'Municipal Civic Center, Bhimavaram',
  'MARKET-JN-CCTV-GATEWAY': 'Main Bazaar Junction, Bhimavaram',
  'MUNICIPAL-FLEET-GATEWAY': 'Sanitation Yard Route, Bhimavaram',
  'RESIDENCY-VILLA-12-CONTROLLER': 'Housing Enclave Villa 12, Bhimavaram',
  'IT-PARK-FIRE-ALARM-GATEWAY': 'Tech Park Tower 1, Tadepalligudem',
  'WAREHOUSE-SMOKE-DETECTOR-03': 'Cold Storage Shed 3, Palakollu',
  'ORCHARD-IRRIGATION-CONTROLLER': 'Mango Orchard Zone 2, Undi',
  'PLANT-FLOOR-MACHINE-MONITOR': 'Assembly Floor Bay 2, Tadepalligudem',
  'MAIN-PIPELINE-FLOW-METER-02': 'Trunk Water Mainline, Bhimavaram',
  'HOSPITAL-BACKUP-GENERATOR-01': 'Area Hospital Yard, Bhimavaram',
};

export function createSeedDevices(): Device[] {
  const now = new Date().toLocaleTimeString();
  return RAW_SEED_DEVICES.map((d) => {
    const t = typeInfo(d.type);
    const histSeed = t.primary && typeof d.values[t.primary] === 'number' ? Number(d.values[t.primary]) : 50;
    const powerSource =
      d.status === 'offline' ? 'offline' : d.mainsAvailable ? 'mains' : 'battery';
    const lastPowerEvent =
      d.status === 'offline'
        ? 'Battery depleted · Device offline'
        : d.mainsAvailable
          ? 'Operating on Mains Power'
          : 'Mains unavailable · Running on Battery Supply';

    return {
      id: uid('dev'),
      ...d,
      placeName: PLACE_LANDMARKS[d.name] || `${d.location} Field Node`,
      photoGpsSource: 'Live Device GPS',
      otaStatus: d.fw && d.latestFw && d.fw === d.latestFw ? 'updated' : 'idle',
      restartStatus: d.status === 'online' ? 'running' : 'offline',
      lastRestartAt: 'Initial boot',
      lastRestartReason: 'Scheduled startup',
      rebootCount: 0,
      powerSource,
      batteryVoltage: estimateBatteryVoltage(d.batteryPct),
      backupRuntimeMins: estimateBackupMinutes(d.batteryPct, d.type),
      lastPowerEvent,
      lastPowerEventAt: now,
      history: Array.from({ length: 24 }, () =>
        Math.max(0, histSeed + (Math.random() * histSeed * 0.15 - histSeed * 0.075))
      ),
      dailyEnergy: Array.from({ length: 14 }, () =>
        t.energyMetric
          ? Math.max(0, Number(d.values[t.energyMetric] || 0) / 40 + (Math.random() * 3 - 1.5))
          : 0
      ),
      uptime: Number((86 + Math.random() * 13.5).toFixed(1)),
    };
  });
}

export function createInitialPowerNotifications(devices: Device[]): PowerNotification[] {
  const now = new Date().toLocaleString();
  const initial: PowerNotification[] = [];
  devices.forEach((d) => {
    if (d.status === 'offline') {
      initial.push({
        id: uid('notif'),
        timestamp: now,
        deviceId: d.id,
        deviceName: d.name,
        location: d.location,
        kind: 'battery_critical',
        mainsAvailable: false,
        powerSource: 'offline',
        batteryPct: d.batteryPct,
        message: `${d.name} (${d.location}) has no mains power and critical battery (${Math.round(d.batteryPct)}%).`,
        read: false,
      });
    } else if (!d.mainsAvailable) {
      initial.push({
        id: uid('notif'),
        timestamp: now,
        deviceId: d.id,
        deviceName: d.name,
        location: d.location,
        kind: d.batteryPct <= 25 ? 'battery_low' : 'mains_lost',
        mainsAvailable: false,
        powerSource: 'battery',
        batteryPct: d.batteryPct,
        message:
          d.batteryPct <= 25
            ? `${d.name} is on Battery Supply with low charge (${Math.round(d.batteryPct)}%) — Mains power unavailable.`
            : `${d.name} switched to Battery Supply (${Math.round(d.batteryPct)}%) because Mains power is unavailable.`,
        read: false,
      });
    }
  });
  return initial;
}

export const INITIAL_USERS: UserAccount[] = [
  { id: 'u1', name: 'admin', email: 'admin@kgpinovation.com', role: 'Admin', locations: 'All', password: 'admin123' },
  { id: 'u2', name: 'Ravi Kumar', email: 'ravi@kgpinovation.com', role: 'Operator', locations: 'Bhimavaram, Palakollu', password: 'operator123' },
  { id: 'u3', name: 'Lakshmi N', email: 'lakshmi@kgpinovation.com', role: 'Viewer', locations: 'All', password: 'viewer123' },
];

export function generateInoCode(d: Device): string {
  const t = typeInfo(d.type);
  const topic = d.topic || `devices/${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/telemetry`;
  const varsDecl = t.metrics
    .map((m) =>
      m.text
        ? `String ${m.k} = "—"; // ${m.l}`
        : `float ${m.k} = 0; // ${m.l}${m.u ? ` (${m.u})` : ''}`
    )
    .join('\n');
  const jsonAssign = t.metrics.map((m) => `  doc["values"]["${m.k}"] = ${m.k};`).join('\n');
  const readSensors = t.metrics
    .map((m) =>
      m.text
        ? `  // TODO: update ${m.k} from your sensor/logic`
        : `  // TODO: replace with a real sensor reading for ${m.l}\n  ${m.k} = analogRead(A0) * 0.1; // placeholder`
    )
    .join('\n');

  const wifiBlock = `#include <WiFi.h>
#include <PubSubClient.h>

const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

WiFiClient netClient;
PubSubClient mqttClient(netClient);

void connectNetwork(){
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\\nWiFi connected. IP: " + WiFi.localIP().toString());
}`;

  const lteBlock = `#include <TinyGsmClient.h>
#include <PubSubClient.h>

#define MODEM_RX 26
#define MODEM_TX 27
const char apn[]      = "YOUR_APN";      // e.g. "airtelgprs.com"
const char gprsUser[] = "";
const char gprsPass[] = "";

TinyGsm modem(Serial1);
TinyGsmClient netClient(modem);
PubSubClient mqttClient(netClient);

void connectNetwork(){
  Serial1.begin(115200, SERIAL_8N1, MODEM_RX, MODEM_TX);
  Serial.println("Initializing modem...");
  modem.restart();
  Serial.print("Connecting to cellular network");
  while (!modem.waitForNetwork()) { Serial.print("."); delay(1000); }
  modem.gprsConnect(apn, gprsUser, gprsPass);
  Serial.println("\\nLTE/GPRS connected.");
}`;

  return `/*
  Auto-generated by KGP Inovation — Unified IoT Console
  Device      : ${d.name}
  Type        : ${t.label}
  Connectivity: ${d.conn}
  Location    : ${d.location} (${d.lat.toFixed(5)}, ${d.lng.toFixed(5)})
  Power Failover: Automatic Mains <-> Battery Backup reporting enabled

  Starter sketch — wire the sensors/actuators below to real pins, fill in
  your network + broker credentials, then flash to your ${d.conn === 'LTE' ? 'ESP32 + SIM800L/SIM7600 module' : 'ESP32 / ESP8266'}.
  Install libraries: PubSubClient, ArduinoJson${d.conn === 'LTE' ? ', TinyGSM' : ''}
*/

#include <ArduinoJson.h>
${d.conn === 'LTE' ? lteBlock : wifiBlock}

const char* MQTT_BROKER   = "YOUR_BROKER_HOST";   // e.g. broker.hivemq.com
const int   MQTT_PORT     = 1883;
const char* MQTT_USER     = "";                   // optional
const char* MQTT_PASSWORD = "";                   // optional
const char* MQTT_TOPIC    = "${topic}";
const char* DEVICE_ID     = "${d.name}";

const int MAINS_SENSE_PIN = 34; // HIGH = AC mains available, LOW = on UPS battery
const int BATTERY_ADC_PIN = 35; // Voltage divider ADC for battery %

const unsigned long PUBLISH_INTERVAL_MS = 15000;
unsigned long lastPublish = 0;

// ---- Live coordinates & power supply ----
double deviceLat = ${d.lat.toFixed(6)};
double deviceLng = ${d.lng.toFixed(6)};
bool mainsAvailable = true;
float batteryPct = ${Math.round(d.batteryPct)};

// ---- Live values — mirrors this device's metric list on the dashboard ----
${varsDecl}
${t.controllable ? `bool actuatorOn = false; // toggled remotely via the "${topic}/command" topic` : ''}

void connectMQTT(){
  while (!mqttClient.connected()){
    Serial.print("Connecting to MQTT...");
    if (mqttClient.connect(DEVICE_ID, MQTT_USER, MQTT_PASSWORD)){
      Serial.println("connected.");
${t.controllable ? `      mqttClient.subscribe((String(MQTT_TOPIC) + "/command").c_str());` : ''}
    } else {
      Serial.print("failed, rc="); Serial.print(mqttClient.state()); Serial.println(" — retrying in 3s");
      delay(3000);
    }
  }
}
${t.controllable ? `
void mqttCallback(char* topic, byte* payload, unsigned int length){
  String msg; for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];
  Serial.println("Command received: " + msg);
  if (msg == "ON") actuatorOn = true;
  else if (msg == "OFF") actuatorOn = false;
}
` : ''}
void readSensors(){
  mainsAvailable = digitalRead(MAINS_SENSE_PIN) == HIGH;
  batteryPct = constrain((analogRead(BATTERY_ADC_PIN) / 4095.0) * 100.0, 0.0, 100.0);
${readSensors}
}

void publishTelemetry(){
  StaticJsonDocument<768> doc;
  doc["device"] = DEVICE_ID;
  doc["lat"] = deviceLat;
  doc["lng"] = deviceLng;
  doc["mainsAvailable"] = mainsAvailable;
  doc["powerSource"] = mainsAvailable ? "mains" : "battery";
  doc["batteryPct"] = batteryPct;
${jsonAssign}
  char buffer[768];
  serializeJson(doc, buffer);
  mqttClient.publish(MQTT_TOPIC, buffer);
  Serial.println(String("Published: ") + buffer);
}

void setup(){
  Serial.begin(115200);
  pinMode(MAINS_SENSE_PIN, INPUT);
  connectNetwork();
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
${t.controllable ? '  mqttClient.setCallback(mqttCallback);' : ''}
}

void loop(){
  if (!mqttClient.connected()) connectMQTT();
  mqttClient.loop();

  if (millis() - lastPublish > PUBLISH_INTERVAL_MS){
    lastPublish = millis();
    readSensors();
    publishTelemetry();
  }
}
`;
}

export function exportLiveSheetCsv(devices: Device[]): string {
  const headers = [
    'Device Name',
    'Type',
    'Location',
    'Place Identification',
    'Vendor',
    'Latitude',
    'Longitude',
    'Photo Attached',
    'Connectivity',
    'Status',
    'Restart Status',
    'OTA Status',
    'Mains Power Availability',
    'Operating Supply',
    'Battery (%)',
    'Battery Voltage (V)',
    'Est. Backup (mins)',
    'Primary Metric',
    'Primary Value',
    'Unit',
    'Latest Power Event',
    'Event Time',
  ];
  const rows = devices.map((d) => {
    const t = typeInfo(d.type);
    const pv = d.values[t.primary];
    const dec = t.metrics.find((m) => m.k === t.primary)?.dec || 0;
    const cols = [
      d.name,
      t.label,
      d.location,
      d.placeName || d.location,
      d.vendor,
      d.lat.toFixed(6),
      d.lng.toFixed(6),
      d.photo ? 'Yes' : 'No',
      d.conn,
      d.status,
      d.restartStatus || (d.status === 'online' ? 'running' : 'offline'),
      d.otaStatus || 'idle',
      d.mainsAvailable ? 'Available' : 'Unavailable',
      d.powerSource === 'mains' ? 'Mains Power' : d.powerSource === 'battery' ? 'Battery Supply' : 'Offline',
      d.batteryPct.toFixed(1),
      d.batteryVoltage.toFixed(2),
      String(d.backupRuntimeMins),
      t.primaryLabel,
      typeof pv === 'number' ? fmtN(pv, dec) : String(pv ?? ''),
      t.primaryUnit,
      d.lastPowerEvent,
      d.lastPowerEventAt,
    ];
    return cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}
