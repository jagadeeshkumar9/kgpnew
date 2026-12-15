import JSZip from 'jszip';

export interface ExtractedArchiveItem {
  name: string;
  size: number;
  kind: 'binary' | 'text' | 'json' | 'html' | 'image';
  sha256: string;
  bytes: Uint8Array;
  previewText?: string;
}

export interface BinConvertResult {
  htmlContent: string;
  outputFileName: string;
  sha256: string;
  sizeBytes: number;
  detectedVersion: string;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hashBuf = await window.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function escapeHtmlSafe(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function detectFirmwareVersionFromBin(bytes: Uint8Array): string {
  const sample = bytes.subarray(0, Math.min(bytes.length, 65536));
  let ascii = '';
  for (let i = 0; i < sample.length; i += 1) {
    const c = sample[i];
    ascii += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
  }
  const match = ascii.match(/v?\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?/);
  return match ? (match[0].startsWith('v') ? match[0] : `v${match[0]}`) : 'v1.0.0-bin';
}

export async function convertBinToHtml(
  fileName: string,
  bytes: Uint8Array,
  options: { deviceName?: string; targetEndpoint?: string; versionOverride?: string }
): Promise<BinConvertResult> {
  const sha256 = await computeSha256Hex(bytes);
  const base64 = uint8ToBase64(bytes);
  const detectedVersion = options.versionOverride?.trim() || detectFirmwareVersionFromBin(bytes);
  const safeFile = escapeHtmlSafe(fileName);
  const safeDevice = escapeHtmlSafe(options.deviceName || 'KGP-IoT-Device');
  const safeEndpoint = escapeHtmlSafe(options.targetEndpoint || '/update');
  const safeVer = escapeHtmlSafe(detectedVersion);
  const baseName = fileName.replace(/\.bin$/i, '') || 'firmware';
  const outputFileName = `${baseName}_ota.html`;

  const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>OTA Firmware Flasher - ${safeDevice} (${safeVer})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
    .card { max-width: 560px; margin: 24px auto; background: #1e293b; border: 1px solid #334155; border-radius: 14px; padding: 24px; }
    h1 { margin: 0 0 6px; font-size: 18px; }
    .meta { font-size: 12px; color: #94a3b8; margin-bottom: 16px; word-break: break-all; }
    label { display: block; font-size: 12px; color: #cbd5e1; margin-bottom: 6px; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; margin-bottom: 14px; font-family: monospace; }
    button { background: #2563eb; color: #fff; border: 0; border-radius: 8px; padding: 10px 16px; font-weight: 600; cursor: pointer; margin-right: 8px; }
    button.sec { background: #334155; }
    .bar { height: 10px; background: #0f172a; border-radius: 999px; overflow: hidden; margin-top: 14px; }
    .fill { height: 100%; width: 0%; background: #22c55e; transition: width 0.2s; }
    .log { margin-top: 12px; font-size: 12px; font-family: monospace; color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="card">
    <h1>KGP Inovation · Standalone Web OTA Updater</h1>
    <div class="meta">
      Target: <strong>${safeDevice}</strong> · Version: <strong>${safeVer}</strong><br/>
      Source Binary: ${safeFile} (${bytes.length.toLocaleString()} bytes)<br/>
      SHA-256: ${sha256}
    </div>
    <label for="endpoint">Device OTA Upload Endpoint</label>
    <input id="endpoint" value="${safeEndpoint}" />
    <div>
      <button type="button" id="flashBtn">Upload &amp; Flash Firmware</button>
      <button type="button" class="sec" id="dlBtn">Extract .bin</button>
    </div>
    <div class="bar"><div class="fill" id="fill"></div></div>
    <div class="log" id="status">Ready to upload firmware binary to device.</div>
  </div>
  <script>
    (function(){
      var b64 = "${base64}";
      var binName = ${JSON.stringify(fileName)};
      function decodeBytes(){
        var raw = atob(b64);
        var arr = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        return arr;
      }
      document.getElementById('dlBtn').addEventListener('click', function(){
        var blob = new Blob([decodeBytes()], { type: 'application/octet-stream' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = binName;
        a.click();
      });
      document.getElementById('flashBtn').addEventListener('click', function(){
        var endpoint = document.getElementById('endpoint').value.trim();
        var status = document.getElementById('status');
        var fill = document.getElementById('fill');
        var blob = new Blob([decodeBytes()], { type: 'application/octet-stream' });
        var fd = new FormData();
        fd.append('update', blob, binName);
        var xhr = new XMLHttpRequest();
        xhr.open('POST', endpoint, true);
        xhr.upload.onprogress = function(ev){
          if (ev.lengthComputable) {
            var pct = Math.round((ev.loaded / ev.total) * 100);
            fill.style.width = pct + '%';
            status.textContent = 'Uploading firmware: ' + pct + '%';
          }
        };
        xhr.onload = function(){
          if (xhr.status >= 200 && xhr.status < 300) {
            fill.style.width = '100%';
            status.textContent = 'Update complete (HTTP ' + xhr.status + '). Device is restarting...';
          } else {
            status.textContent = 'OTA failed with HTTP ' + xhr.status + ': ' + xhr.statusText;
          }
        };
        xhr.onerror = function(){
          status.textContent = 'Network error connecting to ' + endpoint + ' (verify device IP/CORS).';
        };
        xhr.send(fd);
      });
    })();
  </script>
</body>
</html>`;

  return {
    htmlContent,
    outputFileName,
    sha256,
    sizeBytes: bytes.length,
    detectedVersion,
  };
}

function classifyKind(name: string, bytes: Uint8Array): ExtractedArchiveItem['kind'] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp')) {
    return 'image';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.ino') || lower.endsWith('.cfg') || lower.endsWith('.ini') || lower.endsWith('.md')) {
    return 'text';
  }
  // Check printable heuristic for small files
  if (bytes.length < 256 * 1024 && bytes.length > 0) {
    let printable = 0;
    const len = Math.min(bytes.length, 512);
    for (let i = 0; i < len; i += 1) {
      const b = bytes[i];
      if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) printable += 1;
    }
    if (printable / len > 0.9) return 'text';
  }
  return 'binary';
}

export async function extractArchiveOnline(file: File): Promise<ExtractedArchiveItem[]> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const items: ExtractedArchiveItem[] = [];

  // 1. Check ZIP signature (PK\x03\x04 or PK\x05\x06) - handles .zip and zipped .biz bundles
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const zip = await JSZip.loadAsync(buf);
    const entries = Object.values(zip.files).filter((entry) => !entry.dir);
    for (const entry of entries) {
      const entryBytes = await entry.async('uint8array');
      const sha256 = await computeSha256Hex(entryBytes);
      const kind = classifyKind(entry.name, entryBytes);
      let previewText: string | undefined;
      if (kind === 'text' || kind === 'json' || kind === 'html') {
        previewText = new TextDecoder().decode(entryBytes.subarray(0, 8000));
      }
      items.push({
        name: entry.name,
        size: entryBytes.length,
        kind,
        sha256,
        bytes: entryBytes,
        previewText,
      });
    }
    return items;
  }

  // 2. Check GZIP signature (\x1f\x8b)
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && 'DecompressionStream' in window) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const decompressedBuf = await new Response(stream).arrayBuffer();
    const outBytes = new Uint8Array(decompressedBuf);
    const outName = file.name.replace(/\.(gz|biz)$/i, '') || 'extracted_payload.bin';
    const sha256 = await computeSha256Hex(outBytes);
    const kind = classifyKind(outName, outBytes);
    return [
      {
        name: outName,
        size: outBytes.length,
        kind,
        sha256,
        bytes: outBytes,
        previewText:
          kind === 'text' || kind === 'json' || kind === 'html'
            ? new TextDecoder().decode(outBytes.subarray(0, 8000))
            : undefined,
      },
    ];
  }

  // 3. Check JSON container (including .biz JSON manifest with embedded files or configs)
  const trimmedHead = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 64))).trimStart();
  if (trimmedHead.startsWith('{') || trimmedHead.startsWith('[')) {
    const fullText = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(fullText) as Record<string, unknown> | unknown[];
    // Check if JSON bundle has `files` array with base64 content
    if (
      parsed &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as { files?: unknown[] }).files)
    ) {
      const filesArr = (parsed as { files: Array<{ name?: string; contentBase64?: string; content?: string }> }).files;
      for (let i = 0; i < filesArr.length; i += 1) {
        const f = filesArr[i];
        const fname = String(f.name || `entry_${i + 1}.txt`);
        let entryBytes: Uint8Array;
        if (typeof f.contentBase64 === 'string') {
          const bin = atob(f.contentBase64);
          entryBytes = new Uint8Array(bin.length);
          for (let j = 0; j < bin.length; j += 1) entryBytes[j] = bin.charCodeAt(j);
        } else {
          entryBytes = new TextEncoder().encode(String(f.content || JSON.stringify(f, null, 2)));
        }
        const sha256 = await computeSha256Hex(entryBytes);
        const kind = classifyKind(fname, entryBytes);
        items.push({
          name: fname,
          size: entryBytes.length,
          kind,
          sha256,
          bytes: entryBytes,
          previewText:
            kind === 'text' || kind === 'json' || kind === 'html'
              ? new TextDecoder().decode(entryBytes.subarray(0, 8000))
              : undefined,
        });
      }
      if (items.length > 0) return items;
    }

    const sha256 = await computeSha256Hex(bytes);
    return [
      {
        name: file.name.replace(/\.biz$/i, '.json'),
        size: bytes.length,
        kind: 'json',
        sha256,
        bytes,
        previewText: fullText.slice(0, 8000),
      },
    ];
  }

  // 4. Raw binary .biz / .bin payload inspection
  const sha256 = await computeSha256Hex(bytes);
  const outName = file.name.toLowerCase().endsWith('.biz')
    ? file.name.replace(/\.biz$/i, '_extracted.bin')
    : file.name;
  return [
    {
      name: outName,
      size: bytes.length,
      kind: 'binary',
      sha256,
      bytes,
      previewText: `Binary Image (${bytes.length.toLocaleString()} bytes) · Detected Version: ${detectFirmwareVersionFromBin(bytes)}`,
    },
  ];
}

/* Lightweight JPEG EXIF GPS coordinate extractor */
export async function extractExifGpsFromFile(
  file: File
): Promise<{ lat: number; lng: number } | null> {
  if (!file.type.includes('jpeg') && !file.type.includes('jpg') && !file.name.toLowerCase().match(/\.jpe?g$/)) {
    return null;
  }
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);
  if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset, false);
    offset += 2;
    if (marker === 0xffe1) {
      // APP1 Exif
      const segLen = view.getUint16(offset, false);
      if (offset + segLen > view.byteLength) return null;
      if (
        view.getUint32(offset + 2, false) !== 0x45786966 || // 'Exif'
        view.getUint16(offset + 6, false) !== 0x0000
      ) {
        return null;
      }
      const tiffStart = offset + 8;
      const little = view.getUint16(tiffStart, false) === 0x4949;
      const firstIfdOffset = view.getUint32(tiffStart + 4, little);
      const ifd0 = tiffStart + firstIfdOffset;
      if (ifd0 + 2 > view.byteLength) return null;

      const entries = view.getUint16(ifd0, little);
      let gpsIfdOffset = 0;
      for (let i = 0; i < entries; i += 1) {
        const entryOff = ifd0 + 2 + i * 12;
        if (entryOff + 12 > view.byteLength) break;
        const tag = view.getUint16(entryOff, little);
        if (tag === 0x8825) {
          gpsIfdOffset = tiffStart + view.getUint32(entryOff + 8, little);
          break;
        }
      }
      if (!gpsIfdOffset || gpsIfdOffset + 2 > view.byteLength) return null;

      const readRational = (off: number): number => {
        if (off + 8 > view.byteLength) return 0;
        const num = view.getUint32(off, little);
        const den = view.getUint32(off + 4, little) || 1;
        return num / den;
      };

      const readDms = (valOff: number): number => {
        const d = readRational(valOff);
        const m = readRational(valOff + 8);
        const s = readRational(valOff + 16);
        return d + m / 60 + s / 3600;
      };

      let latRef = 'N';
      let lngRef = 'E';
      let latVal: number | null = null;
      let lngVal: number | null = null;

      const gpsEntries = view.getUint16(gpsIfdOffset, little);
      for (let i = 0; i < gpsEntries; i += 1) {
        const entryOff = gpsIfdOffset + 2 + i * 12;
        if (entryOff + 12 > view.byteLength) break;
        const tag = view.getUint16(entryOff, little);
        const valPtr = tiffStart + view.getUint32(entryOff + 8, little);
        if (tag === 1) {
          latRef = String.fromCharCode(view.getUint8(entryOff + 8));
        } else if (tag === 2) {
          latVal = readDms(valPtr);
        } else if (tag === 3) {
          lngRef = String.fromCharCode(view.getUint8(entryOff + 8));
        } else if (tag === 4) {
          lngVal = readDms(valPtr);
        }
      }

      if (latVal !== null && lngVal !== null && Number.isFinite(latVal) && Number.isFinite(lngVal)) {
        const lat = latRef === 'S' ? -latVal : latVal;
        const lng = lngRef === 'W' ? -lngVal : lngVal;
        if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
        }
      }
      return null;
    } else if ((marker & 0xff00) !== 0xff00) {
      break;
    } else {
      const size = view.getUint16(offset, false);
      offset += size;
    }
  }
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
