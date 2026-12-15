import React, { useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Device } from '../types/iot';
import {
  convertBinToHtml,
  extractArchiveOnline,
  type BinConvertResult,
  type ExtractedArchiveItem,
} from '../utils/deviceMediaAndTools';

interface OtaAndExtractorPanelProps {
  devices: Device[];
  canOta: boolean;
  onDeployFirmwareVersion: (deviceId: string, newVersion: string, sourceLabel: string) => void;
  onImportDevicesFromExtractor: (rawJson: string) => string | null;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'err' | 'ok') => void;
}

export const OtaAndExtractorPanel: React.FC<OtaAndExtractorPanelProps> = ({
  devices,
  canOta,
  onDeployFirmwareVersion,
  onImportDevicesFromExtractor,
  onToast,
}) => {
  const withFw = devices.filter((d) => Boolean(d.fw));
  const [toolTab, setToolTab] = useState<'bin2html' | 'biz'>('bin2html');

  // .bin -> .html converter state
  const [targetDeviceId, setTargetDeviceId] = useState<string>(withFw[0]?.id || devices[0]?.id || '');
  const [endpointUrl, setEndpointUrl] = useState('/update');
  const [versionOverride, setVersionOverride] = useState('');
  const [binFileName, setBinFileName] = useState('');
  const [binBytes, setBinBytes] = useState<Uint8Array | null>(null);
  const [converting, setConverting] = useState(false);
  const [convertResult, setConvertResult] = useState<BinConvertResult | null>(null);
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);

  // .biz / Archive extractor state
  const [archiveName, setArchiveName] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractedItems, setExtractedItems] = useState<ExtractedArchiveItem[]>([]);
  const [expandedItemName, setExpandedItemName] = useState<string | null>(null);

  const selectedDevice = devices.find((d) => d.id === targetDeviceId) || devices[0];

  const runBinConversion = async (name: string, bytes: Uint8Array, verOverride?: string) => {
    setConverting(true);
    try {
      const res = await convertBinToHtml(name, bytes, {
        deviceName: selectedDevice?.name || 'KGP-IoT-Device',
        targetEndpoint: endpointUrl.trim() || '/update',
        versionOverride: verOverride !== undefined ? verOverride : versionOverride,
      });
      setConvertResult(res);
      onToast(`Converted ${name} (${bytes.length.toLocaleString()} B) to ${res.outputFileName}.`, 'ok');
    } catch {
      onToast('Failed to convert .bin firmware to standalone .html.', 'err');
    } finally {
      setConverting(false);
    }
  };

  const handleBinUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    setBinFileName(file.name);
    setBinBytes(bytes);
    await runBinConversion(file.name, bytes);
    e.target.value = '';
  };

  const handleCreateSampleBin = async () => {
    const ver = versionOverride.trim() || selectedDevice?.latestFw || 'v2.5.0';
    const header = `KGP_ESP32_FIRMWARE_IMAGE ${ver} TARGET=${selectedDevice?.name || 'ALL'} BUILD=${new Date().toISOString()}\0`;
    const enc = new TextEncoder().encode(header);
    const bytes = new Uint8Array(4096);
    bytes.set(enc, 0);
    for (let i = enc.length; i < bytes.length; i += 1) {
      bytes[i] = (i * 31 + 17) & 0xff;
    }
    const name = `${(selectedDevice?.name || 'kgp_node').toLowerCase()}_${ver}.bin`;
    setBinFileName(name);
    setBinBytes(bytes);
    await runBinConversion(name, bytes, ver);
  };

  const handleDownloadHtml = () => {
    if (!convertResult) return;
    const blob = new Blob([convertResult.htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = convertResult.outputFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${convertResult.outputFileName}.`, 'ok');
  };

  const handleCopyHtml = async () => {
    if (!convertResult) return;
    try {
      await navigator.clipboard.writeText(convertResult.htmlContent);
      onToast('Copied generated OTA .html flasher code to clipboard.', 'ok');
    } catch {
      onToast('Unable to access clipboard automatically.', 'warn');
    }
  };

  const handleArchiveUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setArchiveName(file.name);
    try {
      const items = await extractArchiveOnline(file);
      setExtractedItems(items);
      setExpandedItemName(items[0]?.name || null);
      onToast(`Extracted ${items.length} file(s) from ${file.name}.`, 'ok');
    } catch {
      onToast(`Could not extract ${file.name}. Check file integrity and try again.`, 'err');
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const handleGenerateSampleBiz = async () => {
    setExtracting(true);
    try {
      const zip = new JSZip();
      const fwPayload = new TextEncoder().encode(
        `KGP_BIN_PAYLOAD v2.6.0-ota SITE=Bhimavaram CHECKSUM=AUTO\n${'A'.repeat(2048)}`
      );
      zip.file(
        'manifest.json',
        JSON.stringify(
          {
            bundle: 'kgp-fleet-update.biz',
            version: 'v2.6.0',
            createdAt: new Date().toISOString(),
            targetDevice: selectedDevice?.name || 'BHIMAVARAM-NODE-01',
            restartRequired: true,
          },
          null,
          2
        )
      );
      zip.file('firmware_v2.6.0.bin', fwPayload);
      zip.file(
        'release_notes.txt',
        'KGP Inovation Firmware Bundle\n- Improved battery failover reporting\n- Automatic MQTT health telemetry\n- Post-OTA restart verification'
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const sampleFile = new File([blob], 'kgp_firmware_bundle.biz', {
        type: 'application/octet-stream',
      });
      setArchiveName(sampleFile.name);
      const items = await extractArchiveOnline(sampleFile);
      setExtractedItems(items);
      setExpandedItemName(items[0]?.name || null);
      onToast(`Generated & extracted ${items.length} entries from kgp_firmware_bundle.biz.`, 'ok');
    } catch {
      onToast('Failed to build sample .biz archive.', 'err');
    } finally {
      setExtracting(false);
    }
  };

  const handleDownloadExtracted = (item: ExtractedArchiveItem) => {
    const copy = new Uint8Array(item.bytes.byteLength);
    copy.set(item.bytes);
    const blob = new Blob([copy.buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name.split('/').pop() || 'extracted_file';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${item.name}.`, 'ok');
  };

  const handleSendExtractedBinToConverter = async (item: ExtractedArchiveItem) => {
    const cleanName = (item.name.split('/').pop() || 'extracted.bin').replace(/\.bin$/i, '') + '.bin';
    setBinFileName(cleanName);
    setBinBytes(item.bytes);
    setToolTab('bin2html');
    await runBinConversion(cleanName, item.bytes);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Online OTA .bin-to-.html Converter &amp; .biz Extractor
          </h3>
          <p className="text-xs text-slate-500">
            Convert firmware binaries into standalone Web-OTA HTML flashers or extract .biz / .zip / .gz bundles in-browser
          </p>
        </div>
        <div className="inline-flex bg-slate-100 p-1 rounded-lg text-xs shrink-0">
          <button
            type="button"
            onClick={() => setToolTab('bin2html')}
            className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              toolTab === 'bin2html' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#1F5BD8]" />
            .bin to .html
          </button>
          <button
            type="button"
            onClick={() => setToolTab('biz')}
            className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              toolTab === 'biz' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Archive className="w-3.5 h-3.5 text-[#1F5BD8]" />
            .biz Extractor
          </button>
        </div>
      </div>

      {toolTab === 'bin2html' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Target Device
              </label>
              <select
                value={targetDeviceId}
                onChange={(e) => setTargetDeviceId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.fw || 'No FW'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                OTA Upload Endpoint
              </label>
              <input
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="/update or http://192.168.1.40/update"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Version Tag (optional override)
              </label>
              <input
                value={versionOverride}
                onChange={(e) => setVersionOverride(e.target.value)}
                placeholder="Auto-detect or e.g. v2.5.0"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {converting ? 'Converting...' : 'Select .bin Firmware File'}
              <input
                type="file"
                accept=".bin,application/octet-stream"
                onChange={handleBinUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleCreateSampleBin}
              disabled={converting}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#1F5BD8]" /> Generate Sample ESP32 .bin
            </button>
            {binBytes && binFileName && (
              <button
                type="button"
                onClick={() => void runBinConversion(binFileName, binBytes)}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Re-build HTML
              </button>
            )}
          </div>

          {convertResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">
                      Ready: <span className="font-mono">{convertResult.outputFileName}</span> · Version{' '}
                      <span className="font-mono text-[#1F5BD8]">{convertResult.detectedVersion}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 tabular-nums mt-0.5 break-all">
                      Binary Size: {convertResult.sizeBytes.toLocaleString()} bytes · SHA-256: {convertResult.sha256}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyHtml}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy HTML
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    className="px-3 py-1.5 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download .html
                  </button>
                  {selectedDevice && (
                    <button
                      type="button"
                      disabled={!canOta}
                      onClick={() =>
                        onDeployFirmwareVersion(
                          selectedDevice.id,
                          convertResult.detectedVersion,
                          `Converted .bin (${convertResult.outputFileName})`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Upload className="w-3.5 h-3.5" /> Deploy &amp; Restart {selectedDevice.name}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowHtmlPreview((v) => !v)}
                  className="text-[11px] font-semibold text-[#1F5BD8] hover:underline cursor-pointer"
                >
                  {showHtmlPreview ? 'Hide HTML source preview' : 'Show HTML source preview'}
                </button>
                {showHtmlPreview && (
                  <textarea
                    readOnly
                    rows={8}
                    value={convertResult.htmlContent.slice(0, 6000)}
                    className="mt-2 w-full p-2.5 text-[11px] font-mono bg-slate-950 text-slate-100 rounded-lg border border-slate-800"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="px-3.5 py-2 rounded-lg bg-[#1F5BD8] hover:bg-[#194BB6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Archive className="w-3.5 h-3.5" />
              {extracting ? 'Extracting...' : 'Upload .biz / .zip / .gz / .json / .bin'}
              <input
                type="file"
                accept=".biz,.zip,.gz,.json,.bin"
                onChange={handleArchiveUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleGenerateSampleBiz}
              disabled={extracting}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#1F5BD8]" /> Test Sample .biz Bundle
            </button>
            {archiveName && (
              <span className="text-xs font-mono text-slate-600">
                Archive: <strong className="text-slate-900">{archiveName}</strong> ({extractedItems.length}{' '}
                {extractedItems.length === 1 ? 'file' : 'files'})
              </span>
            )}
          </div>

          {extractedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              Upload any <code className="font-mono text-slate-700">.biz</code>,{' '}
              <code className="font-mono text-slate-700">.zip</code>,{' '}
              <code className="font-mono text-slate-700">.gz</code>,{' '}
              <code className="font-mono text-slate-700">.json</code>, or{' '}
              <code className="font-mono text-slate-700">.bin</code> package to inspect checksums, preview contents, download extracted files, or flash firmware directly.
            </div>
          ) : (
            <div className="space-y-2">
              {extractedItems.map((item) => {
                const isExpanded = expandedItemName === item.name;
                const isBinLike =
                  item.name.toLowerCase().endsWith('.bin') || item.kind === 'binary';
                return (
                  <div
                    key={item.name}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-[#1F5BD8] shrink-0" />
                          <span className="text-xs font-semibold font-mono text-slate-900 truncate">
                            {item.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold uppercase">
                            {item.kind}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {item.size.toLocaleString()} B
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                          SHA-256: {item.sha256}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.previewText && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedItemName(isExpanded ? null : item.name)
                            }
                            className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {isExpanded ? 'Hide preview' : 'Preview'}
                          </button>
                        )}
                        {isBinLike && (
                          <button
                            type="button"
                            onClick={() => void handleSendExtractedBinToConverter(item)}
                            className="px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-[11px] font-semibold text-[#1F5BD8] hover:bg-blue-100 cursor-pointer"
                          >
                            Convert to .html OTA
                          </button>
                        )}
                        {item.kind === 'json' && item.previewText && (
                          <button
                            type="button"
                            onClick={() => {
                              const err = onImportDevicesFromExtractor(item.previewText || '');
                              if (err) onToast(err, 'info');
                            }}
                            className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            Import JSON if Devices
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadExtracted(item)}
                          className="px-2.5 py-1 rounded bg-[#1F5BD8] text-white text-[11px] font-semibold hover:bg-[#194BB6] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" /> Extract File
                        </button>
                      </div>
                    </div>

                    {isExpanded && item.previewText && (
                      <pre className="p-2.5 rounded bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48">
                        {item.previewText}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
