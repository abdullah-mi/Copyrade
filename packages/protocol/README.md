# Copyrade protocol

This package defines and validates the messages sent over Copyrade’s WebRTC DataChannel.

- Text and links travel in a single `CLIPBOARD_TRANSFER` message.
- Clipboard images and photo files use a start message, ordered chunks and an end message.
- The receiver returns `CLIPBOARD_ACK` for text and images or `FILE_ACK` for photo files after successful delivery.

The parser rejects malformed messages without including clipboard contents in errors. The control plane authorizes connections separately.

See the [protocol reference](../../docs/protocol.md) for message formats, limits and error codes.
