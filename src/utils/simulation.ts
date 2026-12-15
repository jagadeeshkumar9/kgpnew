import type { Device, PowerNotification } from '../types/iot';
import { typeInfo } from '../data/deviceTypes';
import {
  estimateBackupMinutes,
  estimateBatteryVoltage,
  uid,
} from '../data/seedDevices';

function randWalk(v: number, pct: number, min?: number, max?: number): number {
  const delta = (Math.random() * 2 - 1) * Math.max(0.5, Math.abs(v) * pct);
  let nv = v + delta;
  if (min !== undefined) nv = Math.max(min, nv);
  if (max !== undefined) nv = Math.min(max, nv);
  return nv;
}

export interface TickResult {
  devices: Device[];
  newNotifications: PowerNotification[];
}

export function stepFleetSimulation(devices: Device[]): TickResult {
  const newNotifications: PowerNotification[] = [];
  const nowStr = new Date().toLocaleTimeString();
  const fullNow = new Date().toLocaleString();

  const updated = devices.map((orig) => {
    const d: Device = {
      ...orig,
      values: { ...orig.values },
      history: [...orig.history],
    };

    const prevBattery = d.batteryPct;

    // Power & battery lifecycle (operates on battery supply when mains is unavailable)
    if (d.mainsAvailable) {
      if (d.powerSource === 'battery') {
        d.powerSource = d.status === 'offline' ? 'offline' : 'mains';
        d.lastPowerEvent = 'Mains restored · Recharging battery';
        d.lastPowerEventAt = nowStr;
      } else if (d.status === 'online') {
        d.powerSource = 'mains';
      }
      if (d.batteryPct < 100 && d.status === 'online') {
        d.batteryPct = Math.min(100, d.batteryPct + 1.1);
      }
    } else {
      if (d.batteryPct > 0 && d.status === 'online') {
        if (d.powerSource !== 'battery') {
          d.powerSource = 'battery';
          d.lastPowerEvent = 'Mains unavailable · Running on Battery Supply';
          d.lastPowerEventAt = nowStr;
        }
        const heavy = [
          'motor',
          'ev_charger',
          'industrial_machine',
          'street_light',
          'smart_meter',
          'cctv_gateway',
        ].includes(d.type);
        const drain = heavy ? 0.45 + Math.random() * 0.25 : 0.18 + Math.random() * 0.15;
        d.batteryPct = Math.max(0, d.batteryPct - drain);

        if (prevBattery > 25 && d.batteryPct <= 25) {
          newNotifications.push({
            id: uid('notif'),
            timestamp: fullNow,
            deviceId: d.id,
            deviceName: d.name,
            location: d.location,
            kind: 'battery_low',
            mainsAvailable: false,
            powerSource: 'battery',
            batteryPct: d.batteryPct,
            message: `${d.name} battery dropped to ${Math.round(d.batteryPct)}% while operating on backup supply.`,
            read: false,
          });
        } else if (prevBattery > 10 && d.batteryPct <= 10) {
          newNotifications.push({
            id: uid('notif'),
            timestamp: fullNow,
            deviceId: d.id,
            deviceName: d.name,
            location: d.location,
            kind: 'battery_critical',
            mainsAvailable: false,
            powerSource: 'battery',
            batteryPct: d.batteryPct,
            message: `CRITICAL: ${d.name} battery at ${Math.round(d.batteryPct)}% — restore mains power soon.`,
            read: false,
          });
        }

        if (d.batteryPct <= 0) {
          d.batteryPct = 0;
          d.status = 'offline';
          d.power = 'off';
          d.powerSource = 'offline';
          d.lastPowerEvent = 'Battery depleted · Device offline';
          d.lastPowerEventAt = nowStr;
          newNotifications.push({
            id: uid('notif'),
            timestamp: fullNow,
            deviceId: d.id,
            deviceName: d.name,
            location: d.location,
            kind: 'battery_depleted',
            mainsAvailable: false,
            powerSource: 'offline',
            batteryPct: 0,
            message: `${d.name} went offline because battery supply depleted with no mains power.`,
            read: false,
          });
        }
      } else if (d.batteryPct <= 0) {
        d.status = 'offline';
        d.powerSource = 'offline';
      }
    }

    d.batteryVoltage = estimateBatteryVoltage(d.batteryPct);
    d.backupRuntimeMins = estimateBackupMinutes(d.batteryPct, d.type);

    if ('battery' in d.values) {
      d.values.battery = Math.round(d.batteryPct);
    }
    if ('batteryBackup' in d.values) {
      d.values.batteryBackup = Number(d.batteryPct.toFixed(1));
    }

    if (d.status !== 'online') return d;

    const t = typeInfo(d.type);
    const v = d.values;
    const n = (k: string) => Number(v[k] ?? 0);

    // Live coordinate motion for mobile units
    if ((d.isMobile || d.type === 'gps_tracker') && d.power === 'on') {
      const heading = ((d.heading ?? 45) + (Math.random() * 24 - 12) + 360) % 360;
      const rad = (heading * Math.PI) / 180;
      const step = 0.00045;
      let nextLat = d.lat + Math.cos(rad) * step;
      let nextLng = d.lng + Math.sin(rad) * step;
      // Gently keep within local Bhimavaram corridor
      if (Math.abs(nextLat - 16.5449) > 0.025 || Math.abs(nextLng - 81.5212) > 0.025) {
        d.heading = (heading + 160) % 360;
        nextLat = d.lat + Math.cos((d.heading * Math.PI) / 180) * step;
        nextLng = d.lng + Math.sin((d.heading * Math.PI) / 180) * step;
      } else {
        d.heading = heading;
      }
      d.lat = Number(nextLat.toFixed(6));
      d.lng = Number(nextLng.toFixed(6));
      if (d.type === 'gps_tracker') {
        v.location = `${d.location} (${d.lat.toFixed(4)}, ${d.lng.toFixed(4)})`;
      }
    }

    switch (d.type) {
      case 'street_light':
      case 'smart_meter':
        if (d.power === 'on') {
          v.voltage = d.mainsAvailable ? randWalk(n('voltage'), 0.02, 215, 248) : randWalk(222, 0.01, 216, 228);
          v.current = randWalk(n('current'), 0.08, 0.2, 20);
          v.load = randWalk(n('load'), 0.06, 50, 2000);
          v.pf = Math.min(1, Math.max(0.85, randWalk(n('pf') || 0.94, 0.02, 0.85, 1)));
          v.energy = n('energy') + n('load') / 1000 / 1200;
          if (v.temp !== undefined) v.temp = randWalk(n('temp'), 0.03, 15, 60);
        }
        if (v.freq !== undefined) v.freq = 49.8 + Math.random() * 0.4;
        break;
      case 'tank':
        v.level = randWalk(n('level'), 0.02, 0, 100);
        v.volume = n('level') * 50;
        v.temp = randWalk(n('temp'), 0.02, 15, 35);
        break;
      case 'motor':
        if (d.power === 'on') {
          v.voltage = randWalk(n('voltage'), 0.01, 380, 440);
          v.current = randWalk(n('current'), 0.05, 0, 15);
          v.rpm = randWalk(n('rpm'), 0.02, 0, 1500);
          v.vibration = randWalk(n('vibration'), 0.15, 0, 6);
          v.temp = randWalk(n('temp'), 0.03, 30, 90);
          v.runHours = n('runHours') + 1 / 1200;
        }
        break;
      case 'traffic':
        v.vehicles = Math.max(0, randWalk(n('vehicles'), 0.15, 0, 300));
        v.health = Math.min(100, Math.max(60, randWalk(n('health'), 0.01, 60, 100)));
        v.phase = ['Red', 'Yellow', 'Green'][Math.floor(Math.random() * 3)];
        break;
      case 'parking': {
        const tot = n('total') || 120;
        const occ = Math.max(0, Math.min(tot, Math.round(randWalk(n('occupied'), 0.05, 0, tot))));
        v.occupied = occ;
        v.available = tot - occ;
        v.occupancy = (occ / tot) * 100;
        if (Math.random() < 0.4) v.entries = n('entries') + Math.round(Math.random() * 2);
        if (Math.random() < 0.35) v.exits = n('exits') + Math.round(Math.random() * 2);
        v.avgDuration = randWalk(n('avgDuration'), 0.05, 10, 180);
        v.revenue = Math.max(0, n('revenue') + Math.random() * 30);
        break;
      }
      case 'water_quality':
        v.ph = randWalk(n('ph'), 0.01, 5.5, 9);
        v.tds = randWalk(n('tds'), 0.03, 50, 800);
        v.turbidity = randWalk(n('turbidity'), 0.1, 0, 10);
        v.temp = randWalk(n('temp'), 0.02, 15, 35);
        break;
      case 'air_quality':
        v.aqi = Math.max(0, randWalk(n('aqi'), 0.05, 0, 400));
        v.pm25 = Math.max(0, randWalk(n('pm25'), 0.05, 0, 250));
        v.pm10 = Math.max(0, randWalk(n('pm10'), 0.05, 0, 300));
        v.co2 = Math.max(350, randWalk(n('co2'), 0.02, 350, 1500));
        v.co = Math.max(0, randWalk(n('co'), 0.05, 0, 10));
        v.no2 = Math.max(0, randWalk(n('no2'), 0.05, 0, 150));
        v.so2 = Math.max(0, randWalk(n('so2'), 0.05, 0, 100));
        v.o3 = Math.max(0, randWalk(n('o3'), 0.05, 0, 150));
        v.temp = randWalk(n('temp'), 0.02, 15, 45);
        v.humidity = Math.max(10, Math.min(100, randWalk(n('humidity'), 0.03, 10, 100)));
        break;
      case 'dustbin':
        v.fill = Math.min(100, Math.max(0, n('fill') + Math.random() * 0.8));
        v.weight = n('fill') * 0.5;
        break;
      case 'solar': {
        const hour = new Date().getHours();
        const daylight = hour >= 6 && hour <= 19;
        v.panelVoltage = daylight ? randWalk(n('panelVoltage'), 0.02, 300, 420) : randWalk(n('panelVoltage'), 0.02, 0, 50);
        v.panelCurrent = daylight ? randWalk(n('panelCurrent'), 0.06, 2, 14) : 0;
        v.power = daylight ? randWalk(n('power') || 2000, 0.08, 200, 6000) : 0;
        if (daylight) v.generated = n('generated') + n('power') / 1000 / 1200;
        break;
      }
      case 'soil_moisture':
        v.moisture = randWalk(n('moisture'), 0.03, 0, 100);
        v.soilTemp = randWalk(n('soilTemp'), 0.02, 15, 40);
        v.ec = randWalk(n('ec'), 0.05, 0.2, 3);
        break;
      case 'weather_station':
        v.temp = randWalk(n('temp'), 0.02, 15, 45);
        v.humidity = Math.max(10, Math.min(100, randWalk(n('humidity'), 0.02, 10, 100)));
        v.rainfall = Math.max(0, n('rainfall') + (Math.random() < 0.1 ? Math.random() * 0.5 : 0));
        v.windSpeed = Math.max(0, randWalk(n('windSpeed'), 0.1, 0, 60));
        v.pressure = randWalk(n('pressure'), 0.005, 980, 1030);
        break;
      case 'gas_leak':
        v.gasLevel = Math.max(0, randWalk(n('gasLevel'), 0.06, 0, 1000));
        v.temp = randWalk(n('temp'), 0.02, 15, 45);
        v.status = n('gasLevel') > 400 ? 'Leak Detected' : 'Safe';
        break;
      case 'irrigation_valve':
        if (d.power === 'on') {
          v.flowRate = randWalk(n('flowRate'), 0.05, 0, 120);
          v.pressure = randWalk(n('pressure'), 0.03, 0.5, 5);
          v.totalFlow = n('totalFlow') + n('flowRate') / 60;
          v.valveStatus = 'Open';
        } else {
          v.flowRate = 0;
          v.valveStatus = 'Closed';
        }
        break;
      case 'ev_charger':
        if (d.power === 'on') {
          v.voltage = randWalk(n('voltage'), 0.01, 210, 250);
          v.current = randWalk(n('current'), 0.08, 0, 32);
          v.power = Math.max(0, (n('voltage') * n('current')) / 1000);
          v.sessionEnergy = n('sessionEnergy') + n('power') / 60 / 20;
          v.connector = 'Connected';
        } else {
          v.power = 0;
          v.connector = 'Idle';
        }
        break;
      case 'rain_wind':
        v.rainfall = Math.min(30, Math.max(0, n('rainfall') + (Math.random() < 0.15 ? Math.random() * 1.2 : -Math.random() * 0.3)));
        v.totalRainfall = n('totalRainfall') + Math.max(0, n('rainfall')) / 1200;
        v.windSpeed = Math.max(0, randWalk(n('windSpeed'), 0.08, 0, 80));
        v.windGust = Math.max(n('windSpeed'), randWalk(n('windGust'), 0.1, 0, 110));
        if (Math.random() < 0.08) {
          v.windDirection = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.floor(Math.random() * 8)];
        }
        break;
      case 'industrial_machine':
        if (d.power === 'on') {
          v.rpm = randWalk(n('rpm'), 0.02, 0, 3500);
          v.current = randWalk(n('current'), 0.05, 0, 25);
          v.vibration = Math.max(0, randWalk(n('vibration'), 0.12, 0, 10));
          v.temp = randWalk(n('temp'), 0.03, 30, 95);
          v.runHours = n('runHours') + 1 / 1200;
          v.status = n('vibration') > 7 ? 'Fault' : 'Running';
          v.health = Math.max(0, Math.min(100, n('health') - (n('vibration') > 7 ? 0.05 : 0.002)));
        } else {
          v.rpm = 0;
          v.current = 0;
          v.status = 'Idle';
        }
        break;
      case 'agri_controller':
        if (d.power === 'on') {
          v.soilMoisture = randWalk(n('soilMoisture'), 0.03, 0, 100);
          v.pump = 'Running';
        } else {
          v.pump = 'Idle';
        }
        v.soilTemp = randWalk(n('soilTemp'), 0.02, 15, 40);
        v.humidity = Math.max(10, Math.min(100, randWalk(n('humidity'), 0.02, 10, 100)));
        v.lightIntensity = Math.max(0, randWalk(n('lightIntensity'), 0.1, 0, 100000));
        break;
      case 'gps_tracker':
        if (d.power === 'on') {
          v.speed = Math.max(0, randWalk(n('speed'), 0.2, 5, 90));
          v.odometer = n('odometer') + n('speed') / 1200;
          v.ignition = 'ON';
        } else {
          v.speed = 0;
          v.ignition = 'OFF';
        }
        v.fuelLevel = Math.max(0, n('fuelLevel') - Math.random() * 0.02);
        break;
      case 'building_gateway':
        v.connectedDevices = Math.max(0, Math.round(randWalk(n('connectedDevices'), 0.03, 0, 300)));
        v.temp = randWalk(n('temp'), 0.02, 18, 32);
        v.humidity = Math.max(20, Math.min(80, randWalk(n('humidity'), 0.02, 20, 80)));
        v.energyLoad = randWalk(n('energyLoad'), 0.05, 0, 150);
        v.uptime = Math.min(100, Math.max(90, randWalk(n('uptime'), 0.002, 90, 100)));
        break;
      case 'cctv_gateway':
        v.camerasOnline = Math.max(0, Math.round(randWalk(n('camerasOnline'), 0.01, 0, 32)));
        v.storageUsed = Math.min(100, n('storageUsed') + Math.random() * 0.05);
        v.bandwidth = randWalk(n('bandwidth'), 0.08, 0, 100);
        if (Math.random() < 0.3) v.motionEvents = n('motionEvents') + Math.round(Math.random() * 3);
        v.recording = d.power === 'on' ? 'Active' : 'Paused';
        break;
      case 'fleet_gateway':
        v.vehiclesConnected = Math.max(0, Math.round(randWalk(n('vehiclesConnected'), 0.02, 0, 60)));
        v.avgSpeed = Math.max(0, randWalk(n('avgSpeed'), 0.1, 0, 80));
        v.activeTrips = Math.max(0, Math.round(randWalk(n('activeTrips'), 0.1, 0, 30)));
        if (Math.random() < 0.03) v.alertsToday = n('alertsToday') + 1;
        break;
      case 'smart_home':
        v.devicesConnected = Math.max(0, Math.round(randWalk(n('devicesConnected'), 0.02, 0, 60)));
        v.temp = randWalk(n('temp'), 0.02, 15, 35);
        v.humidity = Math.max(20, Math.min(80, randWalk(n('humidity'), 0.02, 20, 80)));
        v.energyUsage = Math.max(0, n('energyUsage') + Math.random() * 0.02);
        v.mode = d.power === 'on' ? 'Home' : 'Away';
        break;
      case 'fire_alarm_gateway':
        if (Math.random() < 0.01) v.activeAlarms = Math.min(n('zonesMonitored'), n('activeAlarms') + 1);
        else if (n('activeAlarms') > 0 && Math.random() < 0.3) v.activeAlarms = n('activeAlarms') - 1;
        v.status = n('activeAlarms') > 0 ? 'Alarm' : 'Normal';
        break;
      case 'smoke_detector':
        v.smokeLevel = Math.max(0, randWalk(n('smokeLevel'), 0.15, 0, 100));
        v.temp = randWalk(n('temp'), 0.02, 15, 60);
        v.status = n('smokeLevel') > 40 ? 'Smoke Detected' : 'Clear';
        break;
      case 'irrigation_controller':
        if (d.power === 'on') {
          v.flowRate = randWalk(n('flowRate'), 0.05, 0, 150);
          v.waterUsedToday = n('waterUsedToday') + n('flowRate') / 60;
          v.schedule = 'Active';
        } else {
          v.flowRate = 0;
          v.schedule = 'Paused';
        }
        v.soilMoisture = randWalk(n('soilMoisture'), 0.02, 0, 100);
        break;
      case 'machine_monitor_unit':
        v.avgVibration = Math.max(0, randWalk(n('avgVibration'), 0.08, 0, 10));
        v.avgHealth = Math.max(0, Math.min(100, n('avgHealth') - (n('avgVibration') > 6 ? 0.03 : 0.001)));
        if (Math.random() < 0.02) v.faultsToday = n('faultsToday') + 1;
        break;
      case 'water_flow_meter':
        if (d.power === 'on') {
          v.flowRate = randWalk(n('flowRate'), 0.05, 0, 300);
          v.totalVolume = n('totalVolume') + n('flowRate') / 60;
          v.pressure = randWalk(n('pressure'), 0.03, 0.5, 6);
        } else {
          v.flowRate = 0;
        }
        v.temp = randWalk(n('temp'), 0.02, 15, 35);
        break;
      case 'generator_monitor':
        if (d.power === 'on' || !d.mainsAvailable) {
          v.status = 'Running';
          v.load = randWalk(n('load') || 45, 0.06, 15, 95);
          v.voltage = randWalk(n('voltage'), 0.01, 380, 440);
          v.runHours = n('runHours') + 1 / 1200;
          v.fuelLevel = Math.max(0, n('fuelLevel') - (n('load') / 100) * 0.02);
          v.temp = randWalk(n('temp'), 0.03, 40, 110);
        } else {
          v.status = 'Standby';
          v.load = 0;
          v.temp = randWalk(n('temp'), 0.01, 25, 45);
        }
        break;
    }

    const primaryVal = v[t.primary];
    if (typeof primaryVal === 'number') {
      d.history.push(primaryVal);
      if (d.history.length > 24) d.history.shift();
    }
    return d;
  });

  return { devices: updated, newNotifications };
}

