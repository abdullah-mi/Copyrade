# Copyrade mobile web client

This React/Vite app is Copyrade's phone-facing sender and browser account UI. The hosted app
supports Google and GitHub sign-in, PC approval, device management and
authenticated WebRTC transfers.

Signed-out visitors see the introduction at `/`. The web app opens at `/app`,
PC approval uses `/register`, and `/welcome` shows the demo without checking the current session.

## Sending to Windows

- **Paste** reads text, links or a JPEG or PNG image. Safari may ask you to
  confirm the paste. Some sites supply only a URL.
- While connected, typing sends text after a short pause or when you leave
  the field. A pending draft requires a manual connection.
- **Send photo file** (the folder button) sends the file supplied by the
  browser. Use Files on iPhone to avoid conversion by Photos.
- Text is limited to 1 MiB. Images and photo files are limited to 16 MiB each.
  The receiver confirms delivery after writing to the clipboard or saving
  the file. See the [transfer protocol](../../docs/protocol.md).

## Run locally

From the repository root:

```powershell
npm ci
npm run build:shared
npm run dev --workspace @copyrade/mobile
```

Localhost can exercise UI and clipboard acquisition. Phone access requires
HTTPS, and a complete connection also requires either the authenticated control
plane or the development signaling process. See the
[developer guide](../../docs/getting-started.md).
