# Copyrade transfer coordination

This package coordinates text, image and photo file transfers over a WebRTC DataChannel.

The sender tracks one transfer at a time and matches acknowledgements by ID and byte count. For images and files, it also splits the bytes into chunks and limits how much data it queues.

The receiver checks chunk order, byte length and SHA-256 before handing the data to the desktop app. It acknowledges delivery after the clipboard write or file save succeeds.

See the [protocol reference](../../docs/protocol.md) for the wire format.
