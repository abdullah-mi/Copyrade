import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { test } from 'node:test'
import { githubUsername, routeDeviceApiRequest, type DeviceApiEnvironment } from './device-api.js'
import { DeviceEnrollmentService } from './device-enrollment.js'
import { D1DeviceRepository } from './device-repository.js'

test('GitHub profile lookup only displays the linked account and tolerates outages', async () => {
  const request = async () => Response.json({ id: 12, login: 'example-user' })
  assert.equal(await githubUsername('12', request), 'example-user')
  assert.equal(await githubUsername('13', request), undefined)
  assert.equal(await githubUsername('12', async () => { throw new Error('Offline') }), undefined)
})

test('a device session reads its account and manages only its own registration', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const file of ['0001_auth_core.sql', '0002_device_enrollment.sql']) {
    db.exec(readFileSync(new URL('../migrations/' + file, import.meta.url), 'utf8'))
  }

  const addUser = db.prepare(
    'INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, 0, 0)',
  )
  addUser.run('alex', 'Alex', 'alex@example.test')
  addUser.run('casey', 'Casey', 'casey@example.test')
  db.exec(`
    INSERT INTO account (id, accountId, userId, providerId, accessToken, createdAt, updatedAt)
    VALUES ('a1', 'p1', 'alex', 'github', 'fixture-oauth-token', 0, 0),
           ('a2', 'p2', 'casey', 'google', NULL, 0, 0);
  `)

  function prepare(query: string) {
    const statement = db.prepare(query)
    return {
      bind(...parameters: SQLInputValue[]) {
        return {
          first: async () => statement.get(...parameters) ?? null,
          all: async () => ({ results: statement.all(...parameters) }),
          run: async () => ({ meta: { changes: statement.run(...parameters).changes } }),
        }
      },
    }
  }
  const database = {
    prepare,
    batch: async (statements: { run(): Promise<unknown> }[]) => {
      const results = []
      for (const statement of statements) results.push(await statement.run())
      return results
    },
  } as unknown as D1Database

  const origin = 'https://copyrade.example.test'
  const secret = 'test-device-secret-for-session-api-test'
  const service = new DeviceEnrollmentService(new D1DeviceRepository(database), secret)

  async function enroll(user: string, deviceName: string) {
    const start = await service.start({
      deviceName, platform: 'windows', sourceIp: user, verificationOrigin: origin,
    })
    assert.ok(start.ok)
    assert.ok((await service.approve(start.userCode, user)).ok)
    const result = await service.exchange(start.deviceCode)
    assert.ok(result.ok)
    return result
  }

  const { device, token } = await enroll('alex', 'Alex PC')
  const { device: otherPC } = await enroll('alex', 'Alex PC')
  assert.notEqual(device.id, otherPC.id)
  const { device: unrelatedPC } = await enroll('casey', 'Private PC')
  const revoked: Array<{ account: string; id: string | null }> = []
  const environment = {
    DB: database,
    BETTER_AUTH_URL: origin,
    DEVICE_CREDENTIAL_SECRET: secret,
    ACCOUNT_COORDINATOR: {
      getByName(account: string) {
        return {
          async fetch(request: Request) {
            if (new URL(request.url).pathname === '/online-devices') {
              return Response.json({ deviceIds: [otherPC.id] })
            }
            revoked.push({ account, id: request.headers.get('x-copyrade-device-id') })
            return new Response(null, { status: 204 })
          },
        }
      },
    },
  } as unknown as DeviceApiEnvironment

  async function request(path: string, authorization: string | null, options: RequestInit = {}) {
    const headers = new Headers(options.headers)
    if (authorization) headers.set('authorization', 'Bearer ' + authorization)
    const response = await routeDeviceApiRequest(new Request(origin + path, { ...options, headers }), environment)
    assert.ok(response)
    return response
  }

  const sessionPath = '/api/device-session'
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    assert.equal((await request(sessionPath, null, { method })).status, 401)
  }
  assert.equal((await request(sessionPath + '/account', null)).status, 401)
  let time = Date.now()
  const activity = new DeviceEnrollmentService(new D1DeviceRepository(database), secret, () => time)
  await activity.authenticateDevice(token)
  const lastSeen = async () => (await activity.findOwnedDevice('alex', device.id))?.lastSeenAt
  assert.equal(await lastSeen(), time)
  time += 60_000
  await activity.authenticateDevice(token)
  assert.equal(await lastSeen(), time - 60_000)
  time += 14 * 60_000
  await activity.authenticateDevice(token)
  assert.equal(await lastSeen(), time)
  const profile = await request(sessionPath + '/account', token)
  assert.equal(profile.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await profile.json(), { name: 'Alex', email: 'alex@example.test', providers: ['github'] })
  assert.equal((await request(sessionPath + '/account', token, { method: 'DELETE' })).status, 405)

  const listed = await (await request(sessionPath + '?include=devices', token)).json()
  assert.deepEqual(listed, {
    device,
    devices: [{ ...otherPC, online: true, lastSeenAt: null }],
  })

  const renamed = await request(sessionPath, token, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: ' Alex Work PC ', id: unrelatedPC.id }),
  })
  assert.equal(renamed.status, 200)
  assert.deepEqual(await renamed.json(), { name: 'Alex Work PC' })
  assert.equal((await service.findOwnedDevice('alex', device.id))?.name, 'Alex Work PC')
  assert.equal((await service.findOwnedDevice('casey', unrelatedPC.id))?.name, 'Private PC')

  const removed = await request(sessionPath, token, { method: 'DELETE' })
  assert.equal(removed.status, 204)
  assert.deepEqual(revoked, [{ account: 'alex', id: device.id }])
  assert.equal((await request(sessionPath + '/account', token)).status, 401)
  assert.ok(await service.findOwnedDevice('alex', otherPC.id))
  assert.ok(await service.findOwnedDevice('casey', unrelatedPC.id))
})
