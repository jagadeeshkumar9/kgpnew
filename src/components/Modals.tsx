import React, { useState } from 'react';
import { Camera, Copy, Download, ExternalLink, Mail, MessageCircle, MessageSquare, Printer, Send, ShieldAlert, X } from 'lucide-react';
import type { AlertChannel, ConnectivityType, Device, EmergencyRecipient, UserRole } from '../types/iot';
import { DEVICE_TYPES, typeInfo } from '../data/deviceTypes';
import { generateInoCode, SITE_CENTERS } from '../data/seedDevices';
import { extractExifGpsFromFile, readFileAsDataUrl } from '../utils/deviceMediaAndTools';

/* ======================== CONTROL CONFIRM MODAL ======================== */
export const ControlConfirmModal: React.FC<{
  deviceName: string;
  targetLabel: string;
  expectedPassword: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}> = ({ deviceName, targetLabel, expectedPassword, onCancel, onConfirm }) => {
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || password !== expectedPassword) {
      setErr('Invalid operator password.');
      return;
    }
    if (!reason.trim()) {
      setErr('Reason for control change is required for the audit log.');
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Confirm control change</h3>
          <button type="button" onClick={onCancel} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-slate-800">
          Changing <strong>{deviceName}</strong> to <strong>{targetLabel}</strong>
        </div>
        {err && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700">
            {err}
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Operator password *
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (e.g. admin123)"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Reason for change *
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Manual check due to voltage alert"
            rows={3}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold cursor-pointer"
          >
            Verify &amp; confirm
          </button>
        </div>
      </form>
    </div>
  );
};

