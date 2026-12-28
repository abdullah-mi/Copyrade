import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createTextTransferMessage,
  decodeProtocolMessage,
  encodeProtocolMessage,
} from '@copyrade/protocol'
import {
  BinaryTransferReceiver,
  BinaryTransferSender,
  TextTransferSender,
  handleIncomingTextTransfer,
  type OutgoingTransferResult,
  type TransferClock,
} from './index.js'

const transferId = '123e4567-e89b-12d3-a456-426614174000'

function createClock() {
  const callbacks = new Map<number, () => void>()
  let nextHandle = 1
  const clock: TransferClock = {
    setTimeout(callback) {
      const handle = nextHandle++
      callbacks.set(handle, callback)
      return handle
    },
    clearTimeout(handle) {
      callbacks.delete(handle as number)
    },
  }
  return {
    clock,
    runAll() {
      for (const callback of [...callbacks.values()]) callback()
    },
    pendingCount() {
      return callbacks.size
    },
  }
}

describe('TextTransferSender', () => {
  it('completes only after a matching acknowledgement with the expected size', () => {
    const results: OutgoingTransferResult[] = []
    const sent: string[] = []
    const fakeClock = createClock()
    const sender = new TextTransferSender(
      (message) => sent.push(message),
      (result) => results.push(result),
      { createId: () => transferId, clock: fakeClock.clock },
    )

    const pending = sender.sendText('Copyrade')
    assert.equal(pending.byteLength, 8)
    assert.equal(sent.length, 1)
    assert.equal(results.length, 0)

    assert.equal(sender.handleMessage(encodeProtocolMessage({
      protocolVersion: 1,
      kind: 'CLIPBOARD_ACK',
      transferId: '00000000-0000-4000-8000-000000000000',
      byteLength: 8,
    })), false)
    assert.equal(results.length, 0)

    assert.equal(sender.handleMessage(encodeProtocolMessage({
      protocolVersion: 1,
      kind: 'CLIPBOARD_ACK',
      transferId,
      byteLength: 8,
    })), true)
    assert.deepEqual(results, [{ ok: true, transferId, byteLength: 8 }])
    assert.equal(fakeClock.pendingCount(), 0)
  })

  it('reports mismatched sizes, remote errors, timeouts, and disconnects', () => {
    const cases: Array<{
      trigger(sender: TextTransferSender, clock: ReturnType<typeof createClock>): void
      reason: string
    }> = [
      {
        trigger: (sender) => {
          sender.handleMessage(encodeProtocolMessage({
            protocolVersion: 1,
            kind: 'CLIPBOARD_ACK',
            transferId,
            byteLength: 7,
          }))
        },
        reason: 'acknowledgement_size_mismatch',
      },
      {
        trigger: (sender) => {
          sender.handleMessage(encodeProtocolMessage({
            protocolVersion: 1,
            kind: 'ERROR',
            transferId,
            code: 'CLIPBOARD_WRITE_FAILED',
            message: 'Synthetic failure.',
          }))
        },
        reason: 'remote_error',
      },
      { trigger: (_sender, clock) => clock.runAll(), reason: 'timeout' },
      { trigger: (sender) => sender.connectionClosed(), reason: 'connection_closed' },
    ]

    for (const testCase of cases) {
      const results: OutgoingTransferResult[] = []
      const fakeClock = createClock()
      const sender = new TextTransferSender(
        () => {},
        (result) => results.push(result),
        { createId: () => transferId, clock: fakeClock.clock },
      )
      sender.sendText('Copyrade')
      testCase.trigger(sender, fakeClock)
      assert.equal(results.length, 1)
      assert.equal(results[0]?.ok, false)
      if (!results[0]?.ok) assert.equal(results[0]?.reason, testCase.reason)
      assert.equal(fakeClock.pendingCount(), 0)
    }
  })

  it('cleans up after a send failure so a later transfer can start', () => {
    let shouldFail = true
    const sender = new TextTransferSender(
      () => {
        if (shouldFail) throw new Error('Synthetic send failure')
      },
      () => {},
      { createId: () => transferId, clock: createClock().clock },
    )

    assert.throws(() => sender.sendText('first'), /Synthetic send failure/)
    shouldFail = false
    assert.doesNotThrow(() => sender.sendText('second'))
    sender.dispose()
  })
})

describe('image transfer', () => {
  it('chunks, verifies, writes, and acknowledges an image', async () => {
    const outbound: string[] = []
    const acknowledgements: string[] = []
    const results: OutgoingTransferResult[] = []
    const bytes = Uint8Array.from({ length: 50_000 }, (_, index) => index % 251)
    const sender = new BinaryTransferSender(
      async (message) => { outbound.push(message) },
      (result) => results.push(result),
      { createId: () => transferId },
    )
    const receiver = new BinaryTransferReceiver({
      writeImage: async (mimeType, received) => {
        assert.equal(mimeType, 'image/png')
        assert.deepEqual(received, bytes)
        return { ok: true, byteLength: received.byteLength }
      },
      send: (message) => acknowledgements.push(message),
    })

    await sender.sendImage('image/png', bytes)
    assert.equal(outbound.length, 4)
    for (const message of outbound) assert.equal(await receiver.handleMessage(message), true)
    assert.equal(acknowledgements.length, 1)
    assert.equal(sender.handleMessage(acknowledgements[0]), true)
    assert.deepEqual(results, [{ ok: true, transferId, byteLength: bytes.byteLength }])
    sender.dispose()
    receiver.dispose()
  })

  it('rejects an incomplete image without writing it', async () => {
    const outbound: string[] = []
    const responses: string[] = []
    let writes = 0
    const sender = new BinaryTransferSender(
      async (message) => { outbound.push(message) },
      () => {},
      { createId: () => transferId },
    )
    const receiver = new BinaryTransferReceiver({
      writeImage: async () => {
        writes += 1
        return { ok: true, byteLength: 1 }
      },
      send: (message) => responses.push(message),
    })

    await sender.sendImage('image/jpeg', new Uint8Array(50_000).fill(1))
    await receiver.handleMessage(outbound[0])
    await receiver.handleMessage(outbound[1])
    await receiver.handleMessage(outbound.at(-1))
    assert.equal(writes, 0)
    assert.equal(responses.length, 1)
    const response = decodeProtocolMessage(responses[0])
    assert.equal(response.ok && response.message.kind === 'ERROR', true)
    sender.dispose()
    receiver.dispose()
  })
})

