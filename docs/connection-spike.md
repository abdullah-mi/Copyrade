# Early WebRTC connection tests

The original prototype paired a phone and PC with a temporary room code.
The local signaling server kept room membership in memory and relayed SDP
and ICE messages. It did not authenticate either device.

The current apps use [account-based registration](getting-started.md#install-and-connect).
The room-code interface described in these test results is no longer available.

## Verified result

On September 22, 2026, the diagnostic reached `DataChannel: connected` between
iPhone Safari and Windows Electron on separate networks with Tailscale enabled.
The first connection exposed a signaling validation bug involving a nullable ICE
`usernameFragment`. After that validation was fixed, the connection remained
stable.

Later tests confirmed:

- disconnect and reconnect from either device;
- a 15-second timeout for unmatched room codes, followed by recovery with the
  correct code;
- bounded text delivery through the DataChannel and Electron's validated IPC
  boundary;
- a success acknowledgement only after Windows updated its native clipboard;
- restoration of the development room code from per-tab session storage after a
  reload, while requiring a new WebRTC connection.

This verifies the development diagnostic and text-transfer path. It does not
establish reliable traversal across every network because the test used
Tailscale and no TURN relay is configured.
