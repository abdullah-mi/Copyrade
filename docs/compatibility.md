# Compatibility

## Expected compatibility

| Requirement | Support |
| --- | --- |
| PC | [Copyrade for Windows x64](https://github.com/abdullah-mi/Copyrade/releases/latest) |
| Phone | A browser with WebRTC and HTTPS access to the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev/app) |
| Account | Google or GitHub with a verified email address |
| Network | A direct WebRTC connection between devices |

| Transfer | Formats | Limit |
| --- | --- | --- |
| Text and links | UTF-8 | 1 MiB |
| Clipboard images | JPEG, PNG | 16 MiB |
| Photo files | JPEG, PNG, HEIC, HEIF | 16 MiB |

## Current limitations

| What happened | What to try |
| --- | --- |
| My PC is offline | Check that Copyrade is running in the tray and both devices use the same account. Refresh **Devices**. |
| Safari disconnected in the background | Bring the web app to the foreground. With **Auto connect** enabled, Copyrade can reconnect to a single online PC. Tap the PC yourself if you disconnected or have a draft waiting. |
| My PC is online but won't connect | Try both devices on the same Wi-Fi. Some networks block direct connections and there is no relay fallback yet. |
| Safari asks me to paste again | Confirm the native **Paste** prompt to let Safari share the clipboard. |
| An image arrived as a link or a JPEG | On iPhone, export the original to Files. Tap <img src="assets/folder.svg" alt="Send photo file" width="20" align="absmiddle"> in Copyrade, choose **Browse** and select the file. |

## Confirmed setup

Testing on an iPhone 13 Pro with Safari on iOS 26.4.1 and a Windows PC covered Google and GitHub sign-in, registration and removal, reconnecting, text and link delivery, and pasting JPEG and PNG images. Manual disconnect stayed in effect across app switches.

- **Photo files.** A HEIC file sent from iPhone Files to the Windows source build matched the original SHA-256 checksum.
- **Windows.** Tray operation, launching at sign-in and single-instance behavior worked in the source build.
- **Networks.** An early cross-network test used Tailscale. The selected route was not recorded. Android and restrictive networks need more testing.

## Windows updates

Updating from v0.3.0 to v0.3.1 with **Update and restart** kept the PC registered without creating a duplicate. The next check reported that Copyrade was up to date.

## Help and bug reports

[Open an issue](https://github.com/abdullah-mi/Copyrade/issues/new) with your phone model, browser, Windows and Copyrade versions, network type and steps to reproduce the problem. Leave out private clipboard content, sign-in details, device codes and tokens.
