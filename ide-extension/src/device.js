'use strict';
// Non-PII device identity and quota normalization for Santri Code (1 dari 2 perangkat).

const os = require('node:os');
const crypto = require('node:crypto');

function platformLabel(platform = process.platform) {
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return String(platform || 'Desktop');
}

/** Deterministic non-PII machine fingerprint for device-slot accounting. */
function getDeviceInfo({ hostname = os.hostname(), platform = process.platform, arch = process.arch, home = os.homedir() } = {}) {
  const host = String(hostname || 'komputer').replace(/[^\w.-]/g, '').slice(0, 48) || 'komputer';
  const hash = crypto.createHash('sha256').update(`santriverse-device-v1|${host}|${platform}|${arch}|${home}`).digest('hex');
  return {
    id: `sv-${hash.slice(0, 20)}`,
    name: host,
    os: `${platformLabel(platform)} (${arch})`,
    platform,
    arch,
  };
}

/** Normalizes GET /skills/devices or falls back cleanly when the endpoint is not yet deployed. */
function normalizeDeviceQuota(raw, localDevice) {
  if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.limit))) {
    const devices = Array.isArray(raw.devices) ? raw.devices.map((d) => ({
      id: String(d.id || d.device_id || ''),
      name: String(d.name || d.device_name || 'Perangkat'),
      os: String(d.os || d.platform || ''),
      lastSeenAt: d.last_seen_at || d.updated_at || null,
      isCurrent: String(d.id || d.device_id || '') === localDevice.id,
    })) : [];
    const used = Number.isFinite(Number(raw.used)) ? Number(raw.used) : devices.length || 1;
    const limit = Math.max(1, Number(raw.limit));
    return {
      used,
      limit,
      synced: true,
      currentRegistered: devices.length ? devices.some((d) => d.isCurrent) : true,
      devices,
      local: localDevice,
    };
  }
  return {
    used: 1,
    limit: 2,
    synced: false,
    currentRegistered: true,
    devices: [{ id: localDevice.id, name: localDevice.name, os: localDevice.os, lastSeenAt: new Date().toISOString(), isCurrent: true }],
    local: localDevice,
  };
}

module.exports = { getDeviceInfo, normalizeDeviceQuota, platformLabel };
