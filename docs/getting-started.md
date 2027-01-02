# Getting started with Copyrade

## Windows desktop app

### Install and connect

1. Download the **Windows x64 installer** from the [latest release](https://github.com/abdullah-mi/Copyrade/releases/latest). Under **Assets**, choose the file ending in `.Setup.exe`.
2. Run setup. Choose an installation folder, a desktop shortcut and whether to start Copyrade with Windows.
3. Select **Register this PC**. Sign in with Google or GitHub, check the PC name and select **Approve device**. Close the tab when you see **PC registered**.
4. Open the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev/app) on your phone. Sign in to the same account and tap your PC under **Devices**.

> [!NOTE]
> Windows may show a publisher warning because the installer is unsigned. The checksum file is optional.

### Send your first item

Try a link. Copy it on your phone, tap **Paste** in Copyrade and confirm any browser prompt. When you see **Sent**, open a Windows text editor and choose **Paste** or press `Ctrl+V`.

| To send | On your phone | On Windows |
| --- | --- | --- |
| A quick note | Type and pause | Paste into any text field |
| An image | Copy it and tap **Paste** | Paste into Paint or Word |
| A photo file | Tap the folder beside **Paste** | Paste into File Explorer |

**Keep the original format.** The iPhone Photos picker may convert a photo to JPEG. Export the original to Files first. In Copyrade, tap the folder beside **Paste**, choose **Browse** and select the exported file.

**Keep a permanent copy.** Choose **Save as** or set an automatic save folder in **Settings** under **Transfers**. A temporary file stays available for up to an hour, until another file replaces it or until Copyrade quits.

### Desktop settings

- **Rename your PC** with the pencil next to its name on **Receive**. Edit your profile name separately under **Account**.
- **Connect from your PC** by selecting an online browser under **Devices**. Keep the web app open on your phone to accept the invitation.
- **Check an older registration** by holding the PC under **Devices** on your phone. Compare the last activity or registration date before removing a duplicate.

### Update or repair

In **Settings**, select **Check for updates**. If an update is available, choose **Update and restart**. Open **Review update** first if you see it.

| Task | Steps |
| --- | --- |
| Upgrade manually | Quit Copyrade from the tray and run the latest installer from the same Windows account. Choose **Upgrade**. |
| Repair missing files | Run the installer for the installed version and choose **Repair**. |
| Change installation folder | Uninstall Copyrade, then install it in an empty folder. |

### Uninstall or remove a PC

Quit Copyrade from the tray. In Windows Settings, open **Apps** and then **Installed apps**. Find Copyrade and choose **Uninstall**.

- **Reinstalling later?** Leave **Keep my sign-in and settings on this PC** checked if offered. This option is available from 1.0.0-rc.2.
- **Starting fresh?** Clear that checkbox to remove local sign-in and preferences. Saved photos stay on your PC.
- **Retiring the PC?** Hold its name under **Devices** in the [web app](https://copyrade-staging.abdullahijaz-m.workers.dev) and choose **Remove device** to revoke access. This works even after uninstalling.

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

The source build connects to the hosted service by default. Quit the installed app from the tray before starting a development build.

```powershell
git clone https://github.com/abdullah-mi/Copyrade.git
Set-Location Copyrade
npm ci
npm run build:shared
npm start --workspace @copyrade/desktop
```

Follow [Install and connect](#install-and-connect) from step 3. Source builds can use a separate profile and may need their own registration.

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
