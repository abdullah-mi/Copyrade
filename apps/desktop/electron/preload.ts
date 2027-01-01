import { contextBridge, ipcRenderer } from 'electron'

const CLIPBOARD_WRITE_CHANNEL = 'clipboard:write-text'
const CLIPBOARD_WRITE_IMAGE_CHANNEL = 'clipboard:write-image'
const FILE_SAVE_CHANNEL = 'file:save-photo'
const DEVICE_STATUS_CHANNEL = 'device:status'
const DEVICE_ACCOUNT_CHANNEL = 'device:account'
const DEVICE_RENAME_CHANNEL = 'device:rename'
const DEVICE_SIGN_OUT_CHANNEL = 'device:sign-out'
const DEVICE_ENROLL_START_CHANNEL = 'device:enroll-start'
const DEVICE_ENROLL_POLL_CHANNEL = 'device:enroll-poll'
const DEVICE_ENROLL_CANCEL_CHANNEL = 'device:enroll-cancel'
const DEVICE_SIGNAL_TICKET_CHANNEL = 'device:signal-ticket'
const DEVICE_PRESENCE_TICKET_CHANNEL = 'device:presence-ticket'
const SYSTEM_POWER_CHANNEL = 'system:power'
const SYSTEM_LOGIN_ITEM_STATUS_CHANNEL = 'system:login-item-status'
const SYSTEM_LOGIN_ITEM_SET_CHANNEL = 'system:login-item-set'

const SYSTEM_WINDOW_APPEARANCE_CHANNEL = 'system:window-appearance'
const SYSTEM_OPEN_LINK_CHANNEL = 'system:open-link'

contextBridge.exposeInMainWorld('copyrade', {
  files: {
    getFolder: () => ipcRenderer.invoke('file:get-folder'),
    chooseFolder: () => ipcRenderer.invoke('file:choose-folder'),
    savePhoto: (filename: string, bytes: Uint8Array, mode: 'clipboard' | 'download' | 'ask'): Promise<unknown> =>
      ipcRenderer.invoke(FILE_SAVE_CHANNEL, filename, bytes, mode),
  },
  clipboard: {
    writeText: (text: string): Promise<unknown> =>
      ipcRenderer.invoke(CLIPBOARD_WRITE_CHANNEL, text),
    writeImage: (mimeType: 'image/png' | 'image/jpeg', bytes: Uint8Array): Promise<unknown> =>
      ipcRenderer.invoke(CLIPBOARD_WRITE_IMAGE_CHANNEL, mimeType, bytes),
  },
  device: {
    getStatus: (includeDevices: boolean): Promise<unknown> => ipcRenderer.invoke(DEVICE_STATUS_CHANNEL, includeDevices),
    getAccount: (): Promise<unknown> => ipcRenderer.invoke(DEVICE_ACCOUNT_CHANNEL),
    rename: (name: string): Promise<unknown> => ipcRenderer.invoke(DEVICE_RENAME_CHANNEL, name),
    signOut: (): Promise<unknown> => ipcRenderer.invoke(DEVICE_SIGN_OUT_CHANNEL),
    startEnrollment: (): Promise<unknown> => ipcRenderer.invoke(DEVICE_ENROLL_START_CHANNEL),
    pollEnrollment: (): Promise<unknown> =>
      ipcRenderer.invoke(DEVICE_ENROLL_POLL_CHANNEL),
    cancelEnrollment: (): Promise<unknown> =>
      ipcRenderer.invoke(DEVICE_ENROLL_CANCEL_CHANNEL),
    getSignalingTicket: (): Promise<unknown> =>
      ipcRenderer.invoke(DEVICE_SIGNAL_TICKET_CHANNEL),
    getPresenceTicket: (): Promise<unknown> =>
      ipcRenderer.invoke(DEVICE_PRESENCE_TICKET_CHANNEL),
  },
  system: {
    setWindowAppearance: (appearance: 'light' | 'dark'): Promise<unknown> =>
      ipcRenderer.invoke(SYSTEM_WINDOW_APPEARANCE_CHANNEL, appearance),
    installUpdate: () => ipcRenderer.invoke('system:install-update'),
    checkUpdates: (): Promise<{ message: string; available: boolean; canInstall?: boolean }> => ipcRenderer.invoke('system:check-updates'),
    openLink: (link: 'edit-name' | 'unlink-google' | 'unlink-github' | 'account' | 'github' | 'installer' | 'releases' | 'privacy'): Promise<unknown> =>
      ipcRenderer.invoke(SYSTEM_OPEN_LINK_CHANNEL, link),
    getLoginItemStatus: (): Promise<unknown> =>
      ipcRenderer.invoke(SYSTEM_LOGIN_ITEM_STATUS_CHANNEL),
    setLoginItem: (enabled: boolean): Promise<unknown> =>
      ipcRenderer.invoke(SYSTEM_LOGIN_ITEM_SET_CHANNEL, enabled),
    onPowerEvent: (listener: (event: 'suspend' | 'resume') => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, value: unknown) => {
        if (value === 'suspend' || value === 'resume') listener(value)
      }
      ipcRenderer.on(SYSTEM_POWER_CHANNEL, handler)
      return () => ipcRenderer.removeListener(SYSTEM_POWER_CHANNEL, handler)
    },
  },
})
