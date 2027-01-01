import type { AuthEnvironment } from './auth-config.js'
import { createAuth } from './auth-config.js'
import { DeviceEnrollmentService } from './device-enrollment.js'
import { D1DeviceRepository } from './device-repository.js'

export type DeviceApiEnvironment = AuthEnvironment & {
  ACCOUNT_COORDINATOR: DurableObjectNamespace
  DEVICE_CREDENTIAL_SECRET: string
}

const JSON_HEADERS = {
  'cache-control': 'no-store',
  'content-type': 'application/json; charset=utf-8',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

export async function githubUsername(id: string | undefined, request = fetch) {
  if (!id || !/^\d{1,16}$/.test(id)) return
  try {
    const result = await request('https://api.github.com/user/' + id, {
      headers: { 'User-Agent': 'Copyrade', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(2500),
      redirect: 'error',
    })
    if (!result.ok) return
    const profile = await result.json() as { id: number; login: string }
    if (String(profile.id) === id && typeof profile.login === 'string' && /^[\w-]{1,64}$/.test(profile.login)) {
      return profile.login
    }
  } catch {
    return undefined
  }
}

async function providerLabel(env: AuthEnvironment, userId: string, account?: {
  id: string; providerId: string; accountId: string
}) {
  if (!account) return
  try {
    const info = await createAuth(env).api.accountInfo({ query: { userId, accountId: account.id } })
    if (info.account.id !== account.id || info.account.providerId !== account.providerId) return
    const data = info.data as Record<string, unknown>
    const label = account.providerId === 'github' ? data.login : info.user.name
    if (typeof label === 'string' && label.trim()) return label.trim().slice(0, 100)
  } catch {
    // Expired provider grants should not block the rest of the account view.
  }
  if (account.providerId === 'github') return githubUsername(account.accountId)
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().startsWith('application/json')) return null
  const declaredLength = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declaredLength) && declaredLength > 4096) return null
  try {
    const text = await request.text()
    if (text.length > 4096) return null
    const value: unknown = JSON.parse(text)
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function hasTrustedOrigin(request: Request, expectedOrigin: string): boolean {
  return request.headers.get('origin') === expectedOrigin
}

async function getUserId(request: Request, env: AuthEnvironment): Promise<string | null> {
  const session = await createAuth(env).api.getSession({ headers: request.headers })
  return session?.user.id ?? null
}

function errorResponse(error: string, status: number): Response {
  return jsonResponse({ error }, status)
}

async function listDevices(env: DeviceApiEnvironment, service: DeviceEnrollmentService, userId: string) {
  const devices = await service.list(userId)
  let onlineDeviceIds = new Set<string>()
  try {
    const response = await env.ACCOUNT_COORDINATOR.getByName(userId)
      .fetch(new Request('https://account-coordinator/online-devices'))
    if (response.ok) {
      const { deviceIds } = await response.json<{ deviceIds: string[] }>()
      onlineDeviceIds = new Set(deviceIds)
    }
  } catch {
    // Device registration remains available when presence is unavailable.
  }
  return devices.map((device) => ({ ...device, online: onlineDeviceIds.has(device.id) }))
}

async function closeRevokedDevice(env: DeviceApiEnvironment, userId: string, deviceId: string) {
  try {
    await env.ACCOUNT_COORDINATOR.getByName(userId).fetch(new Request('https://account-coordinator/revoke', {
      method: 'POST',
      headers: { 'x-copyrade-device-id': deviceId },
    }))
  } catch {
    // Database revocation remains authoritative if the sockets cannot be closed.
  }
}

async function routeDeviceSession(
  request: Request,
  url: URL,
  env: DeviceApiEnvironment,
  service: DeviceEnrollmentService,
): Promise<Response> {
  const authorization = request.headers.get('authorization') ?? ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : null
  const device = await service.authenticateDevice(token)
  if (!device) return errorResponse('INVALID_DEVICE_CREDENTIAL', 401)
  const { id, name, platform, createdAt, userId } = device

  if (url.pathname === '/api/device-session/account') {
    if (request.method !== 'GET') return errorResponse('METHOD_NOT_ALLOWED', 405)
    const [profile, accounts] = await Promise.all([
      env.DB.prepare('SELECT name, email FROM "user" WHERE id = ?')
        .bind(userId).first<{ name: string; email: string }>(),
      env.DB.prepare('SELECT id, providerId, accountId FROM "account" WHERE userId = ? ORDER BY providerId')
        .bind(userId).all<{ id: string; providerId: string; accountId: string }>(),
    ])
    if (!profile) return errorResponse('NOT_FOUND', 404)
    const [githubLogin, googleName] = await Promise.all(['github', 'google'].map((provider) =>
      providerLabel(env, userId, accounts.results.find((row) => row.providerId === provider)),
    ))
    return jsonResponse({
      name: profile.name,
      email: profile.email,
      providers: [...new Set(accounts.results.map(({ providerId }) => providerId))],
      githubLogin,
      googleName,
    })
  }

  if (request.method === 'GET') {
    const registration = { device: { id, name, platform, createdAt } }
    if (url.searchParams.get('include') !== 'devices') return jsonResponse(registration)
    const devices = await listDevices(env, service, userId)
    return jsonResponse({ ...registration, devices: devices.filter((entry) => entry.id !== id) })
  }

  if (request.method === 'PATCH') {
    const body = await readJson(request)
    if (!body) return errorResponse('INVALID_REQUEST', 400)
    const result = await service.rename(userId, id, body.name)
    if (!result.ok) return errorResponse(result.error, result.error === 'NOT_FOUND' ? 404 : 400)
    return jsonResponse({ name: result.name })
  }

  if (request.method === 'DELETE') {
    await service.revoke(userId, id)
    await closeRevokedDevice(env, userId, id)
    return new Response(null, { status: 204 })
  }

  return errorResponse('METHOD_NOT_ALLOWED', 405)
}

export async function routeDeviceApiRequest(
  request: Request,
  env: DeviceApiEnvironment,
): Promise<Response | null> {
  const url = new URL(request.url)
  if (
    !url.pathname.startsWith('/api/device-enrollments') &&
    !url.pathname.startsWith('/api/devices') &&
    url.pathname !== '/api/device-session' &&
    url.pathname !== '/api/device-session/account'
  ) {
    return null
  }

  const origin = new URL(env.BETTER_AUTH_URL).origin
  if (!env.DEVICE_CREDENTIAL_SECRET || env.DEVICE_CREDENTIAL_SECRET.length < 32) {
    return errorResponse('SERVICE_UNAVAILABLE', 503)
  }
  const service = new DeviceEnrollmentService(
    new D1DeviceRepository(env.DB),
    env.DEVICE_CREDENTIAL_SECRET,
  )

  if (url.pathname === '/api/device-enrollments' && request.method === 'POST') {
    const body = await readJson(request)
    if (!body) return errorResponse('INVALID_REQUEST', 400)
    const result = await service.start({
      deviceName: body.deviceName,
      platform: body.platform,
      sourceIp: request.headers.get('cf-connecting-ip') ?? 'local-development',
      verificationOrigin: origin,
    })
    if (!result.ok) {
      return errorResponse(result.error, result.error === 'RATE_LIMITED' ? 429 : 400)
    }
    return jsonResponse(result, 201)
  }

  if (url.pathname === '/api/device-enrollments/token' && request.method === 'POST') {
    const body = await readJson(request)
    if (!body) return errorResponse('INVALID_REQUEST', 400)
    const result = await service.exchange(body.deviceCode)
    if (!result.ok) {
      return errorResponse(
        result.error,
        result.error === 'AUTHORIZATION_PENDING' ? 202 : 400,
      )
    }
    return jsonResponse(result)
  }

  if (url.pathname === '/api/device-session' || url.pathname === '/api/device-session/account') {
    return routeDeviceSession(request, url, env, service)
  }

  const userId = await getUserId(request, env)
  if (!userId) return errorResponse('UNAUTHORIZED', 401)

  if (url.pathname === '/api/device-enrollments' && request.method === 'GET') {
    const result = await service.inspect(url.searchParams.get('code') ?? '', userId)
    return result.ok ? jsonResponse(result) : errorResponse(result.error, 404)
  }

  if (url.pathname === '/api/device-enrollments/approve' && request.method === 'POST') {
    if (!hasTrustedOrigin(request, origin)) return errorResponse('INVALID_ORIGIN', 403)
    const body = await readJson(request)
    if (!body || typeof body.userCode !== 'string') {
      return errorResponse('INVALID_REQUEST', 400)
    }
    const result = await service.approve(body.userCode, userId)
    if (!result.ok) {
      return errorResponse(
        result.error,
        result.error === 'ALREADY_APPROVED' ? 409 : 404,
      )
    }
    return jsonResponse(result)
  }

  if (url.pathname === '/api/devices' && request.method === 'GET') {
    return jsonResponse({ devices: await listDevices(env, service, userId) })
  }

  const deviceMatch = url.pathname.match(/^\/api\/devices\/([0-9a-f-]{36})$/i)
  if (deviceMatch && request.method === 'PATCH') {
    if (!hasTrustedOrigin(request, origin)) return errorResponse('INVALID_ORIGIN', 403)
    const body = await readJson(request)
    if (!body) return errorResponse('INVALID_REQUEST', 400)
    const result = await service.rename(userId, deviceMatch[1], body.name)
    if (!result.ok) return errorResponse(result.error, result.error === 'NOT_FOUND' ? 404 : 400)
    return jsonResponse({ name: result.name })
  }

  if (deviceMatch && request.method === 'DELETE') {
    if (!hasTrustedOrigin(request, origin)) return errorResponse('INVALID_ORIGIN', 403)
    const revoked = await service.revoke(userId, deviceMatch[1])
    if (!revoked) return errorResponse('NOT_FOUND', 404)
    await closeRevokedDevice(env, userId, deviceMatch[1])
    return new Response(null, { status: 204 })
  }

  return errorResponse('METHOD_NOT_ALLOWED', 405)
}
