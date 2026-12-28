import {
  FILE_CHUNK_BYTES,
  IMAGE_CHUNK_BYTES,
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
  PROTOCOL_VERSION,
  createImageTransferStartMessage,
  createTextTransferMessage,
  decodeProtocolMessage,
  encodeProtocolMessage,
  parseProtocolMessage,
  type ErrorMessage,
  type FileTransferStartMessage,
  type ImageMimeType,
  type ImageTransferStartMessage,
  type ProtocolErrorCode,
  type ProtocolMessage,
} from '@copyrade/protocol'

export { MAX_FILE_BYTES } from '@copyrade/protocol'

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function encodeBase64(bytes: Uint8Array): string {
  let result = ''
  for (let offset = 0; offset < bytes.length; offset += 3) {
    const first = bytes[offset]!
    const second = bytes[offset + 1]
    const third = bytes[offset + 2]
    result += BASE64_ALPHABET[first >> 2]
    result += BASE64_ALPHABET[((first & 3) << 4) | ((second ?? 0) >> 4)]
    result += second === undefined ? '=' : BASE64_ALPHABET[((second & 15) << 2) | ((third ?? 0) >> 6)]
    result += third === undefined ? '=' : BASE64_ALPHABET[third & 63]
  }
  return result
}

function decodeBase64(value: string): Uint8Array | null {
  if (value.length % 4 !== 0) return null
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0
  const result = new Uint8Array((value.length / 4) * 3 - padding)
  let output = 0
  for (let offset = 0; offset < value.length; offset += 4) {
    const values = [...value.slice(offset, offset + 4)].map((character) =>
      character === '=' ? 0 : BASE64_ALPHABET.indexOf(character),
    )
    if (values.some((item) => item < 0)) return null
    const combined = (values[0]! << 18) | (values[1]! << 12) | (values[2]! << 6) | values[3]!
    if (output < result.length) result[output++] = combined >> 16
    if (output < result.length) result[output++] = (combined >> 8) & 255
    if (output < result.length) result[output++] = combined & 255
  }
  return result
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes))
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('')
}

export type TransferFailureReason =
  | 'acknowledgement_size_mismatch'
  | 'connection_closed'
  | 'invalid_response'
  | 'remote_error'
  | 'timeout'

export type OutgoingTransferResult =
  | {
      ok: true
      transferId: string
      byteLength: number
    }
  | {
      ok: false
      transferId: string
      reason: TransferFailureReason
      remoteMessage?: string
    }

export type TransferClock = {
  setTimeout(callback: () => void, delayMs: number): unknown
  clearTimeout(handle: unknown): void
}

type PendingTransfer = {
  transferId: string
  byteLength: number
  timeout: unknown
}

