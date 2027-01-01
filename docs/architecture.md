# Copyrade architecture

This document separates the deployed design from planned work. The payload path
supports bounded `text/plain`, JPEG, and PNG clipboard representations. Image
delivery has passed an iPhone Safari-to-Windows test, with broader device
testing still in progress.

## Staging architecture

```mermaid
flowchart LR
    Phone[Mobile web app]
    Worker[Cloudflare Worker<br/>API and static assets]
    D1[(D1<br/>accounts and devices)]
    DO[Durable Object<br/>presence and signaling]
    PC[Windows Electron receiver]

    Phone <-->|session and device metadata| Worker
    PC <-->|device credential and metadata| Worker
    Worker <--> D1
    Phone <-->|authenticated WebSocket| DO
    PC <-->|authenticated WebSocket| DO
    Phone <-->|encrypted WebRTC DataChannel<br/>clipboard and photo file payloads| PC
```

Cloudflare is the control plane; WebRTC is the clipboard data plane:

- **Workers Static Assets** serves the React mobile build from the API origin.
- **Cloudflare Worker** handles account sessions, device enrollment, device
  authorization, ticket issuance, and API routing.
- **D1** stores account, linked identity, session, registered-device,
  revocation, and abuse-prevention records. Clipboard payloads are not stored.
- **Durable Objects** coordinate account-scoped device presence and transient
  WebRTC signaling over WebSockets. They do not carry clipboard payloads.
- **WebRTC DataChannel** carries text, chunked clipboard images, and selected
  photo files between the phone and Windows receiver.

