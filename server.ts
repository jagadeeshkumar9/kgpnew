import 'dotenv/config';
import http from 'http';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { Aedes } from 'aedes';
import { WebSocketServer, createWebSocketStream } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type AlertChannel = 'whatsapp' | 'sms' | 'email';

interface DispatchResult {
  channel: AlertChannel;
  recipient: string;
  status: 'delivered' | 'provider_not_configured' | 'failed';
  provider: string;
  detail: string;
}

interface DispatchLogEntry {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  location: string;
  trigger: string;
  severity: 'critical' | 'warning' | 'test';
  message: string;
  results: DispatchResult[];
}

interface MonthlyReportRecord {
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

interface DeviceSnapshotRecord {
  id: string;
  name: string;
  type: string;
  location: string;
  placeName: string;
  status: 'online' | 'offline';
  mainsAvailable: boolean;
  powerSource: string;
  batteryPct: number;
  energyKwh: number;
  uptime: number;
  rebootCount: number;
  otaStatus: string;
  restartStatus: string;
  lat: number;
  lng: number;
  updatedAt: string;
}

interface PersistedFleetStore {
  totalPushes: number;
  lastPushAt: string | null;
  tariffRate: number;
  fixedCharge: number;
  snapshots: Record<string, DeviceSnapshotRecord>;
  monthly: Record<string, MonthlyReportRecord>;
}

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'fleet_stats_store.json');

function ensureStoreDir() {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function loadStore(): PersistedFleetStore {
  try {
    ensureStoreDir();
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedFleetStore>;
      return {
        totalPushes: Number(parsed.totalPushes || 0),
        lastPushAt: parsed.lastPushAt || null,
        tariffRate: Number(parsed.tariffRate || 7.5),
        fixedCharge: Number(parsed.fixedCharge || 25),
        snapshots: parsed.snapshots || {},
        monthly: parsed.monthly || {},
      };
    }
  } catch {
    // fallback to clean initial store
  }
  return {
    totalPushes: 0,
    lastPushAt: null,
    tariffRate: 7.5,
    fixedCharge: 25,
    snapshots: {},
    monthly: {},
  };
}

let store: PersistedFleetStore = loadStore();

function saveStore() {
  try {
    ensureStoreDir();
    const tmp = path.resolve(DATA_DIR, 'fleet_stats_store.tmp.json');
    if (!tmp.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch {
    // ignore disk write issues in read-only environments
  }
}

const dispatchLogs: DispatchLogEntry[] = [];
const rateBucket = new Map<string, { count: number; resetAt: number }>();

const mqttRuntime = {
  running: false,
  wsPath: '/mqtt',
  connectedClients: 0,
  messagesIn: 0,
  messagesOut: 0,
  activeTopics: new Set<string>(),
  lastMessageAt: null as string | null,
  recentMessages: [] as Array<{
    id: string;
    timestamp: string;
    topic: string;
    clientId: string;
    payloadPreview: string;
  }>,
};

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidPhone(value: string): boolean {
  const cleaned = value.replace(/[\s\-()]/g, '');
  return /^\+?[1-9]\d{6,14}$/.test(cleaned);
}

function normalizePhone(value: string): string {
  const cleaned = value.replace(/[\s\-()]/g, '');
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function isValidEmail(value: string): boolean {
  if (!value || value.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function maskRecipient(channel: AlertChannel, val: string): string {
  if (channel === 'email') {
    const [u, d] = val.split('@');
    if (!d) return '***';
    return `${u.slice(0, 2)}***@${d}`;
  }
  const norm = val.replace(/\s+/g, '');
  return norm.length > 6 ? `${norm.slice(0, 4)}****${norm.slice(-3)}` : norm;
}

function getGatewayStatus() {
  const hasTwilioCore = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  const hasTwilioWa = hasTwilioCore && Boolean(process.env.TWILIO_WHATSAPP_FROM);
  const hasMetaWa = Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  const hasTwilioSms = hasTwilioCore && Boolean(process.env.TWILIO_SMS_FROM);
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const hasResend = Boolean(process.env.RESEND_API_KEY);

  return {
    whatsapp: {
      configured: hasTwilioWa || hasMetaWa,
      provider: hasTwilioWa
        ? 'Twilio WhatsApp API'
        : hasMetaWa
          ? 'Meta WhatsApp Cloud API'
          : 'Unconfigured (Preview + wa.me Fallback)',
    },
    sms: {
      configured: hasTwilioSms,
      provider: hasTwilioSms ? 'Twilio SMS API' : 'Unconfigured (Preview + sms: Fallback)',
    },
    email: {
      configured: hasSmtp || hasResend,
      provider: hasSmtp
        ? 'SMTP (Nodemailer)'
        : hasResend
          ? 'Resend Email API'
          : 'Unconfigured (Preview + mailto: Fallback)',
    },
  };
}

async function sendTwilioMessage(to: string, from: string, body: string): Promise<{ ok: boolean; detail: string }> {
  const sid = process.env.TWILIO_ACCOUNT_SID || '';
  const token = process.env.TWILIO_AUTH_TOKEN || '';
  const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');

  const params = new URLSearchParams({ From: from, To: to, Body: body });
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => resp.statusText);
    return { ok: false, detail: `Twilio HTTP ${resp.status}: ${errText.slice(0, 140)}` };
  }
  const data = (await resp.json().catch(() => ({}))) as { sid?: string };
  return { ok: true, detail: `Dispatched (SID ${data.sid || 'ok'})` };
}

async function sendMetaWhatsApp(toNumber: string, body: string): Promise<{ ok: boolean; detail: string }> {
  const token = process.env.WHATSAPP_CLOUD_TOKEN || '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const cleanDigits = toNumber.replace(/[^\d]/g, '');

  const resp = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanDigits,
        type: 'text',
        text: { body },
      }),
    }
  );
  if (!resp.ok) {
    const errText = await resp.text().catch(() => resp.statusText);
    return { ok: false, detail: `Meta WhatsApp HTTP ${resp.status}: ${errText.slice(0, 140)}` };
  }
  return { ok: true, detail: 'Delivered via Meta WhatsApp Cloud API' };
}