const defaultClock: TransferClock = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export class TextTransferSender {
  private pending: PendingTransfer | null = null

  constructor(
    private readonly send: (message: string) => void,
    private readonly onResult: (result: OutgoingTransferResult) => void,
    private readonly options: {
      createId?: () => string
      timeoutMs?: number
      clock?: TransferClock
    } = {},
  ) {}

  sendText(text: string): { transferId: string; byteLength: number } {
    if (this.pending) throw new Error('A clipboard transfer is already in progress.')

    const transfer = createTextTransferMessage(
      this.options.createId?.() ?? crypto.randomUUID(),
      text,
    )
    const byteLength = transfer.payload.representations[0].byteLength
    const clock = this.options.clock ?? defaultClock
    const pending: PendingTransfer = {
      transferId: transfer.transferId,
      byteLength,
      timeout: clock.setTimeout(
        () => this.failIfPending(transfer.transferId, 'timeout'),
        this.options.timeoutMs ?? 10_000,
      ),
    }
    this.pending = pending

    try {
      this.send(encodeProtocolMessage(transfer))
    } catch (error) {
      clock.clearTimeout(pending.timeout)
      this.pending = null
      throw error
    }

    return { transferId: transfer.transferId, byteLength }
  }

  handleMessage(raw: unknown): boolean {
    const pending = this.pending
    if (!pending) return false

    const decoded = decodeProtocolMessage(raw)
    if (!decoded.ok) {
      this.finish({
        ok: false,
        transferId: pending.transferId,
        reason: 'invalid_response',
      })
      return true
    }

    const message = decoded.message
    if (message.kind === 'CLIPBOARD_ACK') {
      if (message.transferId !== pending.transferId) return false
      if (message.byteLength !== pending.byteLength) {
        this.finish({
          ok: false,
          transferId: pending.transferId,
          reason: 'acknowledgement_size_mismatch',
        })
      } else {
        this.finish({
          ok: true,
          transferId: pending.transferId,
          byteLength: message.byteLength,
        })
      }
      return true
    }

    if (
      message.kind === 'ERROR' &&
      (message.transferId === undefined || message.transferId === pending.transferId)
    ) {
      this.finish({
        ok: false,
        transferId: pending.transferId,
        reason: 'remote_error',
        remoteMessage: message.message,
      })
      return true
    }

    return false
  }

  connectionClosed(): void {
    this.failIfPending(this.pending?.transferId, 'connection_closed')
  }

  dispose(): void {
    const pending = this.pending
    if (!pending) return
    ;(this.options.clock ?? defaultClock).clearTimeout(pending.timeout)
    this.pending = null
  }

  private failIfPending(
    transferId: string | undefined,
    reason: TransferFailureReason,
  ): void {
    if (!this.pending || this.pending.transferId !== transferId) return
    this.finish({ ok: false, transferId: this.pending.transferId, reason })
  }

  private finish(result: OutgoingTransferResult): void {
    const pending = this.pending
    if (!pending) return
    ;(this.options.clock ?? defaultClock).clearTimeout(pending.timeout)
    this.pending = null
    this.onResult(result)
  }
}

export class BinaryTransferSender {
  private pending: (PendingTransfer & { ack: 'CLIPBOARD_ACK' | 'FILE_ACK' }) | null = null

  constructor(
    private readonly send: (message: string) => Promise<void>,
    private readonly onResult: (result: OutgoingTransferResult) => void,
    private readonly options: {
      createId?: () => string
      timeoutMs?: number
      clock?: TransferClock
    } = {},
  ) {}