export function applyMainsChange(
  d: Device,
  mainsAvailable: boolean
): { device: Device; notification: PowerNotification } {
  const nowStr = new Date().toLocaleTimeString();
  const fullNow = new Date().toLocaleString();
  const next: Device = {
    ...d,
    mainsAvailable,
    values: { ...d.values },
  };

  if (mainsAvailable) {
    next.status = 'online';
    next.powerSource = 'mains';
    if (next.batteryPct <= 0) next.batteryPct = 12;
    next.batteryVoltage = estimateBatteryVoltage(next.batteryPct);
    next.backupRuntimeMins = estimateBackupMinutes(next.batteryPct, next.type);
    next.lastPowerEvent = 'Mains power restored · Switched from Battery';
    next.lastPowerEventAt = nowStr;
    return {
      device: next,
      notification: {
        id: uid('notif'),
        timestamp: fullNow,
        deviceId: next.id,
        deviceName: next.name,
        location: next.location,
        kind: 'mains_restored',
        mainsAvailable: true,
        powerSource: 'mains',
        batteryPct: next.batteryPct,
        message: `${next.name} (${next.location}) mains power restored — switched back to Mains Supply (Battery ${Math.round(next.batteryPct)}% recharging).`,
        read: false,
      },
    };
  }

  if (next.batteryPct > 0) {
    next.status = 'online';
    next.powerSource = 'battery';
    next.lastPowerEvent = 'No Mains Power · Operating on Battery Supply';
    next.lastPowerEventAt = nowStr;
    return {
      device: next,
      notification: {
        id: uid('notif'),
        timestamp: fullNow,
        deviceId: next.id,
        deviceName: next.name,
        location: next.location,
        kind: next.batteryPct <= 25 ? 'battery_low' : 'mains_lost',
        mainsAvailable: false,
        powerSource: 'battery',
        batteryPct: next.batteryPct,
        message: `${next.name} (${next.location}) mains power unavailable — operating on Battery Supply (${Math.round(next.batteryPct)}%, ~${next.backupRuntimeMins}m est.).`,
        read: false,
      },
    };
  }

  next.status = 'offline';
  next.power = 'off';
  next.powerSource = 'offline';
  next.lastPowerEvent = 'No Mains & 0% Battery · Offline';
  next.lastPowerEventAt = nowStr;
  return {
    device: next,
    notification: {
      id: uid('notif'),
      timestamp: fullNow,
      deviceId: next.id,
      deviceName: next.name,
      location: next.location,
      kind: 'battery_depleted',
      mainsAvailable: false,
      powerSource: 'offline',
      batteryPct: 0,
      message: `${next.name} (${next.location}) lost mains power with 0% battery and went offline.`,
      read: false,
    },
  };
}