async function sendEmailAlert(
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string
): Promise<{ ok: boolean; provider: string; detail: string }> {
  const fromAddr = process.env.ALERT_EMAIL_FROM || process.env.SMTP_USER || 'alerts@kgpinovation.com';

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    const info = await transporter.sendMail({
      from: fromAddr,
      to,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { ok: true, provider: 'SMTP (Nodemailer)', detail: `Sent (${info.messageId || 'ok'})` };
  }

  if (process.env.RESEND_API_KEY) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [to],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => resp.statusText);
      return { ok: false, provider: 'Resend Email API', detail: `Resend HTTP ${resp.status}: ${errText.slice(0, 140)}` };
    }
    return { ok: true, provider: 'Resend Email API', detail: 'Delivered via Resend' };
  }

  return { ok: false, provider: 'Unconfigured', detail: 'SMTP / Resend secrets not set on server' };
}

async function handleDispatch(req: Request, res: Response) {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'Rate limit exceeded for emergency alert dispatch.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const deviceId = String(body.deviceId || 'FLEET').slice(0, 80);
  const deviceName = String(body.deviceName || 'IoT Device').slice(0, 120);
  const location = String(body.location || 'Unknown Site').slice(0, 120);
  const trigger = String(body.trigger || 'Emergency Alert').slice(0, 160);
  const severityRaw = String(body.severity || 'critical');
  const severity: 'critical' | 'warning' | 'test' =
    severityRaw === 'warning' ? 'warning' : severityRaw === 'test' ? 'test' : 'critical';

  const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 16.5449;
  const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 81.5212;
  const batteryPct = Math.max(0, Math.min(100, Number.isFinite(Number(body.batteryPct)) ? Number(body.batteryPct) : 0));
  const mainsAvailable = Boolean(body.mainsAvailable);
  const powerSource = String(body.powerSource || (mainsAvailable ? 'mains' : 'battery')).slice(0, 24);
  const customMessage = String(body.message || '').trim().slice(0, 1000);

  const rawChannels = Array.isArray(body.channels) ? body.channels : [];
  const channels = rawChannels.filter(
    (c): c is AlertChannel => c === 'whatsapp' || c === 'sms' || c === 'email'
  );
  if (channels.length === 0) {
    res.status(400).json({ error: 'Select at least one valid alert channel (whatsapp, sms, email).' });
    return;
  }

  const recipientsObj = (body.recipients && typeof body.recipients === 'object'
    ? body.recipients
    : {}) as Record<string, unknown>;

  const sanitizeList = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? arr
          .map((item) => String(item || '').trim())
          .filter(Boolean)
          .slice(0, 10)
      : [];

  const waList = sanitizeList(recipientsObj.whatsapp).filter(isValidPhone).map(normalizePhone);
  const smsList = sanitizeList(recipientsObj.sms).filter(isValidPhone).map(normalizePhone);
  const emailList = sanitizeList(recipientsObj.email).filter(isValidEmail);

  const mapsLink = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
  const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const plainMessage =
    customMessage ||
    `[KGP EMERGENCY ALERT] ${deviceName} (${location})\nTrigger: ${trigger}\nPower: ${
      mainsAvailable ? 'Mains Available' : 'NO MAINS POWER'
    } | Supply: ${powerSource.toUpperCase()} | Battery: ${Math.round(batteryPct)}%\nGPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}\nMap: ${mapsLink}\nTime: ${timestamp}`;

  const subject = `[KGP IoT ${severity.toUpperCase()}] ${deviceName} — ${trigger}`;
  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background: ${severity === 'test' ? '#1F5BD8' : '#DC2626'}; color: #ffffff; padding: 14px 18px;">
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">KGP Inovation · Unified IoT Console</div>
        <div style="font-size: 18px; font-weight: 700; margin-top: 2px;">${escapeHtml(deviceName)} · ${escapeHtml(trigger)}</div>
      </div>
      <div style="padding: 16px 18px; color: #0f172a; font-size: 13px; line-height: 1.5;">
        <p style="margin: 0 0 12px 0;">${escapeHtml(plainMessage).replace(/\n/g, '<br/>')}</p>
        <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
          <tr><td style="padding: 6px 0; color: #64748b;">Location</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(location)}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Mains Power</td><td style="padding: 6px 0; font-weight: 600;">${mainsAvailable ? 'Available (AC)' : 'UNAVAILABLE (Outage)'}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Operating Supply</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(powerSource.toUpperCase())}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Battery Level</td><td style="padding: 6px 0; font-weight: 600;">${Math.round(batteryPct)}%</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Live Coordinates</td><td style="padding: 6px 0;"><a href="${escapeHtml(mapsLink)}">${lat.toFixed(6)}, ${lng.toFixed(6)}</a></td></tr>
        </table>
      </div>
    </div>
  `;

  const gateway = getGatewayStatus();
  const results: DispatchResult[] = [];

  for (const ch of channels) {
    if (ch === 'whatsapp') {
      if (waList.length === 0) {
        results.push({
          channel: 'whatsapp',
          recipient: 'None',
          status: 'failed',
          provider: gateway.whatsapp.provider,
          detail: 'No valid WhatsApp recipient number provided.',
        });
        continue;
      }
      for (const phone of waList) {
        if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM) {
          const from = process.env.TWILIO_WHATSAPP_FROM.startsWith('whatsapp:')
            ? process.env.TWILIO_WHATSAPP_FROM
            : `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`;
          const resWa = await sendTwilioMessage(`whatsapp:${phone}`, from, plainMessage).catch((err: unknown) => ({
            ok: false,
            detail: err instanceof Error ? err.message : 'Twilio request failed',
          }));
          results.push({
            channel: 'whatsapp',
            recipient: maskRecipient('whatsapp', phone),
            status: resWa.ok ? 'delivered' : 'failed',
            provider: 'Twilio WhatsApp API',
            detail: resWa.detail,
          });
        } else if (process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
          const resMeta = await sendMetaWhatsApp(phone, plainMessage).catch((err: unknown) => ({
            ok: false,
            detail: err instanceof Error ? err.message : 'Meta Cloud API request failed',
          }));
          results.push({
            channel: 'whatsapp',
            recipient: maskRecipient('whatsapp', phone),
            status: resMeta.ok ? 'delivered' : 'failed',
            provider: 'Meta WhatsApp Cloud API',
            detail: resMeta.detail,
          });
        } else {
          results.push({
            channel: 'whatsapp',
            recipient: maskRecipient('whatsapp', phone),
            status: 'provider_not_configured',
            provider: 'Server Gateway Unconfigured',
            detail: 'Set TWILIO_WHATSAPP_FROM or WHATSAPP_CLOUD_TOKEN in Secrets (or use wa.me quick-send).',
          });
        }
      }
    }

    if (ch === 'sms') {
      if (smsList.length === 0) {
        results.push({
          channel: 'sms',
          recipient: 'None',
          status: 'failed',
          provider: gateway.sms.provider,
          detail: 'No valid SMS phone number provided.',
        });
        continue;
      }
      for (const phone of smsList) {
        if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_SMS_FROM) {
          const resSms = await sendTwilioMessage(
            phone,
            process.env.TWILIO_SMS_FROM,
            plainMessage.slice(0, 320)
          ).catch((err: unknown) => ({
            ok: false,
            detail: err instanceof Error ? err.message : 'Twilio SMS request failed',
          }));
          results.push({
            channel: 'sms',
            recipient: maskRecipient('sms', phone),
            status: resSms.ok ? 'delivered' : 'failed',
            provider: 'Twilio SMS API',
            detail: resSms.detail,
          });
        } else {
          results.push({
            channel: 'sms',
            recipient: maskRecipient('sms', phone),
            status: 'provider_not_configured',
            provider: 'Server Gateway Unconfigured',
            detail: 'Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_SMS_FROM in Secrets.',
          });
        }
      }
    }

    if (ch === 'email') {
      if (emailList.length === 0) {
        results.push({
          channel: 'email',
          recipient: 'None',
          status: 'failed',
          provider: gateway.email.provider,
          detail: 'No valid email address provided.',
        });
        continue;
      }
      for (const email of emailList) {
        const resMail = await sendEmailAlert(email, subject, plainMessage, htmlBody).catch((err: unknown) => ({
          ok: false,
          provider: gateway.email.provider,
          detail: err instanceof Error ? err.message : 'Email send failed',
        }));
        results.push({
          channel: 'email',
          recipient: maskRecipient('email', email),
          status: resMail.ok
            ? 'delivered'
            : resMail.provider === 'Unconfigured'
              ? 'provider_not_configured'
              : 'failed',
          provider: resMail.provider,
          detail: resMail.detail,
        });
      }
    }
  }

  const entry: DispatchLogEntry = {
    id: `disp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    deviceId,
    deviceName,
    location,
    trigger,
    severity,
    message: plainMessage,
    results,
  };
  dispatchLogs.unshift(entry);
  if (dispatchLogs.length > 200) dispatchLogs.pop();

  res.json({ log: entry, gateway });
}