  async sendImage(mimeType: ImageMimeType, bytes: Uint8Array): Promise<{ transferId: string; byteLength: number }> {
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new RangeError('Clipboard images must contain 1 byte to 16 MiB.')
    }
    return this.sendBinary(bytes, IMAGE_CHUNK_BYTES, 'CLIPBOARD_ACK', (id, digest) =>
      createImageTransferStartMessage(id, mimeType, bytes.byteLength, digest))
  }

  async sendFile(filename: string, bytes: Uint8Array): Promise<{ transferId: string; byteLength: number }> {
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE_BYTES) {
      throw new RangeError('Choose a file between 1 byte and 16 MiB.')
    }
    return this.sendBinary(bytes, FILE_CHUNK_BYTES, 'FILE_ACK', (transferId, digest) => {
      const start: FileTransferStartMessage = {
        protocolVersion: PROTOCOL_VERSION,
        kind: 'FILE_TRANSFER_START',
        transferId,
        filename,
        byteLength: bytes.byteLength,
        chunkCount: Math.ceil(bytes.byteLength / FILE_CHUNK_BYTES),
        sha256: digest,
      }
      if (!parseProtocolMessage(start).ok) throw new Error('The file name is invalid.')
      return start
    })
  }

  private async sendBinary(
    bytes: Uint8Array,
    chunkSize: number,
    ack: 'CLIPBOARD_ACK' | 'FILE_ACK',
    makeStart: (id: string, digest: string) => ImageTransferStartMessage | FileTransferStartMessage,
  ): Promise<{ transferId: string; byteLength: number }> {
    if (this.pending) throw new Error('A transfer is already in progress.')
    const transferId = this.options.createId?.() ?? crypto.randomUUID()
    const clock = this.options.clock ?? defaultClock
    const pending = {
      transferId,
      ack,
      byteLength: bytes.byteLength,
      timeout: clock.setTimeout(
        () => this.failIfPending(transferId, 'timeout'),
        this.options.timeoutMs ?? (ack === 'FILE_ACK' ? 180_000 : 30_000),
      ),
    }
    this.pending = pending

    try {
      const start = makeStart(transferId, await sha256(bytes))
      if (this.pending !== pending) return { transferId, byteLength: bytes.byteLength }
      await this.send(encodeProtocolMessage(start))
      for (let index = 0; index < start.chunkCount; index += 1) {
        if (this.pending !== pending) return { transferId, byteLength: bytes.byteLength }
        const chunk = bytes.subarray(index * chunkSize, (index + 1) * chunkSize)
        await this.send(encodeProtocolMessage({
          protocolVersion: PROTOCOL_VERSION,
          kind: 'IMAGE_TRANSFER_CHUNK',
          transferId,
          index,
          data: encodeBase64(chunk),
        }))
      }
      if (this.pending === pending) {
        await this.send(encodeProtocolMessage({ protocolVersion: PROTOCOL_VERSION, kind: 'IMAGE_TRANSFER_END', transferId }))
      }
      return { transferId, byteLength: bytes.byteLength }
    } catch (error) {
      if (this.pending !== pending) return { transferId, byteLength: bytes.byteLength }
      this.dispose()
      throw error
    }
  }

  handleMessage(raw: unknown): boolean {
    const pending = this.pending
    if (!pending) return false
    const decoded = decodeProtocolMessage(raw)
    if (!decoded.ok) {
      this.finish({ ok: false, transferId: pending.transferId, reason: 'invalid_response' })
      return true
    }
    const message = decoded.message
    if ((message.kind === 'CLIPBOARD_ACK' || message.kind === 'FILE_ACK') &&
        message.kind === pending.ack && message.transferId === pending.transferId) {
      this.finish(message.byteLength === pending.byteLength
        ? { ok: true, transferId: pending.transferId, byteLength: message.byteLength }
        : { ok: false, transferId: pending.transferId, reason: 'acknowledgement_size_mismatch' })
      return true
    }
    if (message.kind === 'ERROR' && (message.transferId === undefined || message.transferId === pending.transferId)) {
      this.finish({
        ok: false,
        transferId: pending.transferId,
        reason: 'remote_error',
        remoteMessage: message.message,
      })
      return true
    }
    return false
  }

  connectionClosed(): void {
    this.failIfPending(this.pending?.transferId, 'connection_closed')
  }

  dispose(): void {
    if (!this.pending) return
    ;(this.options.clock ?? defaultClock).clearTimeout(this.pending.timeout)
    this.pending = null
  }

  private failIfPending(transferId: string | undefined, reason: TransferFailureReason): void {
    if (!this.pending || this.pending.transferId !== transferId) return
    this.finish({ ok: false, transferId: this.pending.transferId, reason })
  }

  private finish(result: OutgoingTransferResult): void {
    if (!this.pending) return
    ;(this.options.clock ?? defaultClock).clearTimeout(this.pending.timeout)
    this.pending = null
    this.onResult(result)
  }
}

export type ClipboardWriteResult =
  | { ok: true; byteLength: number }
  | { ok: false; error: { code: string; message: string } }

export type IncomingTransferResult =
  | { ok: true; transferId: string; byteLength: number }
  | {
      ok: false
      reason: 'invalid_message' | 'clipboard_write_failed' | 'response_failed'
      message: string
    }

type IncomingTransferHandlers = {
  writeText(text: string): Promise<ClipboardWriteResult>
  send(message: string): void
  onWriteStart?(): void
}

