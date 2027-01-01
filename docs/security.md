# Security and privacy boundaries

Copyrade handles clipboard content and account credentials. Its security model
therefore separates the Cloudflare control plane, the WebRTC payload path, and
the privileged Windows clipboard boundary. This document identifies what is
implemented, what is planned, and what remains outside the current guarantees.

## Current data boundary

The staging control plane stores the data required to operate accounts and
registered devices:

- internal user IDs, profile fields, verified email addresses, and provider IDs;
- protected OAuth credentials and server-side browser sessions;
- registered-device names, public IDs, timestamps, and revocation state;
- keyed hashes of device credentials and short-lived authorization codes;
- minimal rate-limit and operational metadata.

Clipboard text and images are not stored in D1 or added to a cloud history.
Transient SDP and ICE messages pass through an account-scoped Durable Object to
establish WebRTC, but are not persisted by the application. The codebase does
not implement clipboard-content analytics or logging.

The Worker disables automatic invocation logs and redacts query strings from
request URLs in Workers Logs and traces. Errors and explicit log messages can
still be recorded. Query redaction does not sanitize custom messages.

## Implemented controls

### Web app and sign-in

The web app blocks embedding in frames and loads scripts from its own origin.
Pages and authentication redirects omit the referrer so enrollment and OAuth
URLs stay out of subsequent Referer headers. Authentication responses use
`Cache-Control: no-store` to keep session data out of HTTP caches.

### Identity and sessions

- Google and GitHub identities converge automatically only when both providers
  return the exact same verified email address.
- Missing, private, or unverified provider email does not trigger automatic
  linking. Usernames and guessed email aliases are not identity evidence.
- OAuth access, refresh, and ID tokens are encrypted before D1 storage and are
  not exposed to the browser after server exchange.
- Browser sessions use secure, HTTP-only cookies backed by D1 session records.
  An unexpired session gets a new 30-day lifetime when used at least one day
  after its last refresh. Sign-out revokes the server-side session.
- Authentication and enrollment endpoints use D1-backed rate limits rather
  than process-local counters.

### Device enrollment and revocation

- Enrollment expires after ten minutes and requires an authenticated,
  same-origin browser approval.
- The short visible code and high-entropy desktop exchange code are different
  secrets. The exchange is single-use.
- D1 stores keyed hashes of enrollment codes and device tokens, using a secret
  separate from the account-session secret.
- Electron keeps the device token in its main process and encrypts it on disk
  with `safeStorage` (Windows DPAPI). The renderer receives device metadata and
  short-lived tickets, not the credential.
- A desktop device credential can read its account's name, email, linked
  provider names, and device list. It can rename or revoke only its own device.
  Provider linking and browser-session management require browser sign-in.
- Removing a device marks it revoked. The coordinator closes matching sockets,
  while Electron's periodic credential check provides a fallback and removes
  the local encrypted credential after a `401` response.

### Signaling and presence

- The browser may request a signaling ticket only for an active device owned by
  its signed-in account. Electron authenticates with its protected credential.
- Signaling and presence tickets expire after 60 seconds, are HMAC-authenticated
  with a dedicated secret, and are passed as WebSocket subprotocol values
  instead of URL parameters.
- Each signaling nonce is consumed once. The account-scoped coordinator pairs
  only opposite roles naming the same registered device.
- The coordinator accepts bounded signaling messages and relays only validated
  SDP and ICE data. Application code does not write these values to D1 or logs.
- A connection request includes a browser platform and optional display name.
  The browser saves the name locally. The coordinator forwards the label to
  the receiver for display only. Authorization uses the signed-in session.
- Presence is a separate channel. Browser observers receive online device IDs
  and must use the account-gated API to obtain device metadata.
  While the web app is open, its display name, device category and a
  per-page ID are visible to registered PCs on that account. These values
  identify the invitation target only. A PC invitation cannot initiate
  clipboard access. The browser requires approval and requests fresh
  signaling credentials through the normal account and device checks.

### Clipboard and Electron boundary

- Version 1 accepts non-empty `text/plain` up to 1 MiB and JPEG/PNG image
  representations up to 16 MiB, with strict framing and size validation.
- The Electron renderer has Node.js integration disabled, context isolation
  enabled, and Chromium sandboxing enabled.
