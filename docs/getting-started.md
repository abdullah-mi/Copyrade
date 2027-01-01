# Getting started with Copyrade

## Windows desktop app

### Install or update

Download the Windows x64 Setup.exe from
[GitHub Releases](https://github.com/abdullah-mi/Copyrade/releases). Run it,
open Copyrade from Start, and choose **Register this PC**. Sign in and approve
the PC in your browser. The installer is unsigned, so Windows may show
a publisher warning.

In **Settings ? Updates**, choose **Check for updates**. With **Check for updates on startup**
enabled, Copyrade checks once shortly after launch, including when Windows
starts it in the tray. If offline, use the manual check later. A dot on Settings
indicates a new release. Select **Review update** to see the version and choose
whether to install it.

- **Upgrading from v0.2.0 or earlier**. Run the new installer from the same
  Windows account and choose **Upgrade**. Setup removes the older installation
  before copying the new files. The original v0.3.0 installer requires manual
  removal of the old version.
- **New setup wizard**. Choose an empty installation folder and optionally create
  a desktop shortcut or start Copyrade with Windows. Run the same version again to repair missing program files.
  A newer installer upgrades the existing folder. To move the app, uninstall it
  first. Quit Copyrade before running setup manually.
- **Update and restart**. Confirm the prompt to download the installer and
  restart Copyrade. If the update fails, use **View releases** to install manually.
  Source builds offer a browser download instead.

### Desktop settings

- In **Account**, click the pencil to edit your Copyrade name in the browser.
  Return to Copyrade to see the change. For the PC name, use the pencil under
  **Receive → This PC**.
- Under **Settings → Transfers**, choose whether to copy a received file,
  ask where to save it, or save automatically. **Default save location**
  sets the folder for automatic saves and the starting folder for Save As.
- To connect from Windows, open the web app on your phone and accept the
  invitation from your PC. The phone appears while its browser is active.

### Uninstall or remove a PC

Quit Copyrade from the tray, then go to **Settings → Apps → Installed apps**
and uninstall **Copyrade**. Uninstall removes the app and its launch-at-sign-in
entry. Windows can retain local app data, and your PC may still appear in
your Copyrade account.

If you’re retiring the PC, open the
[Copyrade web app](https://copyrade-staging.abdullahijaz-m.workers.dev) and
press and hold that PC under **Devices**, then select **Remove device**. This revokes
its access, even if you’ve already uninstalled the app.

### Reset the desktop app

1. Press and hold the PC under **Devices** in the web app and select **Remove device**.
2. Quit Copyrade from the Windows tray. In File Explorer, open `%APPDATA%`
   and rename the `Copyrade` folder to `Copyrade.backup` if it exists. This
   sets aside the old local settings and encrypted device credential.
3. Open Copyrade from Start and choose **Register this PC** again. Once the
   new registration works, you can delete the backup folder.

## Build from source

### Requirements

- Windows for the Electron receiver;
- Git;
- [Node.js 24 or later](https://nodejs.org/en/download), including npm (the
  repository currently records Node `>=24.0.0`);
- npm 11.19.0, as recorded by the root `packageManager` field;
- an HTTPS origin for Clipboard API testing on a physical iPhone.

Run every command below from the repository root unless stated otherwise.

### Hosted account flow

This is the closest available path to the intended product experience. It uses
the hosted Cloudflare control plane, Google or GitHub sign-in, an account-bound
device credential, registered-device presence, and authenticated signaling.

```powershell
git clone https://github.com/abdullah-mi/Copyrade.git
Set-Location Copyrade
npm ci
npm run build:shared
npm start --workspace @copyrade/desktop
```

The desktop app defaults to the hosted control plane. To enroll it:

1. In Copyrade, select **Register this PC** on **Receive**. The app uses the Windows
   computer name.
2. In the browser, sign in if prompted and select **Approve device**.
3. When the browser shows **PC registered**, close the tab and return to Copyrade.
   If another PC has the same name, review its registration date. You can keep
   both or remove an old offline entry once the new PC is online. Removing a
   registration revokes that PC's access. Choose **Review other offline PCs**
   if the computer was renamed. Long-press an offline PC in Devices to see its
   approximate last activity or registration date.
4. On the phone, open
   [the web app](https://copyrade-staging.abdullahijaz-m.workers.dev), sign
   in to the same Copyrade account, and select the online PC.
5. Connect, paste or type synthetic text, and confirm it can be pasted into a
   Windows application.

Safari requires a user action to read clipboard content and may display its
native **Paste** callout. Backgrounding Safari can close the WebRTC connection;
request a new connection after returning to the page.

## Local unauthenticated connection diagnostic

The local diagnostic starts the in-memory signaling server, Vite mobile client,
and Electron together:

```powershell
npm ci
npm run dev:connection
```

This builds all shared workspaces automatically. It uses a manually copied
32-character room code instead of accounts or registered devices. It is for
protocol development only and must use synthetic data.

A physical iPhone needs HTTPS. The tested temporary-tunnel flow is:

1. Start a tunnel to Vite in a separate terminal:

   ```powershell
   npx wrangler tunnel quick-start http://127.0.0.1:5173
   ```

2. Copy only the generated hostname, without `https://`, into the Vite
   allowlist variable and start the development connection from the repository
   root:

   ```powershell
   $env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS="example.trycloudflare.com"
   npm run dev:connection
   ```

3. Open the HTTPS tunnel URL on the phone, choose **Listen for mobile** in
   Electron, enter the displayed code on the phone, and connect.

Do not set `server.allowedHosts` to `true`. The tunnel URL is public, ICE uses
STUN without a TURN fallback, and some networks will not establish a connection.
See the full [development connection record](connection-spike.md).

## Local authenticated control plane

Local account testing requires OAuth applications and private development
secrets. Copy the template without committing the result:

```powershell
Copy-Item apps/control/.dev.vars.example apps/control/.dev.vars
npm run db:migrate:local --workspace @copyrade/control
npm run dev:control
```

Replace every placeholder in `.dev.vars` with local-only values and configure
the OAuth callback URLs for the local origin before testing sign-in. The
checked-in Wrangler configuration references staging resources, while commands
without `--remote` use Wrangler's separate local D1 state. See
[`apps/control/README.md`](../apps/control/README.md) for migrations, secrets,
deployment ordering, and callback details.

To point Electron at the local Worker rather than staging:

```powershell
$env:COPYRADE_CONTROL_URL = "http://127.0.0.1:8788"
npm start --workspace @copyrade/desktop
```

## Useful workspace commands

| Task | Command |
| --- | --- |
| Build shared packages | `npm run build:shared` |
| Run mobile Vite client | `npm run dev --workspace @copyrade/mobile` |
| Run Electron receiver | `npm start --workspace @copyrade/desktop` |
| Run local signaling server | `npm run dev --workspace @copyrade/signal` |
| Run local Worker and mobile client | `npm run dev:control` |
| Validate the repository | `npm run check` |

`npm ci` installs dependencies but does not create the shared workspace `dist`
files. Run `npm run build:shared` before starting an individual app after a
fresh checkout; the combined scripts do this where needed.

## Testing boundaries

- The implemented transfer protocol accepts one `text/plain` payload of at
  most 1 MiB. Image acquisition exists in the browser, but image delivery to
  Windows is not implemented.
- Clipboard data is encrypted in transit by WebRTC, but the staging control
  plane still handles account, device, presence, and transient signaling data.
- Initial cross-network evidence includes a test where Tailscale was enabled
  and the selected ICE route was not recorded. Do not infer general traversal
  reliability from that result.
- Record device, OS/browser, network, and observed connection state when adding
  evidence to [`compatibility.md`](compatibility.md). Never record clipboard
  contents, authorization codes, tokens, SDP, or ICE candidates.
