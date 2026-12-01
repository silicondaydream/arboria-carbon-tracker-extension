/*
 * Shared constants and helpers for CiCo Carbon Tracker.
 * Loaded by the service worker (importScripts), the content script, and the
 * popup/options pages, so it must stay free of DOM and chrome.* side effects.
 */

const DEFAULT_SETTINGS = Object.freeze({
  trackingEnabled: true,
  suggestionsEnabled: true,
  showGraph: true,
  retentionDays: 45,
  // Sustainable Web Design model (v3) defaults.
  energyPerGB: 0.81, // kWh per GB transferred
  gridIntensity: 442, // gCO2e per kWh (global average)
  gridRegion: "world",
  cacheFactor: 0.755, // returning-visitor / caching adjustment
  dataTransferFallbackGrams: 0.8, // per-page estimate when no transfer size is known
  deviceProfile: "laptop",
  customDevicePowerW: null,
  mediaPowerMultiplier: 0.3,
  dataTransferMultiplier: 0.15,
  domainIntensity: {}
});

const DEVICE_PROFILES = Object.freeze({
  laptop: 30,
  desktop: 75,
  mobile: 5
});

// Approximate average grid carbon intensity (gCO2e/kWh). Rounded figures based on
// public Ember / IEA data; good enough for a personal estimate, not for reporting.
const GRID_REGIONS = Object.freeze({
  world: { label: "World average", value: 442 },
  us: { label: "United States", value: 370 },
  canada: { label: "Canada", value: 130 },
  uk: { label: "United Kingdom", value: 210 },
  eu: { label: "European Union", value: 245 },
  germany: { label: "Germany", value: 380 },
  france: { label: "France", value: 55 },
  nordics: { label: "Nordics", value: 40 },
  australia: { label: "Australia", value: 500 },
  india: { label: "India", value: 710 },
  china: { label: "China", value: 580 },
  japan: { label: "Japan", value: 480 },
  brazil: { label: "Brazil", value: 100 },
  custom: { label: "Custom", value: null }
});

// Everyday comparisons (grams CO2e). Sources: US EPA Greenhouse Gas Equivalencies.
const EQUIVALENTS = Object.freeze({
  phoneChargeG: 8.22, // one full smartphone charge
  carKmG: 248, // one km in an average passenger car (~400 g/mile)
  treeYearG: 21000 // CO2 a mature tree absorbs per year (commonly cited estimate)
});

const LIMITS = Object.freeze({
  maxRetentionDays: 365,
  maxDevicePowerW: 1000,
  maxGridIntensity: 2000,
  maxBytesPerPage: 5 * 1024 * 1024 * 1024, // ignore absurd values (5 GB)
  maxActiveDeltaSeconds: 600,
  maxHostnameLength: 253
});

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, num));
}

/** Merge stored settings with defaults and coerce every field to a safe value. */
function normalizeSettings(settings) {
  const raw = settings && typeof settings === "object" ? settings : {};
  const merged = { ...DEFAULT_SETTINGS, ...raw };

  merged.trackingEnabled = Boolean(merged.trackingEnabled);
  merged.suggestionsEnabled = Boolean(merged.suggestionsEnabled);
  merged.showGraph = Boolean(merged.showGraph);
  merged.retentionDays = Math.round(
    clampNumber(merged.retentionDays, 1, LIMITS.maxRetentionDays, DEFAULT_SETTINGS.retentionDays)
  );
  merged.energyPerGB = clampNumber(merged.energyPerGB, 0, 10, DEFAULT_SETTINGS.energyPerGB);
  merged.gridIntensity = clampNumber(merged.gridIntensity, 0, LIMITS.maxGridIntensity, DEFAULT_SETTINGS.gridIntensity);
  merged.cacheFactor = clampNumber(merged.cacheFactor, 0, 1, DEFAULT_SETTINGS.cacheFactor);
  merged.dataTransferFallbackGrams = clampNumber(merged.dataTransferFallbackGrams, 0, 100, DEFAULT_SETTINGS.dataTransferFallbackGrams);
  merged.mediaPowerMultiplier = clampNumber(merged.mediaPowerMultiplier, 0, 5, DEFAULT_SETTINGS.mediaPowerMultiplier);
  merged.dataTransferMultiplier = clampNumber(merged.dataTransferMultiplier, 0, 5, DEFAULT_SETTINGS.dataTransferMultiplier);

  if (!Object.prototype.hasOwnProperty.call(GRID_REGIONS, merged.gridRegion)) {
    merged.gridRegion = DEFAULT_SETTINGS.gridRegion;
  }
  if (merged.gridRegion !== "custom") {
    merged.gridIntensity = GRID_REGIONS[merged.gridRegion].value;
  }
  if (!["laptop", "desktop", "mobile", "custom"].includes(merged.deviceProfile)) {
    merged.deviceProfile = DEFAULT_SETTINGS.deviceProfile;
  }
  merged.customDevicePowerW =
    merged.customDevicePowerW == null
      ? null
      : clampNumber(merged.customDevicePowerW, 1, LIMITS.maxDevicePowerW, null);

  const intensity = {};
  if (merged.domainIntensity && typeof merged.domainIntensity === "object") {
    for (const [host, value] of Object.entries(merged.domainIntensity)) {
      const num = Number(value);
      if (Number.isFinite(num)) {
        intensity[host] = clampNumber(num, 0.1, 3, 1);
      }
    }
  }
  merged.domainIntensity = intensity;

  return merged;
}

function getDevicePower(settings) {
  if (settings && settings.deviceProfile === "custom" && Number.isFinite(settings.customDevicePowerW)) {
    return Math.max(1, settings.customDevicePowerW);
  }
  return DEVICE_PROFILES[settings && settings.deviceProfile] || DEVICE_PROFILES.laptop;
}

/** Local-time YYYY-MM-DD key, optionally offset by a number of days into the past. */
function dateKey(timestampOrDate, daysAgo = 0) {
  const date = new Date(timestampOrDate || Date.now());
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key));
  if (!match) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function emptyStats() {
  return { version: 2, days: {}, domains: {} };
}