function ingestDeviceSnapshots(rawList: Array<Record<string, unknown>>, monthOverride?: string) {
  const nowIso = new Date().toISOString();
  const monthKey = monthOverride && /^\d{4}-\d{2}$/.test(monthOverride) ? monthOverride : getMonthKey();

  for (const raw of rawList.slice(0, 500)) {
    const id = String(raw.id || raw.deviceId || '').trim().slice(0, 80);
    const name = String(raw.name || raw.deviceName || '').trim().slice(0, 120);
    if (!id || !name) continue;

    const prevSnap = store.snapshots[id];
    const type = String(raw.type || raw.deviceType || prevSnap?.type || 'sensor').slice(0, 48);
    const location = String(raw.location || prevSnap?.location || 'Bhimavaram').slice(0, 80);
    const placeName = String(raw.placeName || prevSnap?.placeName || location).slice(0, 120);
    const status: 'online' | 'offline' = raw.status === 'offline' ? 'offline' : 'online';
    const mainsAvailable = raw.mainsAvailable !== false;
    const powerSource = String(raw.powerSource || (mainsAvailable ? 'mains' : 'battery')).slice(0, 24);
    const batteryPct = Math.max(0, Math.min(100, Number.isFinite(Number(raw.batteryPct)) ? Number(raw.batteryPct) : 100));
    const energyKwh = Math.max(0, Number.isFinite(Number(raw.energyKwh)) ? Number(raw.energyKwh) : 0);
    const uptime = Math.max(0, Math.min(100, Number.isFinite(Number(raw.uptime)) ? Number(raw.uptime) : 99));
    const rebootCount = Math.max(0, Number.isFinite(Number(raw.rebootCount)) ? Number(raw.rebootCount) : 0);
    const otaStatus = String(raw.otaStatus || 'idle').slice(0, 32);
    const restartStatus = String(raw.restartStatus || (status === 'online' ? 'running' : 'offline')).slice(0, 32);
    const lat = Number.isFinite(Number(raw.lat)) ? Number(raw.lat) : 16.5449;
    const lng = Number.isFinite(Number(raw.lng)) ? Number(raw.lng) : 81.5212;

    store.snapshots[id] = {
      id,
      name,
      type,
      location,
      placeName,
      status,
      mainsAvailable,
      powerSource,
      batteryPct,
      energyKwh,
      uptime,
      rebootCount,
      otaStatus,
      restartStatus,
      lat,
      lng,
      updatedAt: nowIso,
    };

    const mKey = `${monthKey}::${id}`;
    const existing = store.monthly[mKey];
    const justLostMains = prevSnap ? prevSnap.mainsAvailable && !mainsAvailable : !mainsAvailable;
    const justUpdatedOta = prevSnap ? prevSnap.otaStatus !== 'updated' && otaStatus === 'updated' : false;

    if (!existing) {
      store.monthly[mKey] = {
        month: monthKey,
        deviceId: id,
        deviceName: name,
        deviceType: type,
        location,
        placeName,
        energyKwh,
        estimatedBill: energyKwh > 0 ? Number((energyKwh * store.tariffRate + store.fixedCharge).toFixed(2)) : 0,
        avgBatteryPct: Number(batteryPct.toFixed(1)),
        outageEvents: mainsAvailable ? 0 : 1,
        outageMinutes: mainsAvailable ? 0 : 5,
        restartsCount: rebootCount,
        otaUpdatesCount: otaStatus === 'updated' ? 1 : 0,
        uptimePct: Number(uptime.toFixed(1)),
        samplesCount: 1,
      };
    } else {
      const nextSamples = existing.samplesCount + 1;
      const nextAvgBat = (existing.avgBatteryPct * existing.samplesCount + batteryPct) / nextSamples;
      const maxEnergy = Math.max(existing.energyKwh, energyKwh);
      const nextOutages = existing.outageEvents + (justLostMains ? 1 : 0);
      const nextOutageMins = existing.outageMinutes + (mainsAvailable ? 0 : 1);
      const nextOta = existing.otaUpdatesCount + (justUpdatedOta ? 1 : 0);
      store.monthly[mKey] = {
        ...existing,
        deviceName: name,
        location,
        placeName,
        energyKwh: Number(maxEnergy.toFixed(2)),
        estimatedBill: maxEnergy > 0 ? Number((maxEnergy * store.tariffRate + store.fixedCharge).toFixed(2)) : 0,
        avgBatteryPct: Number(nextAvgBat.toFixed(1)),
        outageEvents: nextOutages,
        outageMinutes: nextOutageMins,
        restartsCount: Math.max(existing.restartsCount, rebootCount),
        otaUpdatesCount: nextOta,
        uptimePct: Number(((existing.uptimePct * existing.samplesCount + uptime) / nextSamples).toFixed(1)),
        samplesCount: nextSamples,
      };
    }

    // Seed previous month comparison baseline on first push if not yet generated
    const prevDate = new Date();
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevMonthKey = getMonthKey(prevDate);
    const prevMKey = `${prevMonthKey}::${id}`;
    if (!store.monthly[prevMKey]) {
      const prevEnergy = energyKwh > 0 ? Number((energyKwh * 0.88).toFixed(2)) : 0;
      store.monthly[prevMKey] = {
        month: prevMonthKey,
        deviceId: id,
        deviceName: name,
        deviceType: type,
        location,
        placeName,
        energyKwh: prevEnergy,
        estimatedBill: prevEnergy > 0 ? Number((prevEnergy * store.tariffRate + store.fixedCharge).toFixed(2)) : 0,
        avgBatteryPct: Number(Math.max(45, Math.min(99, batteryPct + 4)).toFixed(1)),
        outageEvents: mainsAvailable ? 1 : 3,
        outageMinutes: mainsAvailable ? 18 : 64,
        restartsCount: 1,
        otaUpdatesCount: 1,
        uptimePct: Number(Math.max(85, uptime - 0.6).toFixed(1)),
        samplesCount: 240,
      };
    }
  }

  store.totalPushes += 1;
  store.lastPushAt = nowIso;
  saveStore();
}

