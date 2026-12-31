import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AccountCoordinator,
  browserPresence,
  isPresenceFresh,
  isValidSignal,
  shouldNotifyPeerOnClose,
} from './account-coordinator.js'

describe('authenticated signaling validation', () => {
  it('accepts bounded SDP and browser candidates', () => {
    assert.equal(
      isValidSignal({ type: 'offer', data: { type: 'offer', sdp: 'synthetic' } }),
      true,
    )
    assert.equal(
      isValidSignal({
        type: 'candidate',
        data: {
          candidate: 'candidate:1 1 udp 1 192.0.2.1 1234 typ host',
          sdpMid: '0',
          sdpMLineIndex: 0,
          usernameFragment: null,
        },
      }),
      true,
    )
  })

  it('rejects payloads, extra fields, and oversized SDP', () => {
    assert.equal(isValidSignal({ type: 'offer', data: { text: 'clipboard' } }), false)
    assert.equal(
      isValidSignal({
        type: 'answer',
        data: { type: 'answer', sdp: 'synthetic' },
        accountId: 'leak',
      }),
      false,
    )
    assert.equal(
      isValidSignal({ type: 'offer', data: { type: 'offer', sdp: 'x'.repeat(12_001) } }),
      false,
    )
  })
})

describe('signaling socket replacement', () => {
  it('does not disconnect the new peer when a stale socket is replaced', () => {
    assert.equal(shouldNotifyPeerOnClose(4001), false)
    assert.equal(shouldNotifyPeerOnClose(1000), true)
    assert.equal(shouldNotifyPeerOnClose(1011), true)
  })
})

describe('browser presence', () => {
  const senderId = '01234567-89ab-4cde-abcd-0123456789ab'
  it('relays only the display fields to PCs', () => {
    const input = { type: 'refresh', senderId, name: ' Phone\n', computer: false, extra: 'ignored' }
    assert.deepEqual(browserPresence(JSON.stringify(input)), {
      type: 'browser', senderId, name: 'Phone', computer: false,
    })
  })

  it('ignores legacy refreshes, malformed data and oversized names', () => {
    assert.equal(browserPresence('refresh'), null)
    assert.equal(browserPresence('{}'), null)
    assert.equal(browserPresence(JSON.stringify({ type: 'refresh', senderId, computer: true, name: 'x'.repeat(513) })), null)
  })
})

describe('desktop connection invitations', () => {
  const senderId = '01234567-89ab-4cde-abcd-0123456789ab'
  function endpoint(initial: object) {
    let attachment = initial
    const messages: { type: string; deviceId?: string }[] = []
    const socket = {
      deserializeAttachment: () => attachment,
      serializeAttachment: (value: object) => { attachment = value },
      send: (data: string) => messages.push(JSON.parse(data)),
      close: () => messages.push({ type: 'closed' }),
    } as unknown as WebSocket
    return { socket, messages }
  }

  function setup(lastSeen = Date.now()) {
    const pc = endpoint({ kind: 'presence', deviceId: 'pc', connectedAt: Date.now() })
    const target = endpoint({ kind: 'observer', senderId, lastSeen })
    const other = endpoint({ kind: 'observer', senderId: 'other', lastSeen })
    const state = {
      getWebSockets: () => [pc.socket, target.socket, other.socket],
      getWebSocketAutoResponseTimestamp: () => null,
    }
    const coordinator = Object.assign(Object.create(AccountCoordinator.prototype), { state }) as AccountCoordinator
    return { coordinator, pc, target, other }
  }

  it('targets a single browser and accepts a decline only from that browser', () => {
    const { coordinator, pc, target, other } = setup()
    coordinator.webSocketMessage(pc.socket, 'invite:' + senderId)
    assert.equal(target.messages[0].type, 'invite')
    assert.equal(target.messages[0].deviceId, 'pc')
    assert.equal(other.messages.length, 0)
    coordinator.webSocketMessage(other.socket, 'decline:pc')
    assert.equal(pc.messages.length, 0)
    coordinator.webSocketMessage(target.socket, 'decline:pc')
    coordinator.webSocketMessage(target.socket, 'decline:pc')
    assert.deepEqual(pc.messages, [{ type: 'declined', senderId }])
  })

  it('does not contact stale browser tabs', () => {
    const { coordinator, pc, target } = setup(Date.now() - 30_000)
    coordinator.webSocketMessage(pc.socket, 'invite:' + senderId)
    assert.equal(target.messages.length, 0)
    assert.equal(pc.messages[0].type, 'unavailable')
  })
})

describe('desktop presence freshness', () => {
  const now = 100_000

  it('allows a new socket time to send its first heartbeat', () => {
    assert.equal(isPresenceFresh(null, now - 24_999, now), true)
    assert.equal(isPresenceFresh(null, now - 25_001, now), false)
  })

  it('uses the latest heartbeat instead of the socket creation time', () => {
    assert.equal(isPresenceFresh(new Date(now - 24_999), 0, now), true)
    assert.equal(isPresenceFresh(new Date(now - 25_001), now, now), false)
  })
})
