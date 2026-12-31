<p align="center">
  <img src="apps/mobile/public/favicon.svg" width="88" alt="Copyrade icon">
</p>

<h1 align="center">Copyrade</h1>
<p align="center">Your clipboard comrade.</p>

<p align="center">
  <a href="https://copyrade-staging.abdullahijaz-m.workers.dev"><img alt="Open the web app" src="https://img.shields.io/badge/Open-web%20app-2EA44F"></a>
  <a href="https://github.com/abdullah-mi/Copyrade/releases/download/v0.1.3/Copyrade-0.1.3.Setup.exe"><img alt="Download Copyrade for Windows" src="https://img.shields.io/badge/Download-Windows%20x64-0078D4"></a>
  <a href="LICENSE"><img alt="Apache 2.0 license" src="https://img.shields.io/badge/License-Apache%202.0-555555"></a>
</p>

<p align="center">TypeScript · React · Electron · WebRTC · Cloudflare</p>

Copyrade sends text, links, and images from your phone's browser to the clipboard on your Windows PC. Open the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev), connect to a PC registered to your account, and paste with `Ctrl+V`.

## Get started

1. [Download the Windows x64 installer](https://github.com/abdullah-mi/Copyrade/releases/download/v0.1.3/Copyrade-0.1.3.Setup.exe) and run it.
2. Open Copyrade from Start and choose **Register this PC**. Sign in with Google or GitHub and approve the PC.
3. Open the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev) on your phone, sign in to the same account, and connect to your PC.

This is an unsigned alpha. Windows may show a publisher warning. [Release notes and checksum](https://github.com/abdullah-mi/Copyrade/releases/tag/v0.1.3) · [Update, uninstall, or reset](docs/getting-started.md#windows-desktop-app) · [Build from source](docs/getting-started.md#build-from-source)

## Features

| Feature | Availability |
| --- | --- |
| Send text, links, and JPEG or PNG images to the Windows clipboard | Available |
| Copy or save JPEG, PNG, HEIC, and HEIF files on Windows | Source build |
| See registered PCs and whether they are online | Available |
| Reconnect and receive confirmation after a clipboard write | Available |
| Run the Windows receiver in the tray and launch it at sign-in | Available |
| Connect automatically when one PC is online with an opt-in setting | Available |
| Share from an iPhone Shortcut or a dedicated mobile app | Planned |
| Sign in with email and password or pair without an account | Planned |
| Use a local-only mode or an encrypted relay on restrictive networks | Planned |

**Source build** features require the [latest desktop source](docs/getting-started.md#build-from-source). You can invite an open browser from the PC, rename devices, and choose a default save folder.

Image formats depend on the browser. iPhone Photos can supply a JPEG representation even when the original was PNG or HEIF. See [compatibility](docs/compatibility.md) for tested setups and known limitations, or [report a problem](https://github.com/abdullah-mi/Copyrade/issues/new).

## Privacy and connections

Copyrade uses Cloudflare for accounts, device approval, presence, and connection setup. Clipboard content travels between your devices over an encrypted WebRTC DataChannel; Copyrade's backend does not store it or maintain clipboard history. The receiver acknowledges delivery after Windows updates its clipboard.

Connections can fail on restrictive networks because TURN relay fallback has not been added yet. Read more about the [architecture](docs/architecture.md) and [security boundaries](docs/security.md).

## Roadmap

| Milestone | Status | Scope |
| --- | --- | --- |
| Accounts, approved devices, and text transfer | Complete | Google/GitHub sign-in, device presence, authenticated signaling, and text delivery |
| [Image transfer](https://github.com/abdullah-mi/Copyrade/milestone/2) | In progress | JPEG/PNG delivery works; finish cancellation and wider testing |
| [Windows alpha](https://github.com/abdullah-mi/Copyrade/milestone/3) | Available | Windows x64 installer on GitHub Releases. Broader testing and signing are planned. |
| Connection recovery | In progress | Keep devices visible after idle periods, sleep, and network changes |
| More account and network options | Planned | Email/password, account-less pairing, local-only mode, and encrypted relay fallback |
| Original photo files | Source build | Copy or save the exact file supplied by the browser, up to 16 MiB |
| Dedicated mobile app | Planned | Native sharing and broader access to original files |

For implementation details, see the [protocol](docs/protocol.md), [architecture decisions](docs/decisions), and [developer setup](docs/getting-started.md).

## Contributing

Bug reports, documentation improvements, and focused pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright © 2026 Abdullah Ijaz. Licensed under [Apache 2.0](LICENSE); see [NOTICE](NOTICE) for attribution.
