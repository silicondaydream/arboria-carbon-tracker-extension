<p align="center"><img src="icons/logo.svg" width="96" alt="CiCo logo"></p>

<h1 align="center">CiCo Carbon Tracker</h1>

<p align="center">See the carbon footprint of your web browsing. Private, local-only CO₂e estimates with daily trends and friendly tips.</p>

![CiCo Carbon Tracker](store/screenshot-1.png)

Every page you load uses energy in data centres, networks and on your own device. On average, a page view
produces around 0.8 g of CO₂e. That's tiny on its own, but it adds up to kilograms a year. CiCo makes that
footprint visible, so you can see where it comes from and make lighter choices.

## Features

- **Today at a glance:** live CO₂e for today, with pages, active time and data transferred, plus an everyday comparison ("about the same as charging a phone 17×").
- **Trends:** an animated 30-day chart with your daily average, this week vs last week, and a yearly outlook in km driven, phone charges and trees to offset.
- **Sites:** your heaviest sites, with pages, active time and data for each.
- **Tips:** personalised suggestions, such as when video on one site is your biggest win.
- **Tuned to you:** pick your electricity grid region and device type for more accurate estimates.
- **Private by design:** everything stays in `chrome.storage.local`. No accounts, servers, analytics or remote code.

| Trends | Sites | Settings |
| --- | --- | --- |
| ![Trends](store/screenshot-2.png) | ![Sites](store/screenshot-3.png) | ![Settings](store/screenshot-4.png) |

## How the estimate works

CiCo uses the [Sustainable Web Design model](https://sustainablewebdesign.org/estimating-digital-emissions/)
for network and data-centre energy, plus a simple device-energy estimate:

```
Data emissions   = GB transferred × 0.81 kWh/GB × 0.755 (caching) × grid intensity (g/kWh)
Device emissions = active seconds × device watts / 3.6e6 × grid intensity
```

- **Bytes transferred** come from the page's Performance API entries and, where available, response
  `Content-Length` headers (the larger value wins). If neither is available, a fallback of 0.8 g per page is used
  ([HTTP Archive](https://httparchive.org/reports/page-weight) median page weight).
- **Active time** only counts while the tab is visible and you've interacted within the last 30 seconds (or a video is playing).
- **Media-heavy pages** (video, lots of images or scripts) get a modest uplift.
- **Grid intensity** defaults to the global average (442 g/kWh). Regional presets are rounded figures based on public Ember/IEA data.
- **Yearly outlook** = average of your active days over the last 30 days × 365.
- **Equivalents** use US EPA figures: 8.22 g per smartphone charge, about 248 g per km driven, and about 21 kg absorbed per tree per year.

These are estimates for awareness, not certified carbon accounting.

## Privacy

CiCo stores **only aggregate numbers**: daily totals and per-hostname totals. It never stores page URLs, titles or
content, and it makes no network requests of its own. History older than your chosen retention period (45 days by
default) is deleted automatically, and you can delete everything from Settings. See [PRIVACY.md](PRIVACY.md).

## Development

No build step is needed.

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Run `./scripts/package.sh` to create an upload-ready zip in `dist/`.

```
manifest.json            Manifest V3
functionality/
  constants.js           Shared defaults, validation and helpers
  background.js          Service worker: receives metrics and aggregates stats
  contentscript.js       Measures page weight and active time (no URLs or content)
  popup.js / options.js  UI logic
popup.html, options.html, popup.css, options.css, theme.css
icons/                   Logo (SVG) and PNG icons
fonts/                   Fredoka and Nunito (SIL Open Font License)
store/                   Chrome Web Store screenshots and promo tiles
```

## Credits

Built by [chrisadams.io](https://chrisadams.io). Fonts: [Fredoka](https://github.com/hafontia/Fredoka-One) and
[Nunito](https://github.com/googlefonts/nunito), both under the SIL Open Font License 1.1.
