/*
 * CiCo Carbon Tracker service worker.
 *
 * Receives page metrics from the content script, turns them into CO2e
 * estimates and aggregates them per day and per domain in chrome.storage.local.
 * Nothing ever leaves the device.
 */
importScripts("constants.js");

// Bytes observed via response headers, per tab, since that tab's last navigation.
// Service workers can be suspended, so this is best-effort; the content script's
// Performance API figure is used as a floor.
const tabBytes = new Map();
let updateQueue = Promise.resolve();

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId >= 0 && details.type === "main_frame") {
      tabBytes.set(details.tabId, 0);
    }
  },
  { urls: ["<all_urls>"], types: ["main_frame"] }
);

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (details.tabId == null || details.tabId < 0 || details.fromCache) {
      return;
    }
    const header = (details.responseHeaders || []).find(
      (h) => h.name && h.name.toLowerCase() === "content-length"
    );
    const size = header ? Number.parseInt(header.value, 10) : NaN;
    if (!Number.isFinite(size) || size <= 0) {
      return;
    }
    tabBytes.set(details.tabId, (tabBytes.get(details.tabId) || 0) + size);
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

chrome.tabs.onRemoved.addListener((tabId) => tabBytes.delete(tabId));

function getDomainMultiplier(settings, hostname) {
  if (Object.prototype.hasOwnProperty.call(settings.domainIntensity, hostname)) {
    return settings.domainIntensity[hostname];
  }
  return 1;
}

function newBucket() {
  return { pageViews: 0, dataGB: 0, activeSeconds: 0, emissionsG: 0, mediaScoreSum: 0 };
}

function ensureDay(stats, key) {
  if (!Object.prototype.hasOwnProperty.call(stats.days, key)) {
    stats.days[key] = newBucket();
  }
  return stats.days[key];
}

function ensureDomain(stats, hostname) {
  if (!Object.prototype.hasOwnProperty.call(stats.domains, hostname)) {
    stats.domains[hostname] = { ...newBucket(), lastSeen: 0 };
  }
  return stats.domains[hostname];
}

function purgeOld(stats, retentionDays) {
  const cutoffDate = new Date();
  cutoffDate.setHours(0, 0, 0, 0);
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays + 1);

  for (const key of Object.keys(stats.days)) {
    const date = parseDateKey(key);
    if (!date || date < cutoffDate) {
      delete stats.days[key];
    }
  }
  for (const [hostname, domain] of Object.entries(stats.domains)) {
    if ((domain.lastSeen || 0) < cutoffDate.getTime()) {
      delete stats.domains[hostname];
    }
  }
}

function calculateDataEmissions(bytes, settings, mediaScore, domainMultiplier) {
  const mediaBoost = 1 + mediaScore * settings.dataTransferMultiplier;
  if (!bytes) {
    return { dataGB: 0, emissionsG: settings.dataTransferFallbackGrams * mediaBoost * domainMultiplier };
  }
  const dataGB = bytes / 1024 ** 3;
  const energyKwh = dataGB * settings.energyPerGB * settings.cacheFactor;
  return { dataGB, emissionsG: energyKwh * settings.gridIntensity * mediaBoost * domainMultiplier };
}

function calculateDeviceEmissions(deltaSeconds, settings, mediaScore, domainMultiplier) {
  const watts = getDevicePower(settings) * (1 + mediaScore * settings.mediaPowerMultiplier);
  const energyKwh = (watts * (deltaSeconds / 3600)) / 1000;
  return energyKwh * settings.gridIntensity * domainMultiplier;
}

async function readState() {
  const data = await chrome.storage.local.get(["settings", "stats"]);
  const stats = data.stats && typeof data.stats === "object" ? data.stats : emptyStats();
  stats.days = stats.days && typeof stats.days === "object" ? stats.days : {};
  stats.domains = stats.domains && typeof stats.domains === "object" ? stats.domains : {};
  // Older versions stored full URLs and page titles; we no longer keep them.
  delete stats.recentPages;
  stats.version = 2;
  return { settings: normalizeSettings(data.settings), stats };
}

/**
 * Serialise read-modify-write cycles so concurrent messages don't clobber each
 * other. Only `stats` is written back, so settings edited in the options page
 * are never overwritten by a stale copy.
 */
