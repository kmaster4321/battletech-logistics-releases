# Battletech Logistics

Offline Windows desktop app for managing Battletech tabletop fleet logistics: a Master Unit List, campaigns, forces, supplies, storage locations, and PDF rosters.

Version **1.1.0**.

This repository is public and holds both the source code and (when the owner publishes them) the Windows update releases.

## What it does

- Keep a persistent **Master Unit List** organized by type: Mechs, Fighters, Tanks, Infantry, Battle Armor, Small Ships, Dropships, and Space Ships.
- Run multiple **campaigns**. Each campaign owns its own forces, supplies/inventory, and storage locations.
- Add a master unit to a force as an **independent deep copy**. Campaign edits never change the Master List, and Master List edits or deletions never change units already in a campaign.
- Track live force totals for tonnage, cost, BV, armor, and ammo, plus tank crew and infantry/battle armor troopers.
- Assign storage locations, attach PDFs, view those PDFs offline, and generate a campaign roster PDF.
- Export and import campaigns as validated JSON. Import always creates a **new** campaign.

Sample units are seeded only on first run into an empty database.

## Install (Windows)

1. Download `BattletechLogistics-Setup-1.1.0.exe` (installer) or `BattletechLogistics-Portable-1.1.0.exe` (portable) from the GitHub Releases page of this repository, once a release has been published.
2. The installer creates Start menu and desktop shortcuts. No developer tools are required.
3. The build is **unsigned**. Windows SmartScreen will warn on first install; choose More info → Run anyway if you trust the publisher.

User data is stored separately from the install folder:

```
%APPDATA%\BattletechLogistics\
```

That folder holds `database.json`, rolling backups, and copied PDF attachments.

## Development

Requirements: Node.js 22+ and npm.

```bash
npm install
npm test
npm run typecheck
npm run dev
```

Production Windows packages (installer + portable, no publish):

```bash
npm run pack
```

Artifacts are written to `release/`.

## Data safety

- Atomic saves (temporary file, then replace)
- Rolling automatic backups
- Schema version with migrations
- Autosave after changes (debounced)
- Startup recovery screen if the primary data file cannot be loaded
- Update checks time out so startup cannot hang
- The app never needs network access except the optional update check and background update download
- The installed app can download a newer release and install it on restart; the portable exe opens the GitHub release page instead

## Campaign export format

Exports are JSON files with:

- `format`: `battletech-logistics-campaign`
- `formatVersion`: `1`
- `campaign`: the campaign object
- `attachments`: PDF files as base64, keyed by attachment id

See [RELEASING.md](RELEASING.md) for the owner’s release steps.

## License

MIT. Battletech is a trademark of its respective owners. This is an unofficial logistics tool.
