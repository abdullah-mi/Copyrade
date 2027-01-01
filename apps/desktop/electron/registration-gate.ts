import type { DeviceEnrollmentResult, DeviceEnrollmentStatus } from './device-enrollment.js'

export class RegistrationGate {
  active: Promise<DeviceEnrollmentResult> | null = null

  start(status: () => Promise<DeviceEnrollmentStatus>, request: () => Promise<DeviceEnrollmentResult>) {
    if (this.active) return this.active
    this.active = status().then((saved): DeviceEnrollmentResult | Promise<DeviceEnrollmentResult> => {
      if (saved.enrolled) {
        if (saved.warning) return { ok: false, error: saved.warning }
        return { ok: true, state: 'enrolled', device: saved.device }
      }
      if ('error' in saved) return { ok: false, error: saved.error }
      return request()
    }).finally(() => { this.active = null })
    return this.active
  }
}