function updateStats(updater) {
  updateQueue = updateQueue
    .then(async () => {
      const { settings, stats } = await readState();
      updater(stats, settings);
      purgeOld(stats, settings.retentionDays);
      await chrome.storage.local.set({ stats });
    })
    .catch((error) => console.error("CiCo: failed to update stats", error));
  return updateQueue;
}

/** Hostname is derived from the sender, never trusted from the message payload. */
function senderHostname(sender) {
  try {
    const url = new URL(sender.url || (sender.tab && sender.tab.url) || "");
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    const host = url.hostname.toLowerCase();
    return host && host.length <= LIMITS.maxHostnameLength ? host : null;
  } catch {
    return null;
  }
}

const EXTENSION_ORIGIN = chrome.runtime.getURL("");

/** Our own popup/options pages (the options page may be open in a tab). */
function isFromExtensionPage(sender) {
  return sender.id === chrome.runtime.id && String(sender.url || "").startsWith(EXTENSION_ORIGIN);
}

/** Our content script, running in a web page's top frame. */
function isFromContentScript(sender) {
  return sender.id === chrome.runtime.id && Boolean(sender.tab) && sender.frameId === 0 && !isFromExtensionPage(sender);
}

function handlePageMetrics(payload, sender) {
  const hostname = senderHostname(sender);
  if (!hostname) {
    return;
  }
  const tabId = sender.tab.id;
  const mediaScore = clampNumber(payload.mediaScore, 0, 1, 0);
  const pageBytes = clampNumber(payload.bytes, 0, LIMITS.maxBytesPerPage, 0);
  const headerBytes = tabBytes.get(tabId) || 0;
  tabBytes.set(tabId, 0);

  return updateStats((stats, settings) => {
    if (!settings.trackingEnabled) {
      return;
    }
    const now = Date.now();
    const domainMultiplier = getDomainMultiplier(settings, hostname);
    const bytes = Math.min(LIMITS.maxBytesPerPage, Math.max(pageBytes, headerBytes));
    const { dataGB, emissionsG } = calculateDataEmissions(bytes, settings, mediaScore, domainMultiplier);

    for (const bucket of [ensureDay(stats, dateKey(now)), ensureDomain(stats, hostname)]) {
      bucket.pageViews += 1;
      bucket.dataGB += dataGB;
      bucket.emissionsG += emissionsG;
      bucket.mediaScoreSum += mediaScore;
    }
    stats.domains[hostname].lastSeen = now;
  });
}

function handleActiveTime(payload, sender) {
  const hostname = senderHostname(sender);
  const deltaSeconds = clampNumber(payload.deltaSeconds, 0, LIMITS.maxActiveDeltaSeconds, 0);
  if (!hostname || deltaSeconds <= 0) {
    return;
  }
  const mediaScore = clampNumber(payload.mediaScore, 0, 1, 0);

  return updateStats((stats, settings) => {
    if (!settings.trackingEnabled) {
      return;
    }
    const now = Date.now();
    const emissionsG = calculateDeviceEmissions(
      deltaSeconds,
      settings,
      mediaScore,
      getDomainMultiplier(settings, hostname)
    );
    for (const bucket of [ensureDay(stats, dateKey(now)), ensureDomain(stats, hostname)]) {
      bucket.activeSeconds += deltaSeconds;
      bucket.emissionsG += emissionsG;
    }
    stats.domains[hostname].lastSeen = now;
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  // Normalise/migrate stored data and settings on install or update.
  const data = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: normalizeSettings(data.settings) });
  await updateStats(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return false;
  }
  const payload = message.payload && typeof message.payload === "object" ? message.payload : {};

  switch (message.type) {
    case "pageMetrics":
      if (isFromContentScript(sender)) {
        handlePageMetrics(payload, sender);
      }
      return false;
    case "activeTime":
      if (isFromContentScript(sender)) {
        handleActiveTime(payload, sender);
      }
      return false;
    case "resetStats":
      if (!isFromExtensionPage(sender)) {
        return false;
      }
      updateStats((stats) => {
        stats.days = {};
        stats.domains = {};
      }).then(() => sendResponse({ ok: true }));
      return true;
    default:
      return false;
  }
});
