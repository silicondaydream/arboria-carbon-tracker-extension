/* CiCo Carbon Tracker: popup */

const CHART_DAYS = 30;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (id) => document.getElementById(id);

let currentSettings = normalizeSettings();
let hasRendered = false;
let renderScheduled = false;
let toastTimer = null;

/* ---------- Formatting ---------- */

/** Split a gram value into a display number and unit. */
function splitWeight(grams) {
  const value = Math.max(0, grams || 0);
  if (value >= 1e6) return { value: value / 1e6, unit: "t" };
  if (value >= 1e3) return { value: value / 1e3, unit: "kg" };
  return { value, unit: "g" };
}

function formatNumber(value) {
  if (value > 0 && value < 0.01) return "<0.01";
  if (value >= 100) return Math.round(value).toLocaleString();
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, "");
  return value.toFixed(value < 1 && value > 0 ? 2 : 1).replace(/\.?0+$/, "") || "0";
}

function formatWeight(grams) {
  const { value, unit } = splitWeight(grams);
  return `${formatNumber(value)}${unit}`;
}

function formatDuration(seconds) {
  const totalMinutes = Math.round((seconds || 0) / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
}

function formatData(gb) {
  const mb = (gb || 0) * 1024;
  if (mb < 1) return "0 MB";
  if (mb < 1024) return `${Math.round(mb)} MB`;
  return `${gb.toFixed(gb >= 10 ? 0 : 1)} GB`;
}

function formatCount(value) {
  if (value > 0 && value < 0.1) return "<0.1";
  if (value >= 100) return Math.round(value).toLocaleString();
  if (value >= 10) return value.toFixed(0);
  return value.toFixed(1).replace(/\.0$/, "");
}

function formatShortDate(daysAgo) {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/* ---------- Animation helpers ---------- */

function animateNumber(element, to, format, duration = 900) {
  const from = Number(element.dataset.value || 0);
  element.dataset.value = String(to);
  if (reduceMotion || from === to) {
    element.textContent = format(to);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    element.textContent = format(from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

/* ---------- Data ---------- */

function getDay(stats, daysAgo) {
  return stats.days[dateKey(Date.now(), daysAgo)] || {};
}

function lastNDays(stats, n) {
  const values = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    values.push(getDay(stats, i).emissionsG || 0);
  }
  return values;
}

function average(values) {
  const active = values.filter((v) => v > 0);
  return active.length ? active.reduce((a, b) => a + b, 0) / active.length : 0;
}

function moodFor(grams) {
  if (grams < 50) return { key: "light", label: "Light as a leaf" };
  if (grams < 200) return { key: "breezy", label: "Breezy day" };
  if (grams < 500) return { key: "warm", label: "Warming up" };
  return { key: "heavy", label: "Heavy day" };
}

function equivalentSentence(grams) {
  const strong = (text) => {
    const el = document.createElement("strong");
    el.textContent = text;
    return el;
  };
  if (grams <= 0) {
    return ["Start browsing and your footprint will appear here."];
  }
  const charges = grams / EQUIVALENTS.phoneChargeG;
  if (charges < 0.1) {
    return ["Less than a tenth of a phone charge so far. ", strong("Lovely."), ""];
  }
  if (charges < 60) {
    return ["About the same as charging a phone ", strong(`${formatCount(charges)}×`), "."];
  }
  const km = grams / EQUIVALENTS.carKmG;
  return ["Roughly like driving a car ", strong(`${formatCount(km)} km`), "."];
}

function generateInsights(stats, settings) {
  if (!settings.trackingEnabled) {
    return ["Tracking is paused. Flip the switch to keep growing your stats."];
  }

  const insights = [];
  const today = getDay(stats, 0);
  const todayG = today.emissionsG || 0;
  const weekAvg = average(lastNDays(stats, 8).slice(0, 7));

  if (weekAvg > 0 && todayG > 0) {
    const change = (todayG - weekAvg) / weekAvg;
    if (change > 0.5) {
      insights.push(`Today is running ${Math.round(change * 100)}% above your weekly average. A few closed tabs go a long way.`);
    } else if (change < -0.3) {
      insights.push(`Today is ${Math.round(-change * 100)}% lighter than your weekly average. Nice work!`);
    }
  }

  const domains = Object.entries(stats.domains || {});
  const total = domains.reduce((sum, [, d]) => sum + (d.emissionsG || 0), 0);
  if (total > 0 && domains.length > 1) {
    const [topHost, top] = domains.sort((a, b) => b[1].emissionsG - a[1].emissionsG)[0];
    const share = top.emissionsG / total;
    const mediaAvg = top.pageViews ? top.mediaScoreSum / top.pageViews : 0;
    if (share > 0.35) {
      const name = topHost.replace(/^www\./, "");
      insights.push(
        mediaAvg > 0.5
          ? `${name} makes up ${Math.round(share * 100)}% of your footprint. Dropping video quality there is your biggest win.`
          : `${name} makes up ${Math.round(share * 100)}% of your footprint. Bookmarking pages you use often there saves extra loads.`
      );
    }
  }

  if ((today.activeSeconds || 0) > 2 * 3600) {
    insights.push("Over 2 hours of screen time today. Lowering screen brightness trims device energy.");
  }

  const evergreen = [
    "Bookmark sites you revisit to skip search-result page loads.",
    "Listening, not watching? Audio-only uses a fraction of the data of video.",
    "Wi-Fi is usually more energy-efficient per GB than mobile data.",
    "Unsubscribing from autoplay previews keeps heavy video from loading."
  ];
  const daySeed = new Date().getDate();
  let i = 0;
  while (insights.length < 2 && i < evergreen.length) {
    insights.push(evergreen[(daySeed + i) % evergreen.length]);
    i += 1;
  }
  return insights.slice(0, 3);
}

/* ---------- Rendering ---------- */

function renderHero(stats) {
  const today = getDay(stats, 0);
  const grams = today.emissionsG || 0;
  const { value, unit } = splitWeight(grams);

  $("today-unit").textContent = unit;
  animateNumber($("today-carbon"), value, formatNumber);
  animateNumber($("today-pages"), today.pageViews || 0, (v) => Math.round(v).toLocaleString(), 700);
  $("today-time").textContent = formatDuration(today.activeSeconds);
  $("today-data").textContent = formatData(today.dataGB);

  const mood = moodFor(grams);
  const moodEl = $("today-mood");
  moodEl.className = `mood mood-${mood.key}`;
  moodEl.textContent = grams > 0 ? mood.label : "Fresh start";
  document.querySelector(".popup").dataset.mood = mood.key;

  $("today-equivalent").replaceChildren(...equivalentSentence(grams));
}

function renderChart(values, animate) {
  const chart = $("chart");
  const bars = $("chart-bars");
  const tooltip = $("chart-tooltip");
  const max = Math.max(...values, 0);
  const avg = average(values);

  chart.classList.toggle("has-data", max > 0);
  $("chart-avg").textContent = avg > 0 ? `avg ${formatWeight(avg)} / day` : "";

  const avgLine = $("chart-avg-line");
  avgLine.hidden = !(avg > 0);
  if (avg > 0) {
    avgLine.style.bottom = `${(avg / max) * 100}%`;
    avgLine.title = `Daily average: ${formatWeight(avg)}`;
  }

  const fragment = document.createDocumentFragment();
  values.forEach((value, index) => {
    const daysAgo = values.length - 1 - index;
    const bar = document.createElement("div");
    bar.className = "chart-bar";
    bar.classList.toggle("is-today", daysAgo === 0);
    bar.classList.toggle("is-empty", value <= 0);
    bar.style.setProperty("--i", animate ? index : 0);
    if (!animate) bar.style.setProperty("animation", "none");

    const fill = document.createElement("div");
    fill.className = "chart-bar-fill";
    fill.style.setProperty("--h", max > 0 ? `${Math.max(2, (value / max) * 100)}%` : "0%");
    if (!animate) fill.style.animation = "none";
    bar.appendChild(fill);

    const label = `${formatShortDate(daysAgo)} · ${formatWeight(value)}`;
    bar.setAttribute("aria-label", label);
    bar.addEventListener("mouseenter", () => {
      tooltip.textContent = label;
      const chartRect = chart.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      const center = barRect.left - chartRect.left + barRect.width / 2;
      const half = 55;
      tooltip.style.left = `${Math.min(chartRect.width - half, Math.max(half, center))}px`;
      tooltip.classList.add("show");
    });
    bar.addEventListener("mouseleave", () => tooltip.classList.remove("show"));
    fragment.appendChild(bar);
  });
  bars.replaceChildren(fragment);
}

function renderForecast(values) {
  const annual = average(values) * 365;
  const forecast = $("forecast-count");
  if (!annual) {
    forecast.textContent = "Gathering data…";
    forecast.classList.add("is-placeholder");
    $("eq-car").textContent = "— km driven";
    $("eq-phone").textContent = "— phone charges";
    $("eq-trees").textContent = "— trees to offset";
    return;
  }
  forecast.classList.remove("is-placeholder");
  forecast.textContent = formatWeight(annual);
  $("eq-car").textContent = `${formatCount(annual / EQUIVALENTS.carKmG)} km driven`;
  $("eq-phone").textContent = `${formatCount(annual / EQUIVALENTS.phoneChargeG)} phone charges`;
  const trees = annual / EQUIVALENTS.treeYearG;
  $("eq-trees").textContent = `${trees < 1 ? trees.toFixed(2) : formatCount(trees)} trees to offset`;
}

function renderWeeks(stats) {
  const sum = (from, to) => {
    let total = 0;
    for (let i = from; i < to; i += 1) total += getDay(stats, i).emissionsG || 0;
    return total;
  };
  const thisWeek = sum(0, 7);
  const lastWeek = sum(7, 14);
  $("week-this").textContent = thisWeek ? formatWeight(thisWeek) : "—";
  $("week-last").textContent = lastWeek ? formatWeight(lastWeek) : "—";
  const change = $("week-change");
  change.classList.remove("trend-up", "trend-down");
  if (thisWeek && lastWeek) {
    const pct = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
    change.textContent = `${pct > 0 ? "+" : ""}${pct}%`;
    change.classList.add(pct > 0 ? "trend-up" : "trend-down");
  } else {
    change.textContent = "—";
  }
}

function renderDomains(domains, retentionDays) {
  const list = $("domain-list");
  const entries = Object.entries(domains || {})
    .filter(([, d]) => (d.emissionsG || 0) > 0)
    .sort((a, b) => b[1].emissionsG - a[1].emissionsG)
    .slice(0, 8);

  $("domains-meta").textContent = `last ${retentionDays} days`;

  if (!entries.length) {
    const empty = document.createElement("li");
    empty.className = "muted";
    empty.textContent = "Sites you visit will show up here.";
    list.replaceChildren(empty);
    return;
  }

  const max = entries[0][1].emissionsG;
  list.replaceChildren(
    ...entries.map(([hostname, data], index) => {
      const row = document.createElement("li");
      row.className = "domain-row";
      row.style.setProperty("--i", index);

      const name = document.createElement("span");
      name.className = "domain-name";
      name.textContent = hostname.replace(/^www\./i, "");
      name.title = hostname;

      const value = document.createElement("span");
      value.className = "domain-value";
      value.textContent = formatWeight(data.emissionsG);

      const bar = document.createElement("span");
      bar.className = "domain-bar";
      const fill = document.createElement("span");
      fill.className = "domain-bar-fill";
      fill.style.display = "block";
      fill.style.setProperty("--w", `${Math.max(4, (data.emissionsG / max) * 100)}%`);
      fill.style.setProperty("--i", index);
      bar.appendChild(fill);

      const sub = document.createElement("span");
      sub.className = "domain-sub";
      const pages = data.pageViews || 0;
      sub.textContent = `${pages.toLocaleString()} ${pages === 1 ? "page" : "pages"} · ${formatDuration(data.activeSeconds)} active · ${formatData(data.dataGB)}`;

      row.append(name, value, bar, sub);
      return row;
    })
  );
}

function renderInsights(stats, settings) {
  const card = $("insights-card");
  card.hidden = !settings.suggestionsEnabled;
  if (!settings.suggestionsEnabled) return;
  $("insights-list").replaceChildren(
    ...generateInsights(stats, settings).map((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    })
  );
}

function renderTrackingState(settings) {
  const popup = document.querySelector(".popup");
  popup.classList.toggle("is-paused", !settings.trackingEnabled);
  $("tracking-toggle").checked = settings.trackingEnabled;
  $("tracking-state").textContent = settings.trackingEnabled ? "Tracking" : "Paused";
}

async function render() {
  renderScheduled = false;
  const data = await chrome.storage.local.get(["settings", "stats"]);
  const settings = normalizeSettings(data.settings);
  const stats = data.stats && typeof data.stats === "object" ? data.stats : emptyStats();
  stats.days = stats.days || {};
  stats.domains = stats.domains || {};
  currentSettings = settings;

  const values = lastNDays(stats, CHART_DAYS);
  const popup = document.querySelector(".popup");
  popup.classList.toggle("graph-hidden", !settings.showGraph);
  popup.classList.remove("is-loading");

  renderTrackingState(settings);
  renderHero(stats);
  if (settings.showGraph) renderChart(values, !hasRendered && !reduceMotion);
  renderForecast(values);
  renderWeeks(stats);
  // Only re-render lists on first load to avoid re-triggering entrance animations.
  if (!hasRendered) renderDomains(stats.domains, settings.retentionDays);
  renderInsights(stats, settings);
  hasRendered = true;
}

function scheduleRender() {
  if (renderScheduled) return;
  renderScheduled = true;
  setTimeout(render, 250);
}

const TAB_STORAGE_KEY = "cico:lastTab";
const TABS = ["today", "trends", "sites"];

function selectTab(name, { focus = false, animate = true } = {}) {
  const index = Math.max(0, TABS.indexOf(name));
  const previous = Number(document.querySelector(".tabs").style.getPropertyValue("--tab-index") || 0);
  document.querySelector(".tabs").style.setProperty("--tab-index", index);
  TABS.forEach((tab, i) => {
    const button = $(`tab-${tab}`);
    const panel = $(`panel-${tab}`);
    const selected = i === index;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    panel.hidden = !selected;
    panel.classList.toggle("is-entering", selected && animate);
    panel.style.setProperty("--dir", index >= previous ? 1 : -1);
    if (selected && focus) button.focus();
  });
  try {
    localStorage.setItem(TAB_STORAGE_KEY, TABS[index]);
  } catch {
    // Storage unavailable; the tab just won't be remembered.
  }
}

function bindTabs() {
  const tablist = document.querySelector(".tabs");
  tablist.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-tab]");
    if (tab) selectTab(tab.dataset.tab);
  });
  tablist.addEventListener("keydown", (event) => {
    const current = TABS.indexOf(document.activeElement && document.activeElement.dataset.tab);
    if (current < 0) return;
    let next = null;
    if (event.key === "ArrowRight") next = (current + 1) % TABS.length;
    if (event.key === "ArrowLeft") next = (current - 1 + TABS.length) % TABS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = TABS.length - 1;
    if (next !== null) {
      event.preventDefault();
      selectTab(TABS[next], { focus: true });
    }
  });

  let initial = "today";
  try {
    initial = localStorage.getItem(TAB_STORAGE_KEY) || "today";
  } catch {
    // ignore
  }
  selectTab(TABS.includes(initial) ? initial : "today", { animate: false });
}

function bindControls() {
  bindTabs();
  $("tracking-toggle").addEventListener("change", async (event) => {
    const updated = { ...currentSettings, trackingEnabled: event.target.checked };
    await chrome.storage.local.set({ settings: updated });
    showToast(updated.trackingEnabled ? "Tracking resumed" : "Tracking paused");
  });

  $("open-settings").addEventListener("click", () => chrome.runtime.openOptionsPage());
}

document.addEventListener("DOMContentLoaded", () => {
  bindControls();
  render();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") scheduleRender();
  });
});
