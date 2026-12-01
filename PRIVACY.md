# CiCo Carbon Tracker: Privacy Policy

_Last updated: December 2026_

CiCo Carbon Tracker is designed to work entirely on your device.

## What CiCo stores

Stored locally with `chrome.storage.local`, and never transmitted:

- **Daily totals:** page count, active seconds, estimated data transferred and estimated CO₂e for each day.
- **Per-site totals:** the same figures, grouped by website hostname (for example `example.com`).
- **Your settings:** for example tracking on/off, grid region, device type and retention period.

## What CiCo does not collect

- Page URLs, paths, query strings or page titles
- Page content, form data, cookies or keystrokes
- Any personally identifiable information

## Sharing

CiCo makes no network requests of its own, has no analytics, and does not sell, share or transfer data to anyone.

## Retention and deletion

Data older than your chosen retention period (45 days by default, adjustable from 7 days to 1 year) is deleted
automatically. You can delete all tracked data at any time from **Settings → Your data**, or by uninstalling the
extension.

## Permissions

- `storage`: saves your totals and settings on your device.
- `webRequest` plus access to websites: reads the size (`Content-Length`) of responses so data transfer can be
  estimated accurately. Response bodies and headers are never stored.
- Content script on websites: measures page weight and active, visible time on the page.

## Contact

Questions? Open an issue at https://github.com/silicondaydream/arboria-carbon-tracker-extension/issues.