- The preload bridge exposes narrow clipboard and device operations rather than
  general Electron IPC. The main process checks the sending frame and validates
  text or image type, size, and encoded signature before calling the native
  clipboard API.
- The sender receives a success ACK only after the native Windows clipboard
  write completes with the expected byte length. Failures do not echo content.
- Image chunks are assembled in memory, checked against their declared byte
  length and SHA-256 digest, and released after completion, failure, timeout, or
  disconnect. Clipboard image content is not persisted or logged.

Focused tests cover protocol validation, transfer/ACK ordering, enrollment,
ticket validation, account coordination, and key API boundaries. Manual device
and network checks are tracked in [`compatibility.md`](compatibility.md).

## Photo file delivery

Photo files travel over the DataChannel. The receiver checks the byte count
and SHA-256 before delivery. For clipboard delivery, Windows needs a file
path. Copyrade keeps one photo up to 16 MiB under the app's user data
directory for up to an hour, replacing it on the next file copy. Cleanup
runs on quit and again at startup in case the process stopped unexpectedly.
Save As and automatic saves create permanent copies. The desktop app stores
the selected folder path locally in its user data directory. Copyrade never
opens received files automatically. Optional text and image previews are
off by default. With previews enabled, Copyrade keeps the latest text in
memory for copying. The latest image or photo file stays in memory for
Save as even with previews disabled. A new transfer or signing out clears
the previous receipt.

When loading account details, the Worker requests display names from
the linked providers through Better Auth. If needed, it looks up a public
GitHub username by numeric ID. Only display labels reach the PC. Unlinking requires confirmation
in a signed-in browser. Desktop update checks contact GitHub's public
release API without account credentials. Automatic checks are opt-in.

## Planned controls

Larger files and PDF support will need separate storage quotas and cleanup.

### Distribution and operations

- Sign public Windows builds and verify installer, update, reset, and uninstall
  behavior on a clean machine.
- Define bounded metadata-only diagnostic logs before adding persistent logging.
- Evaluate TURN privacy/cost, direct-only behavior, and application-layer device
  keys before making stronger claims about a malicious control plane.

## Known limitations and trust boundaries

- The staging service learns account, device, presence, IP/network, and
  signaling metadata needed to operate the connection. WebRTC encryption does
  not hide the fact that communication occurred.
- WebRTC DataChannel content is encrypted in transit, but the current design
  trusts the authenticated clients and control plane during signaling. It does
  not yet add separately verified application-layer device keys.
- No TURN relay is configured. Direct ICE connectivity may fail on restrictive
  networks. Some early testing used Tailscale, and the selected route was not
  recorded.
- Windows DPAPI helps isolate the device credential from other OS users; it does
  not guarantee protection from malicious software running as the same user.
- Safari requires user interaction for clipboard reads, can transcode Photos
  assets, and may suspend or close the WebRTC connection in the background.
- The local room-code connection is unauthenticated. Its public HTTPS tunnel and
  shared code are development tools, not durable device authorization.
- There is no signed installer or production release. Running from source
  inherits the security of the local Node/npm environment and installed
  dependencies.
- Revoking a device stops future authorized connections; it cannot erase
  content already written to that device's operating-system clipboard.

Security-sensitive bugs should not include tokens, account identifiers,
clipboard contents, authorization codes, SDP, or ICE candidates in public issue
reports. A private vulnerability-reporting channel has not yet been published.

## Windows device identity

Copyrade uses an account-scoped registration ID and a protected credential.
An upgrade or reinstall that retains the Windows profile can reuse the same
registration. If the credential is missing or revoked, a new registration
requires browser approval. A matching name never grants access or triggers
automatic removal. Copyrade does not need a hardware fingerprint.

The backend records the latest authenticated activity for each PC at most
once every 15 minutes. This timestamp helps identify old registrations.
Online status comes from the live connection.

## Windows updates

Only the Electron main process selects an installer. It checks the latest stable
release in the Copyrade GitHub repository, matches the versioned asset name,
and checks the download size and SHA-256 digest before launching setup.
The installer is unsigned. GitHub hosts both the executable and its digest,
so verification detects download corruption but cannot protect against a
compromised release account. Automatic checks never authorize installation.
