# Copyrade Windows receiver

This Electron/React app registers a Windows PC to a Copyrade account, maintains
receiver presence, accepts authenticated WebRTC connection requests, validates
text and image transfers, writes them to the native Windows clipboard, and
returns a matching acknowledgement.

The [Windows x64 installer](https://github.com/abdullah-mi/Copyrade/releases)
is available on GitHub Releases. See the [Windows desktop guide](../../docs/getting-started.md#windows-desktop-app)
to install, update, uninstall, or reset it.

## Run from source

From the repository root:

```powershell
npm ci
npm run build:shared
npm start --workspace @copyrade/desktop
```

The app uses the hosted Copyrade service by default. Registration opens a
browser approval flow; the issued device credential is encrypted with Electron
`safeStorage` and remains in the main process.
If you close the browser before approving, choose **Cancel registration** in
the desktop app and start again. The unused browser code expires automatically.

Use the menu in the upper left to expand the sidebar. **Receive** shows this
PC's status and lets you rename it. The name also appears on the web app.
**Devices** lists other registered PCs and shows the browser while it's
connecting or connected. Set **Device name** in the web app's settings to
identify that browser on the next connection. Otherwise, the receiver uses
the platform reported by the browser.

**Account** shows your profile and linked sign-in methods. Signing out of this
PC removes its registration and stops the receiver. Use **Manage account** for
browser-based account settings. **Settings** has System, Light, Dark, and OLED
appearance, Windows startup, version information, and release and security links.

For a local Worker override:

```powershell
$env:COPYRADE_CONTROL_URL = "http://127.0.0.1:8788"
npm start --workspace @copyrade/desktop
```

An open, signed-in web app appears as **Online** within one refresh
(about ten seconds). Connect from the phone or click the connection icon
beside an online browser and approve the request there within 30 seconds.
Keep the web app visible while requesting a connection. Disconnecting stops
transfers while leaving the browser visible until it stops refreshing.

Uploaded photo files go to the Windows clipboard by default. Paste in
File Explorer within an hour, before quitting or receiving another file.
**Save as** keeps a permanent copy. In Settings, choose to ask for a
destination or save automatically. **Default save location** starts in Downloads.
Choose a folder in Settings to change where automatic saves go and where Save As opens. Text and image previews
are optional and off by default. With previews enabled, the copy button
copies the full text even if the preview is shortened. The download button
opens the Windows save dialog for the latest photo or clipboard image.

Under **Account > Sign in methods**, unlinking requires
confirmation in the browser. Signing out removes this PC from the account.

**Check for updates** looks for a stable GitHub release with a Windows
installer. Optional automatic checks run once per launch, including when Copyrade starts with Windows. Installed
builds offer **Update and restart** after a newer installer is found with a
GitHub SHA-256 digest and size. Source builds offer **Download update**.
**View releases** opens the release notes.

## Privileged boundary

- Node.js integration is disabled; context isolation and renderer sandboxing
  are enabled.
- The preload bridge exposes narrow typed operations, not general Electron IPC.
- The main process checks the requesting frame and validates text type and size
  before writing to the clipboard.
- The receiver acknowledges a transfer only after the native write completes.
- Clipboard text and image previews stay in memory. File paste uses temporary local storage.
- Closing the window keeps the receiver online in the Windows notification
  area. Click the tray icon to restore it or use **Quit Copyrade** to stop it.

The optional **Start with Windows** setting launches the
receiver directly into the notification area. In a source build, the Windows
startup entry points to the current checkout and Electron executable. Disable
the setting before moving or deleting the checkout. Packaged builds will
register the installed Copyrade executable instead.

Automatic recovery after Windows power or network transitions is working.
Launch-at-login registration and removal have been validated from the source
build, including a hidden start after Windows sign-in and single-instance
behavior. See
the [developer guide](../../docs/getting-started.md) and [security
boundaries](../../docs/security.md).

## Release candidates

Release candidates use versions such as `1.0.0-rc.1`. Install the candidate
manually from the Windows installer workflow artifact. The in-app updater
only offers stable releases, including the final release of the same version.
Windows file versions use the fourth field for the candidate number and
reserve 65535 for the stable build. The app and installer keep the full
release label.

## Build an internal Windows installer

From the repository root on Windows, with Node.js 24+ and Inno Setup 6 (set `ISCC` to the compiler path for custom installs):

```powershell
npm ci
npm run make:windows
```

The installer is written to `out/make/windows/x64/`. This is
an unsigned internal test build, not a public release. Forge packages a staged
copy containing the compiled receiver, renderer, and selected icons; source,
private notes, and development credentials are not included.

Before installing it, turn off **Start with Windows** in
the source-run receiver and quit that receiver from the tray. Install the new
build and open Copyrade from the Start menu. The installed app uses a different
Windows app-data directory from the source-run receiver, so approve the PC in
the browser once for this internal build. Then test online presence, text and
image transfers, close-to-tray behavior, and the installed startup toggle.
Finally, uninstall it from Windows Settings and check that the source checkout
still runs.
