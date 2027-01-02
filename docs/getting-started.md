# Getting started with Copyrade

## Windows desktop app

### Install and connect

1. Open the [latest Windows x64 release](https://github.com/abdullah-mi/Copyrade/releases/latest).
   Under **Assets**, download the file ending in `.Setup.exe`. The optional checksum is in
   `SHA256SUMS.txt` or, on older releases, the file ending in `.sha256`. Windows may warn about the unsigned installer.
2. Run setup from your Windows account. Choose an empty installation folder
   and choose whether to add a desktop shortcut and start Copyrade with Windows.
3. Open Copyrade from Start and choose **Register this PC**. Sign in with Google
   or GitHub, check the PC name and choose **Approve device**. When you see
   **PC registered**, you can close the tab.
4. Open the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev) on
   your phone with the same account. Tap your PC under **Devices**.

### Send your first item

| On your phone | On Windows |
| --- | --- |
| Tap **Paste** and confirm the browser prompt, or type and pause | Press `Ctrl+V` in a text editor |
| Copy a JPEG or PNG image and tap **Paste** | Paste into an app that accepts images, such as Paint |
| Tap the folder beside **Paste** and select a photo file | By default, paste into a folder in File Explorer |

A copied file stays available for up to an hour, until another file replaces
it or until Copyrade quits. Use **Save as** for a permanent copy. On iPhone,
export the original to Files first if you want to preserve the file format.

### Update or repair

In **Settings**, find **Updates** and choose **Check for updates**. In v0.3.1,
choose **Update and restart** when a newer version is available. If you see
**Review update**, open the dialog first. Installation requires confirmation.

- **Manual upgrade**. Quit Copyrade from the tray and run the latest installer
  from the same Windows account. Choose **Upgrade** to keep the installation
  folder. From RC2 onward, upgrades keep your existing startup and desktop
  shortcut choices. For v0.2.0 or earlier, setup asks before removing the legacy app.
- **Repair**. Run the same installer version again and choose **Repair** to
  restore missing program files.
- **Move the app**. Uninstall it before choosing another installation folder.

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
access, even if you’ve already uninstalled the app.

Starting with 1.0.0-rc.2, **Keep my sign-in and settings on this PC** is
selected by default during removal. Clear it to delete the local credential
and preferences. This leaves saved photos and the online account intact.
Remove the device in the web app to revoke its registration.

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

- The [transfer protocol](protocol.md) supports text up to 1 MiB and
  clipboard images or photo files up to 16 MiB each.
- Clipboard data is encrypted in transit by WebRTC, but the staging control
  plane still handles account, device, presence, and transient signaling data.
- Initial cross-network evidence includes a test where Tailscale was enabled
  and the selected ICE route was not recorded. Do not infer general traversal
  reliability from that result.
- Record device, OS/browser, network, and observed connection state when adding
  evidence to [`compatibility.md`](compatibility.md). Never record clipboard
  contents, authorization codes, tokens, SDP, or ICE candidates.
