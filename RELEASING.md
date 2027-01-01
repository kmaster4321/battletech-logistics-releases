# Releasing Battletech Logistics

The owner reviews and publishes releases. Do not publish from automation unless the owner asks.

## Before you publish

1. Confirm `package.json` version is the version you intend to ship.
2. Run:

```bash
npm install
npm test
npm run typecheck
npm run pack
```

3. `npm run pack` builds:
   - `release/BattletechLogistics-Setup-<version>.exe` (NSIS installer)
   - `release/BattletechLogistics-Portable-<version>.exe` (portable)
   - electron-updater metadata (`latest.yml` and blockmaps)

`electron-builder` is configured to publish to GitHub Releases of this public repo:

- owner: `kmaster4321`
- repo: `battletech-logistics-releases`

The pack script uses `--publish never`. No GitHub token is embedded in the app.

## Publish a GitHub Release

1. Create a tag that matches the app version, for example `v1.1.0`.
2. Create a GitHub Release for that tag on `kmaster4321/battletech-logistics-releases`.
3. Upload:
   - the NSIS installer
   - the portable exe
   - `latest.yml`
   - the `.blockmap` files produced next to the installer
4. Mark the release as the latest release.

Alternatively, from a machine that already has a GitHub token in the environment (never commit the token):

```bash
npm run build
npx electron-builder --win nsis portable --publish always
```

## Unsigned installer warning

The Windows installer and portable executable are **unsigned**. Windows SmartScreen will warn on first install or first launch. Users who trust the release can choose **More info → Run anyway**. Code signing can be added later with a certificate; do not commit signing keys or certificates to this public repository.

## Update checks

The packaged app checks GitHub Releases of this same public repository at startup and when the user clicks **Check for updates**. The check uses `electron-updater` and does not require a token because the repository is public. If the check fails or times out, the app continues offline.

The NSIS install can download a newer release in the background and install it with **Restart now**, or automatically on the next quit. **Automatically download updates** is on by default in Settings. The portable exe cannot replace itself; it shows the new version and a button that opens the GitHub release page.

The Windows builds are unsigned. Do not set `publisherName` or force update signature verification, or unsigned updates will fail. `electron-updater` skips signature checks when `publisherName` is absent.
