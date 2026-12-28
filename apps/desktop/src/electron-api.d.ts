type ClipboardWriteResult =
  | { ok: true; byteLength: number }
  | {
      ok: false
      error: {
        code:
          | 'EMPTY_TEXT'
          | 'INVALID_PAYLOAD'
          | 'PAYLOAD_TOO_LARGE'
          | 'UNTRUSTED_SENDER'
          | 'WRITE_FAILED'
        message: string
      }
    }

interface CopyradeDesktopApi {
  files: {
    savePhoto(filename: string, bytes: Uint8Array): Promise<ClipboardWriteResult>
  }
  clipboard: {
    writeText(text: string): Promise<ClipboardWriteResult>
    writeImage(
      mimeType: 'image/png' | 'image/jpeg',
      bytes: Uint8Array,
    ): Promise<ClipboardWriteResult>
  }
  device: {
    getStatus(): Promise<DeviceEnrollmentStatus>
    startEnrollment(): Promise<DeviceEnrollmentResult>
    pollEnrollment(): Promise<DeviceEnrollmentResult>
    cancelEnrollment(): Promise<CancelEnrollmentResult>
    getSignalingTicket(): Promise<SignalingTicketResult>
    getPresenceTicket(): Promise<PresenceTicketResult>
  }
  system: {
    getLoginItemStatus(): Promise<LoginItemStatus>
    setLoginItem(enabled: boolean): Promise<LoginItemStatus>
    onPowerEvent(listener: (event: 'suspend' | 'resume') => void): () => void
  }
}

type LoginItemStatus = {
  supported: boolean
  enabled: boolean
  error?: string
}

type EnrolledDevice = {
  id: string
  name: string
  platform: 'windows'
  createdAt: number
}

type DeviceEnrollmentResult =
  | {
      ok: true
      state: 'authorization_pending'
      intervalSeconds: number
    }
  | {
      ok: true
      state: 'enrolled'
      device: EnrolledDevice
    }
  | { ok: false; error: string }

type CancelEnrollmentResult =
  | { ok: true; state: 'cancelled' }
  | Extract<DeviceEnrollmentResult, { ok: true; state: 'enrolled' }>

type DeviceEnrollmentStatus =
  | { enrolled: false; message?: string; error?: string }
  | {
      enrolled: true
      device: EnrolledDevice
      warning?: string
    }

type SignalingTicketResult =
  | { ok: true; ticket: string; signalingUrl: string; expiresAt: number }
  | { ok: false; error: string }

type PresenceTicketResult =
  | { ok: true; ticket: string; presenceUrl: string; expiresAt: number }
  | { ok: false; error: string }

declare global {
  interface Window {
    copyrade: CopyradeDesktopApi
  }
}

export {}
