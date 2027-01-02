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
4. Copy a link on your phone and tap **Paste** in Copyrade. When you see **Sent**, choose **Paste** in your Windows app or press <kbd>Ctrl</kbd> + <kbd>V</kbd>.

## What you can send

| On your phone | On Windows |
| --- | --- |
| Paste a link or type a few lines | Paste into any text field |
| Copy a JPEG or PNG and tap **Paste** | Paste the image into Paint, Word or Photoshop |
| Choose a photo with the folder button | Paste the file into File Explorer or save it automatically |

**Sending an original iPhone photo?** Photos may convert it to JPEG. Export the original to Files, then tap the folder beside **Paste** in Copyrade and choose the exported file.

[Supported formats and limits](docs/compatibility.md#expected-compatibility)

## Everyday use

- Turn on **Auto connect** to skip device selection when one PC is online.
- Enable **Start with Windows** to keep Copyrade ready in the system tray.
- Under **Received**, copy the last text again or preview an image if previews are enabled.

## Privacy

Clipboard content travels directly between your devices over encrypted WebRTC. Cloudflare handles sign-in, device approval and connection setup. Copyrade keeps no cloud clipboard history.

Windows temporarily stores photo files for pasting. Restrictive networks can block transfers because there’s no relay fallback yet.

[Security and storage](docs/security.md) / [Connection help](docs/compatibility.md#current-limitations)

## Project

[Roadmap](docs/roadmap.md) / [Build from source](docs/getting-started.md#build-from-source) / [Architecture](docs/architecture.md) / [Contributing](CONTRIBUTING.md) / [Report a bug](https://github.com/abdullah-mi/Copyrade/issues/new)

Copyright © 2026 Abdullah Ijaz. [Apache 2.0](LICENSE) / [Notice](NOTICE)
