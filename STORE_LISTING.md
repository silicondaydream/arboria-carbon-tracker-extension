# Chrome Web Store listing: CiCo Carbon Tracker

Copy-ready text and assets for the Chrome Web Store developer dashboard.

## Name
CiCo Carbon Tracker

## Summary (max 132 characters)
See the carbon footprint of your web browsing. Private, local-only CO2e estimates with daily trends and tips.

## Category
Tools (alternative: Productivity)

## Description

Every page you open has a carbon cost. CiCo shows you yours.

CiCo is a friendly, private carbon tracker for your browser. It estimates the CO₂e from your everyday browsing as
you go and turns it into numbers you can relate to, like phone charges, kilometres driven and trees.

🌱 TODAY AT A GLANCE
• Live CO₂e for today, with a little plant that thrives on lighter days
• Pages visited, active screen time and data transferred
• Everyday comparisons that make grams of carbon feel real

📈 SEE YOUR TRENDS
• Animated 30-day chart with your daily average marked
• This week vs last week, so you can see progress
• Yearly outlook at your current pace

🌍 FIND YOUR HEAVIEST SITES
• Per-site totals for emissions, pages, active time and data
• Personalised tips, like when lowering video quality on one site would make the biggest difference

⚙️ TUNED TO YOU
• Choose your electricity grid region, from France's low-carbon nuclear to coal-heavy grids
• Pick your device type (laptop, desktop, mobile or a custom wattage)
• Pause tracking any time with a single tap

🔒 PRIVATE BY DESIGN
• 100% local: all data stays on your device
• Never records page addresses, titles or content
• No accounts, servers, analytics or ads
• Old data is deleted automatically, and you can wipe everything with one click

HOW IT WORKS
CiCo uses the open Sustainable Web Design model to estimate the energy used to move each page's data across the
internet, plus the energy your device uses while you're actively browsing. It then multiplies that energy by your
region's grid carbon intensity. These are estimates for awareness, not certified carbon accounting.

Small changes add up. Browse a little lighter. 🍃

Open source: https://github.com/silicondaydream/arboria-carbon-tracker-extension

## Store assets (in `store/`)

| Asset | File | Size |
| --- | --- | --- |
| Store icon | `store/icon-128.png` | 128×128 |
| Screenshot 1: Today | `store/screenshot-1.png` | 1280×800 |
| Screenshot 2: Trends | `store/screenshot-2.png` | 1280×800 |
| Screenshot 3: Sites | `store/screenshot-3.png` | 1280×800 |
| Screenshot 4: Privacy and settings | `store/screenshot-4.png` | 1280×800 |
| Small promo tile | `store/promo-small-440x280.png` | 440×280 |
| Marquee promo tile | `store/promo-marquee-1400x560.png` | 1400×560 |

## Privacy tab

**Single purpose:**
Estimate and display the carbon emissions (CO₂e) of the user's web browsing, using page data-transfer size and active time.

**Permission justifications:**

- `storage`: Stores the user's settings and aggregated daily and per-site emission totals locally on the device.
- `webRequest`: Reads the Content-Length response header so each page's data transfer, and therefore its emissions,
  can be estimated accurately. Request and response bodies are never read or stored, and no requests are modified or blocked.
- Host permissions (`http://*/*`, `https://*/*`): Required for the content script to measure page weight and active
  time on the sites the user visits, and for webRequest to observe response sizes. Only aggregate numbers
  (bytes, seconds and a media score) are kept, grouped by hostname.

**Remote code:** No, I am not using remote code. All scripts and fonts are bundled.

**Data usage disclosures:**
- Tick **Web history**, because per-hostname visit totals are stored locally to show "Top sites". Nothing is transmitted.
- Certify: data is not sold to third parties; not used or transferred for purposes unrelated to the single purpose;
  not used to determine creditworthiness or for lending.

**Privacy policy URL:**
https://github.com/silicondaydream/arboria-carbon-tracker-extension/blob/main/PRIVACY.md

## Short promo lines (socials, release notes)

- "Every tab has a carbon cost. CiCo shows you yours, privately."
- "Browse a little lighter 🌱 CiCo is a free, local-only carbon tracker for Chrome."
- "Your browsing footprint in phone charges, km driven and trees. No accounts, no tracking."

## What's new in 1.0 (release notes)

Arboria is now **CiCo Carbon Tracker**: a fresh look, a new logo and a lot of polish.
• Redesigned popup with Today / Trends / Sites tabs and smooth animations
• Everyday equivalents, week-over-week comparison and a yearly outlook
• Choose your grid region for more accurate estimates
• Stronger privacy: page URLs and titles are no longer stored
• Faster, more reliable tracking and lots of bug fixes