function sendMessage(
  message: ProtocolMessage,
  send: (serialized: string) => void,
): boolean {
  try {
    send(encodeProtocolMessage(message))
    return true
  } catch {
    return false
  }
}

function sendError(
  handlers: { send(message: string): void },
  code: ProtocolErrorCode,
  message: string,
  transferId?: string,
): boolean {
  const error: ErrorMessage = {
    protocolVersion: 1,
    kind: 'ERROR',
    transferId,
    code,
    message,
  }
  return sendMessage(error, handlers.send)
}

export async function handleIncomingTextTransfer(
  raw: unknown,
  handlers: IncomingTransferHandlers,
): Promise<IncomingTransferResult> {
  const decoded = decodeProtocolMessage(raw)
  if (!decoded.ok || decoded.message.kind !== 'CLIPBOARD_TRANSFER') {
    const message = 'Windows rejected an invalid transfer message.'
    sendError(handlers, 'INVALID_MESSAGE', message)
    return { ok: false, reason: 'invalid_message', message }
  }

  const transfer = decoded.message
  const representation = transfer.payload.representations[0]
  handlers.onWriteStart?.()

  let result: ClipboardWriteResult
  try {
    result = await handlers.writeText(representation.text)
  } catch {
    const message = 'Windows could not update its clipboard.'
    sendError(handlers, 'CLIPBOARD_WRITE_FAILED', message, transfer.transferId)
    return { ok: false, reason: 'clipboard_write_failed', message }
  }

  if (!result.ok) {
    const code: ProtocolErrorCode = result.error.code === 'PAYLOAD_TOO_LARGE'
      ? 'PAYLOAD_TOO_LARGE'
      : 'CLIPBOARD_WRITE_FAILED'
    sendError(
      handlers,
      code,
      'Windows could not update its clipboard.',
      transfer.transferId,
    )
    return {
      ok: false,
      reason: 'clipboard_write_failed',
      message: result.error.message,
    }
  }

  if (result.byteLength !== representation.byteLength) {
    const message = 'Windows reported an unexpected clipboard size.'
    sendError(handlers, 'CLIPBOARD_WRITE_FAILED', message, transfer.transferId)
    return { ok: false, reason: 'clipboard_write_failed', message }
  }

  const sent = sendMessage(
    {
      protocolVersion: 1,
      kind: 'CLIPBOARD_ACK',
      transferId: transfer.transferId,
      byteLength: result.byteLength,
    },
    handlers.send,
  )
  if (!sent) {
    return {
      ok: false,
      reason: 'response_failed',
      message: 'Windows updated the clipboard, but confirmation could not be sent.',
    }
  }

  return {
    ok: true,
    transferId: transfer.transferId,
    byteLength: result.byteLength,
  }
}

type IncomingBinaryHandlers = {
  writeImage(mimeType: ImageMimeType, bytes: Uint8Array): Promise<ClipboardWriteResult>
  saveFile?(filename: string, bytes: Uint8Array, signal: AbortSignal): Promise<ClipboardWriteResult>
  send(message: string): void
  onWriteStart?(): void
  onWriteComplete?(): void
}

type IncomingBinary = {
  start: ImageTransferStartMessage | FileTransferStartMessage
  bytes: Uint8Array
  nextIndex: number
  receivedBytes: number
  completing: boolean
  abort: AbortController
  timeout: unknown
}

export class BinaryTransferReceiver {
  private incoming: IncomingBinary | null = null

  constructor(
    private readonly handlers: IncomingBinaryHandlers,
    private readonly options: { timeoutMs?: number; clock?: TransferClock } = {},
  ) {}

