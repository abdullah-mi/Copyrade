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
    getFolder(): Promise<string>
    chooseFolder(): Promise<string | null>
    savePhoto(filename: string, bytes: Uint8Array, mode: 'clipboard' | 'download' | 'ask'): Promise<ClipboardWriteResult>
  }
  clipboard: {
    writeText(text: string): Promise<ClipboardWriteResult>
    writeImage(
      mimeType: 'image/png' | 'image/jpeg',
      bytes: Uint8Array,
    ): Promise<ClipboardWriteResult>
  }
  device: {
    getStatus(includeDevices: boolean): Promise<DeviceEnrollmentStatus>
    getAccount(): Promise<{ ok: true; account: DesktopAccountSummary } | DeviceActionFailure>
    rename(name: string): Promise<{ ok: true; name: string } | DeviceActionFailure>
    signOut(): Promise<{ ok: true } | DeviceActionFailure>
    startEnrollment(): Promise<DeviceEnrollmentResult>
    pollEnrollment(): Promise<DeviceEnrollmentResult>
    cancelEnrollment(): Promise<CancelEnrollmentResult>
    getSignalingTicket(): Promise<SignalingTicketResult>
    getPresenceTicket(): Promise<PresenceTicketResult>
  }
  system: {
    setWindowAppearance(appearance: 'light' | 'dark'): Promise<void>
    installUpdate(): Promise<'failed' | 'started' | 'cancelled'>
    checkUpdates(): Promise<{ message: string; available: boolean; canInstall?: boolean }>
    openLink(link: 'edit-name' | 'unlink-google' | 'unlink-github' | 'account' | 'github' | 'installer' | 'releases' | 'privacy'): Promise<boolean>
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
      devices?: RegisteredPC[]
    }

type SignalingTicketResult =
  | { ok: true; ticket: string; signalingUrl: string; expiresAt: number }
  | { ok: false; error: string }

type PresenceTicketResult =
  | { ok: true; ticket: string; presenceUrl: string; expiresAt: number }
  | { ok: false; error: string }

export type RegisteredPC = EnrolledDevice & { online: boolean }
type DesktopAccountSummary = { name: string; email: string; providers: string[]; githubLogin?: string; googleName?: string }
type DeviceActionFailure = { ok: false; error: string }

declare global {
  interface Window {
    copyrade: CopyradeDesktopApi
  }
}

export {}