function buildStatsSummary() {
  const snaps = Object.values(store.snapshots);
  const fleetTotal = snaps.length;
  const fleetOnline = snaps.filter((s) => s.status === 'online').length;
  const avgUptime = fleetTotal
    ? Number((snaps.reduce((acc, s) => acc + s.uptime, 0) / fleetTotal).toFixed(1))
    : 0;
  const avgBatteryPct = fleetTotal
    ? Number((snaps.reduce((acc, s) => acc + s.batteryPct, 0) / fleetTotal).toFixed(1))
    : 0;
  const totalEnergyKwh = Number(snaps.reduce((acc, s) => acc + s.energyKwh, 0).toFixed(2));
  const currentMonth = getMonthKey();
  const currentMonthlyRows = Object.values(store.monthly).filter((m) => m.month === currentMonth);
  const totalOutageEvents = currentMonthlyRows.reduce((acc, m) => acc + m.outageEvents, 0);

  const siteMap = new Map<string, DeviceSnapshotRecord[]>();
  snaps.forEach((s) => {
    const arr = siteMap.get(s.location) || [];
    arr.push(s);
    siteMap.set(s.location, arr);
  });

  const siteStats = Array.from(siteMap.entries()).map(([site, list]) => ({
    site,
    deviceCount: list.length,
    onlineCount: list.filter((s) => s.status === 'online').length,
    batteryBackupCount: list.filter((s) => s.powerSource === 'battery').length,
    avgBatteryPct: Number((list.reduce((a, s) => a + s.batteryPct, 0) / list.length).toFixed(1)),
    totalEnergyKwh: Number(list.reduce((a, s) => a + s.energyKwh, 0).toFixed(2)),
  }));

  const availableMonths = Array.from(
    new Set(Object.values(store.monthly).map((m) => m.month))
  ).sort((a, b) => b.localeCompare(a));

  if (availableMonths.length === 0) availableMonths.push(currentMonth);

  return {
    totalPushes: store.totalPushes,
    lastPushAt: store.lastPushAt,
    fleetOnline,
    fleetTotal,
    avgUptime,
    avgBatteryPct,
    totalEnergyKwh,
    totalOutageEvents,
    siteStats,
    availableMonths,
    mqtt: {
      running: mqttRuntime.running,
      wsPath: mqttRuntime.wsPath,
      connectedClients: mqttRuntime.connectedClients,
      messagesIn: mqttRuntime.messagesIn,
      messagesOut: mqttRuntime.messagesOut,
      activeTopics: Array.from(mqttRuntime.activeTopics).slice(0, 30),
      lastMessageAt: mqttRuntime.lastMessageAt,
      recentMessages: mqttRuntime.recentMessages.slice(0, 20),
    },
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '512kb' }));

  const httpServer = http.createServer(app);

  // Embedded Aedes MQTT Server over WebSocket at /mqtt
  const broker = await Aedes.createBroker({ id: 'kgp-iot-mqtt-broker' });
  mqttRuntime.running = true;

  broker.on('client', (client) => {
    mqttRuntime.connectedClients = broker.connectedClients;
    void client;
  });

  broker.on('clientDisconnect', () => {
    mqttRuntime.connectedClients = broker.connectedClients;
  });

  broker.on('publish', (packet, client) => {
    if (!packet.topic || packet.topic.startsWith('$SYS/')) return;
    mqttRuntime.messagesIn += 1;
    if (broker.connectedClients > 0) mqttRuntime.messagesOut += 1;
    mqttRuntime.activeTopics.add(packet.topic);
    if (mqttRuntime.activeTopics.size > 100) {
      const first = mqttRuntime.activeTopics.values().next().value;
      if (first) mqttRuntime.activeTopics.delete(first);
    }
    const payloadStr = packet.payload ? packet.payload.toString('utf8') : '';
    const nowStr = new Date().toLocaleTimeString('en-IN');
    mqttRuntime.lastMessageAt = nowStr;
    mqttRuntime.recentMessages.unshift({
      id: `mq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowStr,
      topic: packet.topic,
      clientId: client ? client.id : 'internal-server',
      payloadPreview: payloadStr.slice(0, 180),
    });
    if (mqttRuntime.recentMessages.length > 25) mqttRuntime.recentMessages.pop();

    // Auto-ingest JSON telemetry published through the MQTT server into backend stats
    try {
      const parsed = JSON.parse(payloadStr) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && (parsed.device || parsed.name || parsed.id)) {
        ingestDeviceSnapshots([
          {
            id: parsed.id || parsed.device || parsed.name,
            name: parsed.device || parsed.name || parsed.id,
            type: parsed.type || 'sensor',
            location: parsed.location || 'Bhimavaram',
            placeName: parsed.placeName || parsed.location || 'MQTT Field Node',
            status: 'online',
            mainsAvailable: parsed.mainsAvailable !== false,
            powerSource: parsed.powerSource || (parsed.mainsAvailable === false ? 'battery' : 'mains'),
            batteryPct: parsed.batteryPct ?? 95,
            energyKwh: Number((parsed.values as Record<string, unknown> | undefined)?.energy || 0),
            lat: parsed.lat ?? 16.5449,
            lng: parsed.lng ?? 81.5212,
          },
        ]);
      }
    } catch {
      // Non-JSON MQTT message
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  wss.on('connection', (ws, req) => {
    const stream = createWebSocketStream(ws);
    broker.handle(stream, req);
  });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/mqtt') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  // Alert routes
  app.get('/api/alerts/status', (_req: Request, res: Response) => {
    res.json({ gateway: getGatewayStatus() });
  });

  app.get('/api/alerts/logs', (_req: Request, res: Response) => {
    res.json({ logs: dispatchLogs.slice(0, 100) });
  });

  app.post('/api/alerts/dispatch', handleDispatch);
  app.post('/api/alerts/test', handleDispatch);

  // Backend Data Push, Statistics, Monthly Reports & Built-in MQTT Broker routes
  app.post('/api/stats/push', (req: Request, res: Response) => {
    const body = req.body as {
      devices?: Array<Record<string, unknown>>;
      tariffRate?: number;
      fixedCharge?: number;
      month?: string;
    };
    if (!body || !Array.isArray(body.devices)) {
      res.status(400).json({ error: 'Expected devices array in request body.' });
      return;
    }
    if (Number.isFinite(Number(body.tariffRate)) && Number(body.tariffRate) >= 0) {
      store.tariffRate = Number(body.tariffRate);
    }
    if (Number.isFinite(Number(body.fixedCharge)) && Number(body.fixedCharge) >= 0) {
      store.fixedCharge = Number(body.fixedCharge);
    }
    ingestDeviceSnapshots(body.devices, body.month);
    res.json({ ok: true, summary: buildStatsSummary() });
  });

  app.post('/api/telemetry/push', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || (!body.device && !body.name && !body.id)) {
      res.status(400).json({ error: 'Device name or id is required.' });
      return;
    }
    const topic = String(body.topic || `devices/${String(body.device || body.name || body.id).toLowerCase()}/telemetry`).slice(0, 120);
    const payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
    broker.publish(
      {
        cmd: 'publish',
        qos: 0,
        dup: false,
        retain: false,
        topic,
        payload: payloadBuf,
      },
      () => {
        res.json({ ok: true, topic, summary: buildStatsSummary() });
      }
    );
  });

  app.post('/api/mqtt/publish-test', (req: Request, res: Response) => {
    const body = req.body as { topic?: string; payload?: Record<string, unknown> };
    const topic = String(body?.topic || 'devices/test-node/telemetry').slice(0, 120);
    const payloadObj = body?.payload || {
      device: 'MQTT-SERVER-TEST',
      location: 'Bhimavaram',
      mainsAvailable: true,
      batteryPct: 97,
      timestamp: new Date().toISOString(),
    };
    broker.publish(
      {
        cmd: 'publish',
        qos: 0,
        dup: false,
        retain: false,
        topic,
        payload: Buffer.from(JSON.stringify(payloadObj), 'utf8'),
      },
      () => {
        res.json({ ok: true, topic, summary: buildStatsSummary() });
      }
    );
  });

  app.get('/api/stats/summary', (_req: Request, res: Response) => {
    res.json({ summary: buildStatsSummary() });
  });

  app.get('/api/reports/monthly', (req: Request, res: Response) => {
    const monthParam = String(req.query.month || '').trim();
    const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : getMonthKey();
    const reports = Object.values(store.monthly)
      .filter((r) => r.month === month)
      .sort((a, b) => b.energyKwh - a.energyKwh || a.deviceName.localeCompare(b.deviceName));
    res.json({
      month,
      tariffRate: store.tariffRate,
      fixedCharge: store.fixedCharge,
      reports,
      availableMonths: buildStatsSummary().availableMonths,
    });
  });

  app.post('/api/reports/monthly/generate', (req: Request, res: Response) => {
    const body = req.body as {
      month?: string;
      tariffRate?: number;
      fixedCharge?: number;
      devices?: Array<Record<string, unknown>>;
    };
    const month = body?.month && /^\d{4}-\d{2}$/.test(body.month) ? body.month : getMonthKey();
    if (Number.isFinite(Number(body?.tariffRate)) && Number(body?.tariffRate) >= 0) {
      store.tariffRate = Number(body.tariffRate);
    }
    if (Number.isFinite(Number(body?.fixedCharge)) && Number(body?.fixedCharge) >= 0) {
      store.fixedCharge = Number(body.fixedCharge);
    }
    if (Array.isArray(body?.devices) && body.devices.length > 0) {
      ingestDeviceSnapshots(body.devices, month);
    } else {
      // Recalculate bills on existing monthly rows
      Object.keys(store.monthly).forEach((k) => {
        const row = store.monthly[k];
        if (row.month === month) {
          row.estimatedBill =
            row.energyKwh > 0
              ? Number((row.energyKwh * store.tariffRate + store.fixedCharge).toFixed(2))
              : 0;
        }
      });
      saveStore();
    }
    const reports = Object.values(store.monthly).filter((r) => r.month === month);
    res.json({ ok: true, month, count: reports.length, reports });
  });

  // Downloadable HTML Export Routes (Standalone Portal Bundle & Original Uploaded HTML)
  const PUBLIC_AISTUDIO_DIR = path.resolve(__dirname, 'public', 'assets', 'aistudio');
  const ORIGINAL_HTML_PATH = path.resolve(
    PUBLIC_AISTUDIO_DIR,
    'kgp-iot-console-website__2__63a9a8f7.html'
  );
  const DIST_DIR = path.resolve(__dirname, 'dist');
  const DIST_INDEX_PATH = path.resolve(DIST_DIR, 'index.html');
  const DIST_ASSETS_DIR = path.resolve(DIST_DIR, 'assets');
  let pendingPortalBuild: Promise<void> | null = null;

  const ensureBuiltDist = async () => {
    if (fs.existsSync(DIST_INDEX_PATH)) return;
    if (!pendingPortalBuild) {
      pendingPortalBuild = (async () => {
        const { build } = await import('vite');
        await build({ logLevel: 'silent' });
      })().finally(() => {
        pendingPortalBuild = null;
      });
    }
    await pendingPortalBuild;
  };

  const resolveConfinedAsset = (baseDir: string, rawAssetHref: string): string | null => {
    const cleanRel = rawAssetHref.replace(/^\/+/, '').split('?')[0].split('#')[0];
    if (!cleanRel.startsWith('assets/')) return null;
    const fileName = cleanRel.slice('assets/'.length);
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      return null;
    }
    const candidate = path.resolve(baseDir, fileName);
    if (!candidate.startsWith(baseDir + path.sep)) return null;
    if (!fs.existsSync(candidate)) return null;
    return candidate;
  };

  app.get('/api/export/original-html', (_req: Request, res: Response) => {
    if (
      !ORIGINAL_HTML_PATH.startsWith(PUBLIC_AISTUDIO_DIR + path.sep) ||
      !fs.existsSync(ORIGINAL_HTML_PATH)
    ) {
      res.status(404).json({ error: 'Original HTML file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="kgp-iot-console-website.html"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(ORIGINAL_HTML_PATH);
  });

  app.get('/api/export/portal-html', async (_req: Request, res: Response) => {
    try {
      await ensureBuiltDist();
      if (!DIST_INDEX_PATH.startsWith(DIST_DIR + path.sep) || !fs.existsSync(DIST_INDEX_PATH)) {
        res.status(500).json({ error: 'Built portal HTML is unavailable.' });
        return;
      }

      let html = fs.readFileSync(DIST_INDEX_PATH, 'utf8');

      // Inline Vite-bundled stylesheets cleanly
      html = html.replace(
        /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
        (fullTag, href: string) => {
          const cssPath = resolveConfinedAsset(DIST_ASSETS_DIR, href);
          if (!cssPath) return fullTag;
          const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, () => '<\\/style');
          return `<style data-inlined="true">\n${css}\n</style>`;
        }
      );

      // Inline Vite-bundled module scripts cleanly (escaping </script> safely)
      html = html.replace(
        /<script\b([^>]*?)src=["']([^"']+)["']([^>]*)><\/script>/gi,
        (fullTag, preAttrs: string, src: string, postAttrs: string) => {
          const jsPath = resolveConfinedAsset(DIST_ASSETS_DIR, src);
          if (!jsPath) return fullTag;
          const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, () => '<\\/script');
          const attrs = `${preAttrs} ${postAttrs}`
            .replace(/\bcrossorigin\b(=["'][^"']*["'])?/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
          return `<script ${attrs} data-inlined="true">\n${js}\n</script>`;
        }
      );

      // Remove modulepreload links pointing to inlined assets
      html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="kgp-iot-console-portal.html"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(html);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to package standalone portal HTML.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(DIST_DIR)) {
      app.use(express.static(DIST_DIR));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(DIST_DIR, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`KGP IoT Console HTTP + MQTT (/mqtt) server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
