import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RegistrationGate } from './registration-gate.js'

const device = { id: 'saved', platform: 'windows' as const, name: 'Renamed PC', createdAt: 1 }
const unexpected = async (): Promise<never> => assert.fail('Unexpected new approval')

test('reuse a verified registration after a rename', async () => {
  const gate = new RegistrationGate()
  const result = await gate.start(async () => ({ enrolled: true, device }), unexpected)
  assert.deepEqual(result, { ok: true, state: 'enrolled', device })
})

test('unverified or unreadable registrations do not create duplicates', async () => {
  const gate = new RegistrationGate()
  const offline = await gate.start(async () => ({ enrolled: true, device, warning: 'Offline' }), unexpected)
  assert.deepEqual(offline, { ok: false, error: 'Offline' })
  const unreadable = await gate.start(async () => ({ enrolled: false, error: 'Unreadable' }), unexpected)
  assert.deepEqual(unreadable, { ok: false, error: 'Unreadable' })
})

test('concurrent requests for an unregistered PC open a single approval', async t => {
  const gate = new RegistrationGate()
  const missing = async () => ({ enrolled: false as const })
  const request = t.mock.fn(async () => ({ ok: true, state: 'authorization_pending', intervalSeconds: 5 } as const))
  const first = gate.start(missing, request)
  assert.equal(gate.start(missing, request), first)
  await first
  assert.equal(request.mock.callCount(), 1)
  assert.equal(gate.active, null)
})
