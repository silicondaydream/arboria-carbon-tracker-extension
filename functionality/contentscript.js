/*
 * CiCo Carbon Tracker content script.
 *
 * Measures how heavy the current page is (bytes transferred, media signals) and
 * how long it is actively used. Only aggregate numbers are sent to the service
 * worker; page URLs, titles and content are never read or stored.
 */
(() => {
  const IDLE_THRESHOLD_MS = 30_000;
  const TICK_MS = 5_000;
  const FLUSH_EVERY_SECONDS = 30;

  let trackingEnabled = false;
  let mediaScore = 0;
  let pendingSeconds = 0;
  let lastTick = Date.now();
  let lastInteraction = Date.now();
  let intervalId = null;
  let metricsSent = false;

  function send(message) {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch {
      // Extension was reloaded or updated; this page's script is orphaned.
      stopActiveTimeTracking();
    }
  }

  function collectTransferBytes(entries) {
    return entries.reduce((sum, entry) => sum + (entry.transferSize || entry.encodedBodySize || 0), 0);
  }

  function calculateMediaScore(resourceEntries) {
    const videos = document.getElementsByTagName("video").length;
    const audios = document.getElementsByTagName("audio").length;
    const images = document.images ? document.images.length : 0;
    const scripts = resourceEntries.filter((entry) => entry.initiatorType === "script").length;
    const score =
      (videos > 0 ? 0.6 : 0) +
      (audios > 0 ? 0.2 : 0) +
      Math.min(0.2, images / 60) +
      Math.min(0.2, scripts / 120);
    return Math.max(0, Math.min(1, score));
  }

  function sendPageMetrics() {
    if (metricsSent || !trackingEnabled) {
      return;
    }
    metricsSent = true;
    const [navEntry] = performance.getEntriesByType("navigation");
    const resourceEntries = performance.getEntriesByType("resource");
    const navBytes = navEntry ? navEntry.transferSize || navEntry.encodedBodySize || 0 : 0;
    mediaScore = calculateMediaScore(resourceEntries);

    send({
      type: "pageMetrics",
      payload: { bytes: navBytes + collectTransferBytes(resourceEntries), mediaScore }
    });
  }

  function flushActiveTime(force) {
    if (pendingSeconds < 1 && !force) {
      return;
    }
    const deltaSeconds = Math.round(pendingSeconds);
    pendingSeconds = 0;
    if (deltaSeconds > 0) {
      send({ type: "activeTime", payload: { deltaSeconds, mediaScore } });
    }
  }

  function tick() {
    const now = Date.now();
    const playingMedia = Array.from(document.getElementsByTagName("video")).some((v) => !v.paused);
    const isActive = !document.hidden && (now - lastInteraction < IDLE_THRESHOLD_MS || playingMedia);
    if (isActive) {
      pendingSeconds += Math.min(now - lastTick, TICK_MS * 2) / 1000;
    }
    lastTick = now;
    if (pendingSeconds >= FLUSH_EVERY_SECONDS) {
      flushActiveTime(false);
    }
  }

  function markInteraction() {
    lastInteraction = Date.now();
  }

  function startActiveTimeTracking() {
    if (intervalId !== null) {
      return;
    }
    lastTick = Date.now();
    intervalId = window.setInterval(tick, TICK_MS);
  }

  function stopActiveTimeTracking() {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    pendingSeconds = 0;
  }

  function applyTracking(enabled) {
    trackingEnabled = enabled;
    if (!enabled) {
      stopActiveTimeTracking();
      return;
    }
    if (document.readyState === "complete") {
      sendPageMetrics();
    } else {
      window.addEventListener("load", sendPageMetrics, { once: true });
    }
    startActiveTimeTracking();
  }

  ["pointermove", "keydown", "scroll", "touchstart", "wheel"].forEach((eventName) => {
    window.addEventListener(eventName, markInteraction, { passive: true, capture: true });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      flushActiveTime(true);
    } else {
      lastTick = Date.now();
    }
  });

  window.addEventListener("pagehide", () => flushActiveTime(true));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) {
      applyTracking(normalizeSettings(changes.settings.newValue).trackingEnabled);
    }
  });

  chrome.storage.local.get("settings").then((data) => {
    applyTracking(normalizeSettings(data.settings).trackingEnabled);
  });
})();
