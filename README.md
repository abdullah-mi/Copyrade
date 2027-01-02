<p align="center">
  <img src="docs/assets/copyrade.png" width="100%" alt="Copyrade — Copy on your phone. Paste on Windows.">
</p>

<p align="center">
  <a href="https://github.com/abdullah-mi/Copyrade/releases/latest"><img src="docs/assets/windows.svg" alt="Download Copyrade for Windows x64" height="36"></a>
  &nbsp;
  <a href="https://copyrade-staging.abdullahijaz-m.workers.dev/app"><img src="docs/assets/web.svg" alt="Open web app" height="36"></a>
</p>

<p align="center">
  <a href="https://copyrade-staging.abdullahijaz-m.workers.dev/welcome">Watch the demo</a> &nbsp; / &nbsp;
  <a href="docs/getting-started.md">Setup guide</a> &nbsp; / &nbsp;
  <a href="docs/compatibility.md">Compatibility</a> &nbsp; / &nbsp;
  <a href="https://github.com/abdullah-mi/Copyrade/releases">Release notes</a>
</p>

## Get started

1. [Download Copyrade for Windows](https://github.com/abdullah-mi/Copyrade/releases/latest) and run the installer.
2. Open Copyrade and select **Register this PC**. In your browser, sign in with Google or GitHub, check the PC name and select **Approve device**.
3. On your phone, open the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev/app). Sign in to the same account and tap your PC under **Devices**.
4. Tap **Paste** in Copyrade on your phone. When you see **Sent**, paste on your PC or press <kbd>Ctrl</kbd> + <kbd>V</kbd>.

## What you can send

| Content | How to send it |
| --- | --- |
| Text and links | Tap **Paste**, or type directly in Copyrade and pause to send. |
| Images | Copy a JPEG or PNG and tap **Paste**. |
| Photo files | Tap <img src="docs/assets/folder.svg" alt="Send photo file" width="20" align="absmiddle"> and choose a JPEG, PNG, HEIC or HEIF file. |

On Windows, paste into any app that accepts that type of content.

**Original iPhone photos.** To avoid JPEG conversion, export the original to Files. In Copyrade, tap <img src="docs/assets/folder.svg" alt="Send photo file" width="20" align="absmiddle"> and choose the exported file.

[Supported formats and limits](docs/compatibility.md#expected-compatibility)

## Settings

- **Auto connect** connects your phone when just one PC is online.
- **Start with Windows** keeps Copyrade ready in the system tray.
- **Transfers** lets you preview text and images and choose how Windows handles photo files. Copy them to the clipboard, pick a save location each time or set a default folder.

## Privacy

Clipboard content travels directly between your devices over encrypted WebRTC. Cloudflare handles sign-in, device approval and connection setup. Copyrade keeps no cloud clipboard history.

Windows temporarily stores photo files for pasting. Restrictive networks can block transfers because there’s no relay fallback yet.

[Security and storage](docs/security.md) / [Connection help](docs/compatibility.md#current-limitations)

## Project

[Roadmap](docs/roadmap.md) / [Build from source](docs/getting-started.md#build-from-source) / [Architecture](docs/architecture.md) / [Contributing](CONTRIBUTING.md) / [Report a bug](https://github.com/abdullah-mi/Copyrade/issues/new)

<p>
  <a href="https://github.com/abdullah-mi/Copyrade#top"><img src="docs/assets/star.svg" alt="Star on GitHub" height="24" align="absmiddle"></a>
  &nbsp;
  <a href="https://github.com/abdullah-mi/Copyrade/actions/workflows/windows-installer.yml"><img src="https://github.com/abdullah-mi/Copyrade/actions/workflows/windows-installer.yml/badge.svg?branch=main" alt="Windows installer build status" height="20" align="absmiddle"></a>
</p>

Copyright © 2026 Abdullah Ijaz. [Apache 2.0](LICENSE) / [Notice](NOTICE)
