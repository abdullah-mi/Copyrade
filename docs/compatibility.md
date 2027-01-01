# Compatibility

Use the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev) on your phone and the [Windows x64 receiver](https://github.com/abdullah-mi/Copyrade/releases/latest) on your PC.

## Expected compatibility

| Area | Expected support |
| --- | --- |
| Text and links | UTF-8 text and URLs up to 1 MiB |
| Phone browsers | Modern secure-context browsers with WebRTC; clipboard and paste behavior depends on the browser and operating system |
| Windows | Windows x64 installer or a receiver built from source |
| Accounts | Google and GitHub accounts that provide a verified email address |
| Networks | Any network that allows the devices to establish a direct WebRTC connection |
| Images | JPEG and PNG clipboard images up to 16 MiB |
| Photo files | JPEG, PNG, HEIC and HEIF up to 16 MiB per file |

## Windows updates

Updating from v0.3.0 to v0.3.1 through **Update and restart** preserved the
account and PC registration without creating a duplicate. The next update
check reported that Copyrade was up to date.

## Confirmed setup

The complete authenticated text flow has been tested with an iPhone 13 Pro
running Safari on iOS 26.4.1 and the Electron receiver on Windows. This includes:

- Google and GitHub sign-in;
- Windows device enrollment, discovery, presence, restart, and revocation;
- automatic connection requests to a selected PC;
- text and URL delivery to the native Windows clipboard;
- delivery acknowledgement, disconnect, and explicit reconnect;
- opt-in auto-reconnect after returning to Safari, with manual Disconnect
  respected across app switches;
- acquisition and Windows clipboard delivery of Safari PNG/JPEG images and
  Photos-derived JPEG representations;
- byte-for-byte HEIC transfer from iPhone Files to a Windows file in the
  source build, verified against the original with SHA-256;
- Windows close-to-tray, restore, explicit quit, and second-launch behavior.
- Opt-in Windows launch-at-login registration, hidden startup after restart,
  removal, and single-instance behavior from a source build.

Earlier development tests also connected an iPhone and Windows PC across
different networks. Testing is continuing across more browsers, Windows
versions, and network configurations.

## Current limitations

- Safari requires a user action and may show its native **Paste** callout before
  sharing clipboard content with the web app.
- Backgrounding Safari can close the active connection. With **Auto connect**
  enabled and one Windows receiver online, Copyrade can retry when the page
  becomes active again. Tap the PC under **Devices** if a transfer is waiting or you
  previously chose **Disconnect**.
- There is no TURN relay yet, so restrictive firewalls or NAT configurations
  may prevent a direct connection.
- Safari may provide a transcoded JPEG when an image is copied from Photos, even
  when the original file was PNG or HEIF.
- Some Safari copy actions expose only text or the image URL rather than image
  bytes. Use the folder button beside **Paste** to select the image directly.
- For photo file transfer, use **Browse** to select a
  file from iPhone Files. Selecting from the photo library may supply a JPEG
  copy. Coverage for other photo formats and Android is in progress.

## Help and bug reports

If Copyrade does not work in a setup that should be supported, check the
[getting-started guide](getting-started.md) and the
[architecture notes](architecture.md). Please include the phone, browser,
Windows version, and general network type when
[opening an issue](https://github.com/abdullah-mi/Copyrade/issues/new), but do
not include clipboard contents, account credentials, device codes, or tokens.
