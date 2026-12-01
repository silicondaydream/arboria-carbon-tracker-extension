/* CiCo Carbon Tracker: settings page */

const $ = (id) => document.getElementById(id);

let settings = normalizeSettings();
let toastTimer = null;
let confirmTimer = null;

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1600);
}

async function save(patch, message = "Saved") {
  settings = normalizeSettings({ ...settings, ...patch });
  await chrome.storage.local.set({ settings });
  render();
  showToast(message);
}

function populateRegions() {
  const select = $("grid-region");
  select.replaceChildren(
    ...Object.entries(GRID_REGIONS).map(([key, region]) => {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = region.value == null ? region.label : `${region.label} (≈${region.value} g/kWh)`;
      return option;
    })
  );
}

function render() {
  $("tracking-enabled").checked = settings.trackingEnabled;
  $("suggestions-enabled").checked = settings.suggestionsEnabled;
  $("show-graph").checked = settings.showGraph;

  const retention = $("retention-days");
  if (![...retention.options].some((o) => Number(o.value) === settings.retentionDays)) {
    const option = document.createElement("option");
    option.value = String(settings.retentionDays);
    option.textContent = `${settings.retentionDays} days`;
    retention.appendChild(option);
  }
  retention.value = String(settings.retentionDays);

  $("grid-region").value = settings.gridRegion;
  $("custom-grid-row").hidden = settings.gridRegion !== "custom";
  $("custom-grid").value = String(Math.round(settings.gridIntensity));

  $("device-profile").value = settings.deviceProfile;
  $("custom-power-row").hidden = settings.deviceProfile !== "custom";
  $("custom-device-power").value = settings.customDevicePowerW ?? "";
}

function bindControls() {
  $("tracking-enabled").addEventListener("change", (e) =>
    save({ trackingEnabled: e.target.checked }, e.target.checked ? "Tracking on" : "Tracking paused")
  );
  $("suggestions-enabled").addEventListener("change", (e) => save({ suggestionsEnabled: e.target.checked }));
  $("show-graph").addEventListener("change", (e) => save({ showGraph: e.target.checked }));
  $("retention-days").addEventListener("change", (e) => save({ retentionDays: Number(e.target.value) }));

  $("grid-region").addEventListener("change", (e) => save({ gridRegion: e.target.value }));
  $("custom-grid").addEventListener("change", (e) => {
    const value = Number(e.target.value);
    if (Number.isFinite(value) && value >= 0) {
      save({ gridIntensity: value });
    } else {
      render();
    }
  });

  $("device-profile").addEventListener("change", (e) => save({ deviceProfile: e.target.value }));
  $("custom-device-power").addEventListener("change", (e) => {
    const value = Number(e.target.value);
    save({ customDevicePowerW: Number.isFinite(value) && value > 0 ? value : null });
  });

  // Two-step confirmation for destructive action.
  const resetStats = $("reset-stats");
  resetStats.addEventListener("click", async () => {
    if (!resetStats.classList.contains("is-confirming")) {
      resetStats.classList.add("is-confirming");
      resetStats.textContent = "Click again to delete";
      clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => {
        resetStats.classList.remove("is-confirming");
        resetStats.textContent = "Delete tracked data";
      }, 4000);
      return;
    }
    clearTimeout(confirmTimer);
    resetStats.classList.remove("is-confirming");
    resetStats.textContent = "Delete tracked data";
    await chrome.runtime.sendMessage({ type: "resetStats" });
    showToast("All tracked data deleted");
  });

  $("reset-defaults").addEventListener("click", async () => {
    settings = normalizeSettings(DEFAULT_SETTINGS);
    await chrome.storage.local.set({ settings });
    render();
    showToast("Defaults restored");
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) {
      settings = normalizeSettings(changes.settings.newValue);
      render();
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  $("version").textContent = `v${chrome.runtime.getManifest().version}`;
  populateRegions();
  const data = await chrome.storage.local.get("settings");
  settings = normalizeSettings(data.settings);
  render();
  bindControls();
});