describe('photo file transfer', () => {
  it('preserves the file bytes and acknowledges only after Save As completes', { timeout: 5_000 }, async () => {
    const outbound: string[] = []
    const responses: string[] = []
    const results: OutgoingTransferResult[] = []
    const bytes = Uint8Array.from({ length: 1_100_000 }, (_, index) => index % 251)
    let notifyReady!: () => void
    const ready = new Promise<void>((resolve) => { notifyReady = resolve })
    let finishSave!: () => void
    const saved = new Promise<{ ok: true; byteLength: number }>((resolve) => {
      finishSave = () => resolve({ ok: true, byteLength: bytes.byteLength })
    })
    const sender = new BinaryTransferSender(
      async (message) => { outbound.push(message) },
      (result) => results.push(result),
      { createId: () => transferId },
    )
    const receiver = new BinaryTransferReceiver({
      writeImage: async () => assert.fail('A file must not change the clipboard.'),
      saveFile: async (filename, received) => {
        assert.equal(filename, 'photo.HEIC')
        assert.deepEqual(received, bytes)
        notifyReady()
        return saved
      },
      send: (message) => responses.push(message),
    })

    await sender.sendFile('photo.HEIC', bytes)
    for (const raw of outbound.slice(0, -1)) assert.equal(await receiver.handleMessage(raw), true)
    const completion = receiver.handleMessage(outbound.at(-1))
    await ready
    assert.equal(responses.length, 0)
    assert.equal(await receiver.handleMessage(outbound.at(-1)), true)
    finishSave()
    await completion
    assert.equal(responses.length, 1)
    assert.equal(sender.handleMessage(responses[0]), true)
    assert.deepEqual(results, [{ ok: true, transferId, byteLength: bytes.byteLength }])
  })

  it('rejects a corrupted file before making it available to save', async () => {
    const outbound: string[] = []
    const responses: string[] = []
    const sender = new BinaryTransferSender(
      async (message) => { outbound.push(message) },
      () => {},
      { createId: () => transferId },
    )
    const receiver = new BinaryTransferReceiver({
      writeImage: async () => assert.fail('A file must not change the clipboard.'),
      saveFile: async () => assert.fail('A corrupted file must not be saved.'),
      send: (message) => responses.push(message),
    })
    await sender.sendFile('photo.HEIC', Uint8Array.of(1, 2, 3))
    const [start, chunk, end] = outbound
    await receiver.handleMessage(start)
    await receiver.handleMessage(chunk!.replace('AQID', 'AAAA'))
    await receiver.handleMessage(end)
    assert.equal(responses.length, 1)
    const response = decodeProtocolMessage(responses[0])
    assert.equal(response.ok && response.message.kind, 'ERROR')
    sender.dispose()
    receiver.dispose()
  })
})

describe('handleIncomingTextTransfer', () => {
  it('sends an acknowledgement only after the clipboard write succeeds', async () => {
    const events: string[] = []
    const transfer = createTextTransferMessage(transferId, 'Copyrade')
    const result = await handleIncomingTextTransfer(
      encodeProtocolMessage(transfer),
      {
        onWriteStart: () => events.push('write-start'),
        writeText: async (text) => {
          events.push(`write:${text}`)
          return { ok: true, byteLength: 8 }
        },
        send: (raw) => {
          const decoded = decodeProtocolMessage(raw)
          assert.equal(decoded.ok, true)
          events.push('ack')
        },
      },
    )

    assert.deepEqual(events, ['write-start', 'write:Copyrade', 'ack'])
    assert.deepEqual(result, { ok: true, transferId, byteLength: 8 })
  })

  it('reports clipboard failures without sending an acknowledgement', async () => {
    const sent: string[] = []
    const transfer = createTextTransferMessage(transferId, 'Copyrade')
    const result = await handleIncomingTextTransfer(
      encodeProtocolMessage(transfer),
      {
        writeText: async () => ({
          ok: false,
          error: { code: 'WRITE_FAILED', message: 'Synthetic write failure.' },
        }),
        send: (raw) => sent.push(raw),
      },
    )

    assert.equal(result.ok, false)
    assert.equal(sent.length, 1)
    const response = decodeProtocolMessage(sent[0])
    assert.equal(response.ok, true)
    if (response.ok) assert.equal(response.message.kind, 'ERROR')
  })

  it('rejects invalid input before requesting a clipboard write', async () => {
    let writes = 0
    const sent: string[] = []
    const result = await handleIncomingTextTransfer('not JSON', {
      writeText: async () => {
        writes += 1
        return { ok: true, byteLength: 1 }
      },
      send: (raw) => sent.push(raw),
    })

    assert.equal(result.ok, false)
    assert.equal(writes, 0)
    assert.equal(sent.length, 1)
  })
})
