<p align="center">
  <img src="apps/mobile/public/favicon.svg" width="88" alt="Copyrade icon">
</p>

<h1 align="center">Copyrade</h1>
<p align="center">Your clipboard comrade.</p>

<p align="center">
  <a href="https://copyrade-staging.abdullahijaz-m.workers.dev"><img alt="Open the web app" src="https://img.shields.io/badge/Open-web%20app-2EA44F"></a>
  <a href="https://github.com/abdullah-mi/Copyrade/releases/latest"><img alt="Windows x64 releases" src="https://img.shields.io/badge/Download-Windows%20x64-0078D4"></a>
  <a href="LICENSE"><img alt="Apache 2.0 license" src="https://img.shields.io/badge/License-Apache%202.0-555555"></a>
</p>

Copy text, links, and images from your phone to Windows. Your phone only needs a browser.

## Get started

1. On Windows, open the [latest release](https://github.com/abdullah-mi/Copyrade/releases/latest) and run the file ending in `.Setup.exe` under **Assets**. The installer is unsigned, so Windows may show a publisher warning.
2. In Copyrade, select **Register this PC**. Sign in with Google or GitHub and choose **Approve device**.
3. Open the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev) on your phone, sign in to the same account and tap your PC.
4. Tap **Paste** or type some text. Once delivery is confirmed, press `Ctrl+V` on Windows.

[Install, update or uninstall](docs/getting-started.md#windows-desktop-app) / [Compatibility](docs/compatibility.md) / [Build from source](docs/getting-started.md#build-from-source)

## Features

| Feature | Availability |
| --- | --- |
| Paste text, links and JPEG or PNG images into Windows apps | Available |
| Copy JPEG, PNG, HEIC and HEIF files to File Explorer or save them to a folder | Available |
| Connect from either device or automatically when one PC is online | Available |
| Preview the latest transfer and copy text again | Available |
| Run in the Windows tray and start with Windows | Available |
| Share directly from the iPhone share menu | Planned |
| Pair without an account | Planned |

**Keeping an original photo?** Export it to Files on your iPhone, then use the folder button beside **Paste**. Choosing from Photos can turn it into a JPEG before Copyrade receives it.

## Privacy and connections

Cloudflare handles accounts, device approval and connection setup. Your clipboard content travels over an encrypted WebRTC connection between devices. Copyrade's backend keeps no clipboard history.

Windows temporarily stores photo files so you can paste them in File Explorer. [How local storage works](docs/security.md#clipboard-and-electron-boundary)

Restrictive networks can block a direct connection. There is no relay fallback yet. [Connection help](docs/compatibility.md#current-limitations)

## Roadmap

| Milestone | Status | Scope |
| --- | --- | --- |
| [Device presence](https://github.com/abdullah-mi/Copyrade/milestone/1) | Complete | Account sign-in, PC registration, presence and connection requests |
| [Image transfer](https://github.com/abdullah-mi/Copyrade/milestone/2) | Complete | JPEG and PNG clipboard delivery |
| [Windows alpha](https://github.com/abdullah-mi/Copyrade/milestone/3) | Complete | Windows x64 installer, tray and startup support |
| [First official release](https://github.com/abdullah-mi/Copyrade/milestone/4) | In progress | Connection recovery, upgrade testing and release documentation |
| More ways to connect | Planned | Email and password, account-less pairing, local-only mode and encrypted relay fallback |
| Mobile app | Planned | Native sharing and access to original files |

[Architecture](docs/architecture.md) / [Transfer protocol](docs/protocol.md) / [Security and privacy](docs/security.md)

## Contributing

Bug reports, documentation improvements, and focused pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright © 2026 Abdullah Ijaz. Licensed under [Apache 2.0](LICENSE). See [NOTICE](NOTICE) for attribution.