  async handleMessage(raw: unknown): Promise<boolean> {
    const decoded = decodeProtocolMessage(raw)
    if (!decoded.ok) return false
    const message = decoded.message

    if (message.kind === 'IMAGE_TRANSFER_START' || message.kind === 'FILE_TRANSFER_START') {
      if (this.incoming || (message.kind === 'FILE_TRANSFER_START' && !this.handlers.saveFile)) {
        sendError(this.handlers, 'TRANSFER_FAILED', 'Windows cannot receive this transfer right now.', message.transferId)
        return true
      }
      const clock = this.options.clock ?? defaultClock
      this.incoming = {
        start: message,
        bytes: new Uint8Array(message.byteLength),
        nextIndex: 0,
        receivedBytes: 0,
        completing: false,
        abort: new AbortController(),
        timeout: clock.setTimeout(() => {
          if (this.incoming?.start === message) this.reject('The transfer expired.', message.transferId)
        }, this.options.timeoutMs ?? (message.kind === 'FILE_TRANSFER_START' ? 180_000 : 30_000)),
      }
      return true
    }

    const incoming = this.incoming
    if (message.kind !== 'IMAGE_TRANSFER_CHUNK' && message.kind !== 'IMAGE_TRANSFER_END') return false
    if (!incoming || message.transferId !== incoming.start.transferId || incoming.completing) return true
    const { start } = incoming
    const isFile = start.kind === 'FILE_TRANSFER_START'

    if (message.kind === 'IMAGE_TRANSFER_CHUNK') {
      const bytes = decodeBase64(message.data)
      const chunkSize = isFile ? FILE_CHUNK_BYTES : IMAGE_CHUNK_BYTES
      const expectedLength = Math.min(chunkSize, start.byteLength - incoming.receivedBytes)
      if (
        !bytes ||
        message.index !== incoming.nextIndex ||
        message.index >= start.chunkCount ||
        bytes.byteLength !== expectedLength
      ) {
        this.reject('Windows rejected an invalid transfer chunk.', start.transferId)
        return true
      }
      incoming.bytes.set(bytes, incoming.receivedBytes)
      incoming.receivedBytes += bytes.byteLength
      incoming.nextIndex += 1
      return true
    }

    if (incoming.nextIndex !== start.chunkCount || incoming.receivedBytes !== start.byteLength) {
      this.reject('The transfer was incomplete.', start.transferId)
      return true
    }

    incoming.completing = true
    const digest = await sha256(incoming.bytes).catch(() => null)
    if (this.incoming !== incoming) return true
    if (digest !== start.sha256) {
      this.reject('The transfer failed its integrity check.', start.transferId)
      return true
    }

    if (!isFile) this.handlers.onWriteStart?.()
    const result = await Promise.resolve().then(() => isFile
      ? this.handlers.saveFile?.(start.filename, incoming.bytes, incoming.abort.signal)
      : this.handlers.writeImage(start.mimeType, incoming.bytes)).catch(() => null)
    if (this.incoming !== incoming) return true
    if (!result?.ok || result.byteLength !== start.byteLength) {
      const error = isFile
        ? (!result?.ok && result?.error.message || 'Windows could not save the file.')
        : 'Windows could not update its clipboard.'
      this.reject(error, start.transferId, isFile ? 'TRANSFER_FAILED' : 'CLIPBOARD_WRITE_FAILED')
      return true
    }
    const { transferId, byteLength } = start
    this.clear()
    sendMessage({
      protocolVersion: PROTOCOL_VERSION,
      kind: isFile ? 'FILE_ACK' : 'CLIPBOARD_ACK',
      transferId,
      byteLength,
    }, this.handlers.send)
    if (!isFile) this.handlers.onWriteComplete?.()
    return true
  }

  connectionClosed(): void {
    this.clear()
  }

  dispose(): void {
    this.clear()
  }

  private reject(message: string, transferId: string, code: ProtocolErrorCode = 'TRANSFER_FAILED'): void {
    this.clear()
    sendError(this.handlers, code, message, transferId)
  }

  private clear(): void {
    const incoming = this.incoming
    this.incoming = null
    if (!incoming) return
    ;(this.options.clock ?? defaultClock).clearTimeout(incoming.timeout)
    incoming.abort.abort()
  }
}