The staging deployment is
[`copyrade-staging.abdullahijaz-m.workers.dev`](https://copyrade-staging.abdullahijaz-m.workers.dev).
It is an engineering environment, not a production availability commitment.

## Identity and account linking

Copyrade assigns one immutable internal user ID and attaches login providers to
that identity. Google and GitHub sign-in are deployed. A future verified
email/password method remains planned.

Providers may be linked automatically only when both return the exact same
verified email address. An absent, private, or unverified email requires an
explicit signed-in linking flow. Copyrade does not infer identity from provider
usernames or email aliases.

See [ADR 0002](decisions/0002-identity-linking.md).

## Windows device enrollment

The Electron receiver uses a browser-approved device flow:

1. Electron requests a ten-minute enrollment and opens the staging web app.
2. The signed-in user checks the visible code and device name, then approves it.
3. Electron exchanges a separate high-entropy code for a revocable credential.
4. The main process encrypts the credential with Electron `safeStorage` on
   Windows and never exposes it to the React renderer.
5. Electron validates the credential at startup and periodically; revocation
   removes the local credential and closes matching coordinator sockets.

The visible code, exchange code, and device token are stored as keyed hashes in
D1. Device names are display metadata, not proof of identity.

See [ADR 0003](decisions/0003-device-enrollment.md).

## Authenticated signaling

1. The signed-in mobile app selects an active device owned by the account.
2. The browser and Electron independently exchange their existing
   authentication for 60-second signaling tickets.
3. Each ticket is sent as a WebSocket subprotocol value rather than in the URL.
4. The Worker validates the ticket and routes both peers to the account's
   Durable Object.
5. The coordinator consumes each ticket nonce once, matches opposite roles for
   the same device ID, and relays bounded SDP and ICE messages.
6. Clipboard text or bounded image chunks travel over the resulting WebRTC
   DataChannel. A matching ACK is sent only after the native Windows clipboard
   write succeeds.

I have tested this flow from iPhone Safari to the Windows receiver through the
hosted service. More network configurations still need testing.

See [ADR 0004](decisions/0004-authenticated-signaling.md) and the
[text protocol](protocol.md).

## Receiver presence

An enrolled receiver maintains a separate account-scoped presence WebSocket.
The desktop sends a ping every ten seconds. Cloudflare answers with a plain
`pong` frame. The web app refreshes its device list on the same interval.
Both clients allow 15 seconds for a ticket and initial connection. On each
heartbeat they check for 25 seconds of silence and retry with a fresh ticket
after 1, 2, 4, 8, 16, then 30 seconds. Revocation stops retries.
Replacing the presence socket leaves an active WebRTC transfer running.
A new transfer connection requires a separate signaling ticket.

The Windows renderer keeps heartbeat timers active in the tray. The main
process skips requests for the full device list while the window is hidden
or minimized. Restoring focus refreshes the list on the Receive page.

If a PC goes offline during a connection attempt, the next device list
that shows it online clears the offline warning. With Auto connect enabled,
the visible web app can try again when exactly one PC is online. Manual
disconnect pauses automatic attempts, and unsent drafts block them.
Transient request or WebRTC failures allow up to three retries for the same
online PC after 2, 5 and 10 seconds. Connection ticket requests time out
after 10 seconds. Both authenticated peers abandon stalled negotiation after
15 seconds. Returning to the app wakes a delayed presence retry or replaces
a socket that has been silent for 25 seconds.

Browser observers receive only online device IDs and then refetch authorized
device metadata from the API. Presence messages do not carry clipboard data,
SDP, or ICE candidates. Electron also uses a single-instance lock so duplicate
receiver processes do not compete for one device.

A signed-in web app includes its display name, device category and a
temporary page ID with its ten-second refresh. The coordinator forwards
these fields to receivers on the same account. Each receiver shows up to
16 active browser pages and expires entries after 25–30 seconds of silence.
An online page can initiate a connection. A registered PC can also invite
one recently active page via its presence socket. The coordinator derives
the PC ID from that socket. Approval in the foreground browser starts the
usual authenticated connection flow. Invitations expire after 30 seconds.

See [ADR 0005](decisions/0005-persistent-device-presence.md).

## Desktop trust boundary

Electron runs its React renderer with Node.js integration disabled, context
isolation enabled, and Chromium sandboxing enabled. A narrow preload bridge
exposes typed operations. The main process checks the requesting frame and
validates clipboard text and image data before calling Electron's native
clipboard API.

The current device credential is stored under Electron's per-user `userData`
directory. It is protected with Windows DPAPI through `safeStorage`, but this
does not protect it from all malware running as the same Windows user.

## Development-only connection

`npm run dev:connection` uses a separate loopback Node signaling server and a
manually copied room code. It is unauthenticated, uses synthetic content, and is
retained only for isolated protocol development. It is not the staging
architecture described above. See the
[development connection record](connection-spike.md).

## Planned evolution

### Image clipboard transfer

JPEG and PNG representations up to 16 MiB are chunked, integrity-checked, and
assembled in memory. Success is acknowledged only after the native Windows
image clipboard write. Safari PNG/JPEG and Photos-derived JPEG representations
have reached the Windows clipboard; broader device testing remains in progress.

### Desktop lifecycle and distribution

The source-run receiver stays online when its window closes, restores from a
Windows tray icon, provides an explicit quit action, and preserves its
single-instance behavior. The window and tray use dedicated Copyrade icon
assets generated from the transparent mark artwork.

The primary distribution target remains an installed, per-user Windows
application packaged with Electron Forge. The current receiver resets stale
presence, signaling, and peer state after suspend/resume or a network
online/offline transition. An opt-in Windows login setting registers either the
installed executable or, during development, Electron plus the current app
path. Automatic starts use a dedicated argument and keep the window hidden in
the notification area. The unsigned Windows installer is available on GitHub Releases.
New wizard installs can download a verified installer after confirmation
and restart through Inno Setup. The new wizard handles legacy Squirrel removal during an interactive upgrade.

### Original files

Copyrade can save selected JPEG, PNG, HEIC, and HEIF files up to
16 MiB. Windows verifies the bytes, then places a file reference on the
clipboard by default. Users can choose Save As or automatic saves. Electron stores the
chosen folder in the local app profile. Downloads is the default.
The saved file preserves the bytes the browser supplied. See
[ADR 0006](decisions/0006-desktop-storage-and-distribution.md).

### Network reliability

No TURN relay is configured, so STUN-only connections can fail on restrictive
networks. The first cross-network test did not capture the selected ICE route. A
future encrypted TURN fallback could carry WebRTC traffic when direct
connections fail. A local-only mode would need local discovery, pairing,
and signaling so it can work without Cloudflare or public STUN servers.

### Planned sign-in and pairing options

Email and password would be another sign-in method for a Copyrade account.
Account-less pairing would need its own device verification and revocation
flow. Both approaches can reuse the transfer protocol after peers establish
a trusted channel.

## Architecture decisions

- [0001: Cloudflare control plane](decisions/0001-cloudflare-control-plane.md)
- [0002: Account identity and linking](decisions/0002-identity-linking.md)
- [0003: Browser-approved desktop enrollment](decisions/0003-device-enrollment.md)
- [0004: Account-scoped authenticated signaling](decisions/0004-authenticated-signaling.md)
- [0005: Persistent device presence](decisions/0005-persistent-device-presence.md)
- [0006: Desktop storage and distribution](decisions/0006-desktop-storage-and-distribution.md)