/* ======================== ADD DEVICE MODAL ======================== */
export const AddDeviceModal: React.FC<{
  onCancel: () => void;
  onSave: (payload: {
    type: string;
    name: string;
    location: string;
    placeName: string;
    vendor: string;
    conn: ConnectivityType;
    topic: string;
    lat: number;
    lng: number;
    mainsAvailable: boolean;
    photo?: string;
    photoCapturedAt?: string;
    photoGpsSource?: 'EXIF GPS' | 'Live Device GPS';
  }) => void;
}> = ({ onCancel, onSave }) => {
  const [type, setType] = useState('street_light');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('Bhimavaram');
  const [placeName, setPlaceName] = useState('');
  const [vendor, setVendor] = useState('');
  const [conn, setConn] = useState<ConnectivityType>('WiFi');
  const [topic, setTopic] = useState('');
  const [lat, setLat] = useState('16.5449');
  const [lng, setLng] = useState('81.5212');
  const [mainsAvailable, setMainsAvailable] = useState(true);
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [photoCapturedAt, setPhotoCapturedAt] = useState<string | undefined>(undefined);
  const [photoGpsSource, setPhotoGpsSource] = useState<'EXIF GPS' | 'Live Device GPS' | undefined>(undefined);
  const [err, setErr] = useState('');

  const handleLocationChange = (loc: string) => {
    setLocation(loc);
    const site = SITE_CENTERS[loc];
    if (site) {
      setLat((site.lat + (Math.random() * 0.008 - 0.004)).toFixed(5));
      setLng((site.lng + (Math.random() * 0.008 - 0.004)).toFixed(5));
    }
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const [dataUrl, exifGps] = await Promise.all([
        readFileAsDataUrl(file),
        extractExifGpsFromFile(file),
      ]);
      setPhoto(dataUrl);
      setPhotoCapturedAt(new Date().toLocaleString('en-IN'));
      if (exifGps) {
        setLat(exifGps.lat.toFixed(6));
        setLng(exifGps.lng.toFixed(6));
        setPhotoGpsSource('EXIF GPS');
      } else {
        setPhotoGpsSource('Live Device GPS');
      }
    } catch {
      setErr('Could not read device photo file.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      setErr('Device name and location are required.');
      return;
    }
    const parsedLat = parseFloat(lat) || 16.5449;
    const parsedLng = parseFloat(lng) || 81.5212;
    onSave({
      type,
      name: name.trim().toUpperCase(),
      location: location.trim(),
      placeName: placeName.trim() || `${location.trim()} Field Site`,
      vendor: vendor.trim() || 'Unspecified',
      conn,
      topic: topic.trim(),
      lat: parsedLat,
      lng: parsedLng,
      mainsAvailable,
      photo,
      photoCapturedAt,
      photoGpsSource,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg p-5 space-y-3 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Add new IoT device</h3>
          <button type="button" onClick={onCancel} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {err && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700">
            {err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Device type *</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            >
              {Object.entries(DEVICE_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Device name *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TANUKU-SMART-DUSTBIN-02"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Site / City *</label>
            <input
              list="site-suggestions"
              value={location}
              onChange={(e) => handleLocationChange(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <datalist id="site-suggestions">
              {Object.keys(SITE_CENTERS).map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Place / Landmark ID</label>
            <input
              value={placeName}
              onChange={(e) => setPlaceName(e.target.value)}
              placeholder="e.g. Collectorate Gate #2"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Latitude</label>
            <input
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Longitude</label>
            <input
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vendor</label>
            <input
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="e.g. Siemens"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Connectivity</label>
            <select
              value={conn}
              onChange={(e) => setConn(e.target.value as ConnectivityType)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            >
              <option value="WiFi">WiFi</option>
              <option value="LTE">LTE</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Initial Power</label>
            <select
              value={mainsAvailable ? 'mains' : 'battery'}
              onChange={(e) => setMainsAvailable(e.target.value === 'mains')}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            >
              <option value="mains">Mains Available</option>
              <option value="battery">No Mains (Battery Backup)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              MQTT topic (optional)
            </label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="devices/bhimavaram-01/telemetry"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Device photo (reads EXIF GPS)
            </label>
            <label className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer text-slate-700">
              <Camera className="w-3.5 h-3.5 text-[#1F5BD8]" />
              <span className="truncate">
                {photo ? `Attached (${photoGpsSource})` : 'Attach field photo'}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold cursor-pointer"
          >
            Add device &amp; generate .ino
          </button>
        </div>
      </form>
    </div>
  );
};

/* ======================== INO FIRMWARE CODE MODAL ======================== */
export const InoCodeModal: React.FC<{
  device: Device;
  onClose: () => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'err' | 'ok') => void;
}> = ({ device, onClose, onToast }) => {
  const code = generateInoCode(device);
  const filename = `${device.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.ino`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      onToast('Arduino .ino code copied to clipboard.', 'ok');
    } catch {
      onToast('Could not copy automatically — select and copy text.', 'warn');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${filename}.`, 'ok');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Firmware sketch · {device.name}
            </h3>
            <p className="text-xs text-slate-500">
              Auto-generated Arduino .ino code publishing GPS coordinates, mains availability, battery %, and sensor telemetry
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <textarea
          readOnly
          value={code}
          rows={15}
          className="w-full p-3 text-[11px] font-mono bg-slate-950 text-slate-100 rounded-lg border border-slate-800"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copy code
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download .ino
          </button>
        </div>
      </div>
    </div>
  );
};

/* ======================== IMPORT DEVICES MODAL ======================== */
export const ImportDevicesModal: React.FC<{
  onCancel: () => void;
  onImport: (rawJson: string) => string | null;
}> = ({ onCancel, onImport }) => {
  const [raw, setRaw] = useState('');
  const [err, setErr] = useState('');

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRaw(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleConfirm = () => {
    const errorMsg = onImport(raw);
    if (errorMsg) setErr(errorMsg);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Import devices JSON</h3>
          <button type="button" onClick={onCancel} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Upload a JSON export or paste an array of device objects (requires <code>type</code>, <code>name</code>, and <code>location</code>).
        </p>
        <input type="file" accept="application/json,.json" onChange={handleFile} className="text-xs" />
        <textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={7}
          placeholder='[{"type":"tank","name":"WEST-ZONE-TANK-02","location":"Bhimavaram","vendor":"AquaSense","conn":"WiFi"}]'
          className="w-full p-3 text-xs font-mono border border-slate-200 rounded-lg"
        />
        {err && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700">
            {err}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold cursor-pointer"
          >
            Import devices
          </button>
        </div>
      </div>
    </div>
  );
};

/* ======================== ADD USER MODAL ======================== */
export const AddUserModal: React.FC<{
  onCancel: () => void;
  onSave: (name: string, email: string, role: UserRole, password: string) => void;
}> = ({ onCancel, onSave }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Operator');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setErr('All fields are required.');
      return;
    }
    onSave(name.trim(), email.trim(), role, password);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Add user</h3>
          <button type="button" onClick={onCancel} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {err && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700">
            {err}
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Full name *</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Priya Sharma"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@kgpinovation.com"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          >
            <option value="Admin">Admin — full access</option>
            <option value="Operator">Operator — control &amp; billing</option>
            <option value="Viewer">Viewer — read-only</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Password *</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold cursor-pointer"
          >
            Create user
          </button>
        </div>
      </form>
    </div>
  );
};

/* ======================== INVOICE MODAL ======================== */
export const InvoiceModal: React.FC<{
  device: Device;
  month: string;
  tariffRate: number;
  fixedCharge: number;
  onClose: () => void;
}> = ({ device, month, tariffRate, fixedCharge, onClose }) => {
  const t = typeInfo(device.type);
  const energy = Number(device.values[t.energyMetric || 'energy'] || 0);
  const amount = energy * tariffRate + fixedCharge;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <div className="text-sm font-bold text-slate-900">KGP Inovation</div>
            <div className="text-xs text-slate-500">Energy billing statement</div>
          </div>
          <div className="text-right text-xs">
            <div className="font-mono font-semibold text-slate-900">
              INV-{device.id.slice(-5).toUpperCase()}
            </div>
            <div className="text-slate-500">{month}</div>
          </div>
        </div>
        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Device</span>
            <strong className="text-slate-900">{device.name}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Type</span>
            <strong>{t.label}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Location</span>
            <strong>{device.location}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Energy consumed</span>
            <strong className="font-mono tabular-nums">{energy.toFixed(1)} kWh</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Tariff rate</span>
            <strong className="font-mono tabular-nums">₹{tariffRate}/kWh</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Fixed charge</span>
            <strong className="font-mono tabular-nums">₹{fixedCharge}</strong>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
            <span className="font-semibold text-slate-900">Total due</span>
            <strong className="font-mono text-[#1F5BD8] tabular-nums">
              ₹{amount.toFixed(1)}
            </strong>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-1.5 rounded-lg bg-[#1F5BD8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>
    </div>
  );
};

/* ======================== EMERGENCY DISPATCH MODAL ======================== */
export const EmergencyDispatchModal: React.FC<{
  device: Device;
  defaultTrigger: string;
  recipients: EmergencyRecipient[];
  onClose: () => void;
  onDispatch: (payload: {
    device: Device;
    trigger: string;
    severity: 'critical' | 'warning';
    channels: AlertChannel[];
    whatsappNumbers: string[];
    smsNumbers: string[];
    emails: string[];
    message: string;
  }) => Promise<void>;
}> = ({ device, defaultTrigger, recipients, onClose, onDispatch }) => {
  const t = typeInfo(device.type);
  const pv = device.values[t.primary];
  const matched = recipients.filter(
    (r) => r.enabled && (r.site === 'ALL' || r.site === device.location)
  );
  const activeList = matched.length > 0 ? matched : recipients;

  const [trigger, setTrigger] = useState(defaultTrigger);
  const [severity, setSeverity] = useState<'critical' | 'warning'>('critical');
  const [channels, setChannels] = useState<Record<AlertChannel, boolean>>({
    whatsapp: true,
    sms: true,
    email: true,
  });
  const [waInput, setWaInput] = useState(
    activeList
      .map((r) => r.whatsapp)
      .filter(Boolean)
      .join(', ')
  );
  const [smsInput, setSmsInput] = useState(
    activeList
      .map((r) => r.sms)
      .filter(Boolean)
      .join(', ')
  );
  const [emailInput, setEmailInput] = useState(
    activeList
      .map((r) => r.email)
      .filter(Boolean)
      .join(', ')
  );

  const mapsLink = `https://www.google.com/maps?q=${device.lat.toFixed(6)},${device.lng.toFixed(6)}`;
  const [message, setMessage] = useState(
    `[KGP EMERGENCY ALERT] ${device.name} (${device.location})\nTrigger: ${defaultTrigger}\n${t.primaryLabel}: ${pv ?? '—'} ${t.primaryUnit}\nPower: ${
      device.mainsAvailable ? 'Mains Available' : 'NO MAINS POWER'
    } | Supply: ${device.powerSource.toUpperCase()} | Battery: ${Math.round(device.batteryPct)}%\nGPS: ${device.lat.toFixed(5)}, ${device.lng.toFixed(5)}\nMap: ${mapsLink}`
  );
  const [sending, setSending] = useState(false);

  const parseList = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = (['whatsapp', 'sms', 'email'] as AlertChannel[]).filter((c) => channels[c]);
    if (chosen.length === 0) return;
    setSending(true);
    try {
      await onDispatch({
        device,
        trigger: trigger.trim() || 'Emergency Alert',
        severity,
        channels: chosen,
        whatsappNumbers: parseList(waInput),
        smsNumbers: parseList(smsInput),
        emails: parseList(emailInput),
        message,
      });
      onClose();
    } finally {
      setSending(false);
    }
  };

  const firstWaDigits = (parseList(waInput)[0] || '').replace(/[^\d]/g, '');
  const firstSms = (parseList(smsInput)[0] || '').replace(/[^\d+]/g, '');
  const firstEmail = parseList(emailInput)[0] || '';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-xl p-5 space-y-3 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Emergency Alert Dispatch · {device.name}
              </h3>
              <p className="text-xs text-slate-500">
                {device.location} · {t.label} · Battery {Math.round(device.batteryPct)}%
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Trigger</label>
            <input
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as 'critical' | 'warning')}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            >
              <option value="critical">Critical Emergency</option>
              <option value="warning">Warning Alert</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 py-1 text-xs">
          {(
            [
              ['whatsapp', 'WhatsApp', MessageCircle],
              ['sms', 'SMS', MessageSquare],
              ['email', 'Email', Mail],
            ] as const
          ).map(([ch, lbl, Icon]) => (
            <label key={ch} className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={channels[ch]}
                onChange={(e) => setChannels((prev) => ({ ...prev, [ch]: e.target.checked }))}
              />
              <Icon className="w-3.5 h-3.5 text-slate-700" />
              <span>{lbl}</span>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              WhatsApp numbers (comma-sep)
            </label>
            <input
              value={waInput}
              onChange={(e) => setWaInput(e.target.value)}
              placeholder="+919876543210"
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              SMS numbers (comma-sep)
            </label>
            <input
              value={smsInput}
              onChange={(e) => setSmsInput(e.target.value)}
              placeholder="+919876543210"
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Emails (comma-sep)
            </label>
            <input
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="alerts@kgpinovation.com"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Emergency Notification Payload
          </label>
          <textarea
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full p-2.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {firstWaDigits && (
              <a
                href={`https://wa.me/${firstWaDigits}?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold"
              >
                WhatsApp App <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {firstSms && (
              <a
                href={`sms:${firstSms}?body=${encodeURIComponent(message)}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 bg-blue-50 text-blue-800 font-semibold"
              >
                SMS App <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {firstEmail && (
              <a
                href={`mailto:${encodeURIComponent(firstEmail)}?subject=${encodeURIComponent(
                  `[KGP Emergency] ${device.name} — ${trigger}`
                )}&body=${encodeURIComponent(message)}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-indigo-200 bg-indigo-50 text-indigo-800 font-semibold"
              >
                Mail App <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Sending...' : 'Send Emergency Alert'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

