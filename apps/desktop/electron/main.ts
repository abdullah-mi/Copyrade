import {
  app,
  BrowserWindow,
  ClipboardItem,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  powerMonitor,
  shell,
  Tray,
} from 'electron'
import type { IpcMainInvokeEvent, WebFrameMain } from 'electron'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { rm } from 'node:fs/promises'
import { downloadInstaller, validAsset, type Installer } from './installer.js'
import { join } from 'node:path'
import { SaveFolder } from './save-folder.js'
import { checkWindowsRelease } from './updates.js'
import { ClipboardFiles, downloadPhoto, savePhotoFile, validatePhotoFile } from './photo-file.js'
import { pathToFileURL } from 'node:url'
import {
  clipboardWriteFailure,
  validateClipboardImage,
  validateClipboardText,
} from './clipboard-request.js'
import type { ClipboardWriteResult } from './clipboard-request.js'
import { DeviceEnrollmentManager } from './device-enrollment.js'
import { LOGIN_ITEM_NAME, loginItemTarget, shouldStartHidden } from './launch-at-login.js'
import { handleSquirrelEvent } from './squirrel-events.js'
import { shouldHideWindowOnClose } from './window-lifecycle.js'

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
const REPOSITORY_URL = 'https://github.com/abdullah-mi/Copyrade'
const DESKTOP_ICON_PATH = join(__dirname, '..', 'assets', 'copyrade.ico')
const TRAY_ICON_PATH = join(__dirname, '..', 'assets', 'copyrade-tray.png')

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let savingPhoto = false
let pickingFolder = false
const saveFolder = new SaveFolder(app.getPath('userData'), app.getPath('downloads'))
const clipboardFiles = new ClipboardFiles(join(app.getPath('userData'), 'clipboard-files'))
const deviceEnrollment = new DeviceEnrollmentManager()

function rendererEntryPath(): string {
  return join(__dirname, '..', 'dist', 'index.html')
}

function isTrustedSender(frame: WebFrameMain | null): boolean {
  if (!frame || !mainWindow) {
    return false
  }

  const expectedUrl = pathToFileURL(rendererEntryPath()).toString()
  return frame === mainWindow.webContents.mainFrame && frame.url === expectedUrl
}

async function writeClipboardText(
  event: IpcMainInvokeEvent,
  payload: unknown,
): Promise<ClipboardWriteResult> {
  if (!isTrustedSender(event.senderFrame)) {
    return clipboardWriteFailure(
      'UNTRUSTED_SENDER',
      'The clipboard request was not trusted.',
    )
  }

  const validation = validateClipboardText(payload)
  if (!validation.ok) {
    return validation
  }

  try {
    await clipboard.writeText(validation.text)
    return { ok: true, byteLength: validation.byteLength }
  } catch {
    return clipboardWriteFailure(
      'WRITE_FAILED',
      'Windows rejected the clipboard write.',
    )
  }
}

async function writeClipboardImage(
  event: IpcMainInvokeEvent,
  mimeType: unknown,
  payload: unknown,
): Promise<ClipboardWriteResult> {
  if (!isTrustedSender(event.senderFrame)) {
    return clipboardWriteFailure('UNTRUSTED_SENDER', 'The clipboard request was not trusted.')
  }
  const validation = validateClipboardImage(mimeType, payload)
  if (!validation.ok) return validation
  try {
    const image = nativeImage.createFromBuffer(Buffer.from(validation.bytes))
    if (image.isEmpty()) {
      return clipboardWriteFailure('INVALID_PAYLOAD', 'Windows could not decode the image.')
    }
    await clipboard.write([
      new ClipboardItem({
        [validation.mimeType]: new Blob(
          [Uint8Array.from(validation.bytes)],
          { type: validation.mimeType },
        ),
      }),
    ])
    return { ok: true, byteLength: validation.byteLength }
  } catch {
    return clipboardWriteFailure('WRITE_FAILED', 'Windows rejected the clipboard image.')
  }
}

function windowControls(dark: boolean): Electron.TitleBarOverlayOptions {
  return {
    color: '#00000000',
    symbolColor: dark ? '#e5e7eb' : '#22252c',
    height: 42,
  }
}

function createWindow(show = true): void {
  mainWindow = new BrowserWindow({
    width: 720,
    height: 680,
    minWidth: 520,
    minHeight: 560,
    title: 'Copyrade',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b0c0e' : '#f7f7f5',
    ...(process.platform === 'win32' && {
      titleBarStyle: 'hidden',
      titleBarOverlay: windowControls(nativeTheme.shouldUseDarkColors),
    }),
    icon: DESKTOP_ICON_PATH,
    show,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      // The receiver sends presence heartbeats from the renderer while hidden in the tray.
      backgroundThrottling: false,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  if (process.platform === 'win32') mainWindow.removeMenu()
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== pathToFileURL(rendererEntryPath()).toString()) {
      event.preventDefault()
    }
  })

  void mainWindow.loadFile(rendererEntryPath())
  mainWindow.on('close', (event) => {
    if (shouldHideWindowOnClose({
      isQuitting,
      platform: process.platform,
      trayAvailable: tray !== null,
    })) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function currentLoginItemTarget() {
  return loginItemTarget({
    appPath: app.getAppPath(),
    execPath: process.execPath,
    isPackaged: app.isPackaged,
  })
}

function loginItemStatus() {
  if (process.platform !== 'win32') return { supported: false, enabled: false }
  const target = currentLoginItemTarget()
  const settings = app.getLoginItemSettings(target)
  return {
    supported: true,
    enabled: settings.openAtLogin || settings.executableWillLaunchAtLogin,
  }
}

function setLoginItem(enabled: unknown) {
  if (process.platform !== 'win32') return { supported: false, enabled: false }
  if (typeof enabled !== 'boolean') {
    return { supported: true, enabled: false, error: 'Invalid startup setting.' }
  }
  const target = currentLoginItemTarget()
  app.setLoginItemSettings({
    ...target,
    name: LOGIN_ITEM_NAME,
    openAtLogin: enabled,
  })
  return loginItemStatus()
}

function showMainWindow(): void {
  if (!mainWindow) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

async function createTray(): Promise<void> {
  if (process.platform !== 'win32' || tray) return
  const icon = nativeImage.createFromPath(TRAY_ICON_PATH)
  if (icon.isEmpty()) throw new Error('Copyrade tray icon is unavailable.')
  tray = new Tray(icon)
  tray.setToolTip('Copyrade')
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: 'Open Copyrade',
      click: showMainWindow,
    },
    { type: 'separator' },
    {
      label: 'Quit Copyrade',
      click: () => {
        isQuitting = true
        app.quit()
      },
    },
  ]))
  tray.on('click', showMainWindow)
}

ipcMain.handle(CLIPBOARD_WRITE_CHANNEL, writeClipboardText)
ipcMain.handle(CLIPBOARD_WRITE_IMAGE_CHANNEL, writeClipboardImage)
ipcMain.handle('file:get-folder', (event) => {
  if (!isTrustedSender(event.senderFrame)) throw new Error('Untrusted folder request')
  return saveFolder.get()
})

ipcMain.handle('file:choose-folder', async (event) => {
  const window = mainWindow
  if (!window || !isTrustedSender(event.senderFrame) || pickingFolder) return null
  pickingFolder = true
  try {
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose default save location',
      defaultPath: await saveFolder.get().catch(() => app.getPath('downloads')),
      properties: ['openDirectory'],
    })
    const path = result.filePaths[0]
    if (result.canceled || !path) return null
    await saveFolder.set(path)
    return path
  } finally {
    pickingFolder = false
  }
})

ipcMain.handle(FILE_SAVE_CHANNEL, async (event, filename: unknown, bytes: unknown, mode: unknown) => {
  const window = mainWindow
  if (!window || !isTrustedSender(event.senderFrame)) {
    return clipboardWriteFailure('UNTRUSTED_SENDER', 'The save request was not trusted.')
  }
  const file = validatePhotoFile(filename, bytes)
  if (!file.ok) return file
  if (savingPhoto) return clipboardWriteFailure('WRITE_FAILED', 'A photo save is already open.')

  savingPhoto = true
  try {
    if (mode === 'clipboard') {
      await clipboardFiles.publish(file.filename, file.bytes, async (path) => {
        await clipboard.write([new ClipboardItem({ 'text/uri-list': pathToFileURL(path).href })])
      })
      return { ok: true, byteLength: file.bytes.byteLength }
    }
    if (mode === 'download') {
      await downloadPhoto(await saveFolder.get(), file.filename, file.bytes)
      return { ok: true, byteLength: file.bytes.byteLength }
    }
    if (mode !== 'ask') return clipboardWriteFailure('INVALID_PAYLOAD', 'Unknown file action')
    const destination = await dialog.showSaveDialog(window, {
      title: 'Save received photo',
      defaultPath: join(await saveFolder.get(), file.filename),
    })
    if (destination.canceled || !destination.filePath) {
      return clipboardWriteFailure('WRITE_FAILED', 'The file was not saved.')
    }
    await savePhotoFile(destination.filePath, file.bytes)
    return { ok: true, byteLength: file.bytes.byteLength }
  } catch {
    return clipboardWriteFailure('WRITE_FAILED', mode === 'clipboard' ? 'Windows could not copy the file' : 'Windows could not save the file')
  } finally {
    savingPhoto = false
  }
})
ipcMain.handle(DEVICE_STATUS_CHANNEL, (event, includeDevices: unknown) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { enrolled: false, error: 'The device request was not trusted.' }
  }
  const visible = mainWindow?.isVisible() && !mainWindow.isMinimized()
  return deviceEnrollment.status(includeDevices === true && Boolean(visible))
})
ipcMain.handle(DEVICE_ACCOUNT_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) return { ok: false, error: 'The account request was not trusted.' }
  return deviceEnrollment.account()
})
ipcMain.handle(DEVICE_RENAME_CHANNEL, (event, name: unknown) => {
  if (!isTrustedSender(event.senderFrame)) return { ok: false, error: 'The device request was not trusted.' }
  return deviceEnrollment.rename(name)
})
ipcMain.handle(DEVICE_SIGN_OUT_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) return { ok: false, error: 'The sign-out request was not trusted.' }
  clipboardFiles.clear()
  return deviceEnrollment.signOut()
})
ipcMain.handle(DEVICE_ENROLL_START_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { ok: false, error: 'The device request was not trusted.' }
  }
  return deviceEnrollment.start()
})
ipcMain.handle(DEVICE_ENROLL_POLL_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { ok: false, error: 'The device request was not trusted.' }
  }
  return deviceEnrollment.poll()
})
ipcMain.handle(DEVICE_ENROLL_CANCEL_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { ok: false, error: 'The device request was not trusted.' }
  }
  return deviceEnrollment.cancel()
})
ipcMain.handle(DEVICE_SIGNAL_TICKET_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { ok: false, error: 'The device request was not trusted.' }
  }
  return deviceEnrollment.signalingTicket()
})
ipcMain.handle(DEVICE_PRESENCE_TICKET_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { ok: false, error: 'The device request was not trusted.' }
  }
  return deviceEnrollment.presenceTicket()
})
ipcMain.handle(SYSTEM_LOGIN_ITEM_STATUS_CHANNEL, (event) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { supported: true, enabled: false, error: 'The startup request was not trusted.' }
  }
  return loginItemStatus()
})
ipcMain.handle(SYSTEM_LOGIN_ITEM_SET_CHANNEL, (event, enabled: unknown) => {
  if (!isTrustedSender(event.senderFrame)) {
    return { supported: true, enabled: false, error: 'The startup request was not trusted.' }
  }
  return setLoginItem(enabled)
})

ipcMain.handle(SYSTEM_WINDOW_APPEARANCE_CHANNEL, (event, appearance: unknown) => {
  if (!isTrustedSender(event.senderFrame) || process.platform !== 'win32') return
  if (appearance !== 'light' && appearance !== 'dark') return
  mainWindow?.setTitleBarOverlay(windowControls(appearance === 'dark'))
})

let installerPath: string | undefined
let update: Installer | undefined
let installing = false
const updateDir = join(app.getPath('userData'), 'update-downloads')

ipcMain.handle('system:install-update', async (event) => {
  const asset = update
  if (!isTrustedSender(event.senderFrame) || !asset || installing || !mainWindow) return 'failed'
  installing = true
  try {
    const choice = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      message: 'Update and restart Copyrade?',
      detail: 'Copyrade will download the unsigned Windows installer from GitHub and verify its checksum. Restarting will disconnect your devices.',
      buttons: ['Update and restart', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
    })
    if (choice.response !== 0) return 'cancelled'
    const file = await downloadInstaller(updateDir, asset)
    const setup = spawn(file, ['/SILENT', '/NORESTART', '/SP-', '/RESTARTCOPYRADE=1'], {
      detached: true, stdio: 'ignore',
    })
    await once(setup, 'spawn')
    setup.unref()
    app.quit()
    return 'started'
  } catch {
    return 'failed'
  } finally {
    installing = false
  }
})

ipcMain.handle('system:check-updates', async (event) => {
  if (!isTrustedSender(event.senderFrame)) return { message: 'Update check unavailable', available: false }
  const result = await checkWindowsRelease(app.getVersion()).catch(() => 'Could not check for updates')
  installerPath = typeof result === 'string' ? undefined : result.path
  update = app.isPackaged && process.platform === 'win32' && typeof result !== 'string' && validAsset(result)
    ? { path: result.path, digest: result.digest, size: result.size } : undefined
  return typeof result === 'string'
    ? { message: result, available: false }
    : { message: result.message, available: true, canInstall: !!update }
})

ipcMain.handle(SYSTEM_OPEN_LINK_CHANNEL, async (event, link: unknown) => {
  if (!isTrustedSender(event.senderFrame)) return false
  try {
    if (link === 'account') await deviceEnrollment.openAccount()
    else if (link === 'edit-name') await deviceEnrollment.openAccount('edit-name')
    else if (link === 'unlink-google' || link === 'unlink-github') {
      await deviceEnrollment.openAccount(link === 'unlink-google' ? 'google' : 'github')
    }
    else if (link === 'github') await shell.openExternal(REPOSITORY_URL)
    else if (link === 'installer' && installerPath) await shell.openExternal(REPOSITORY_URL + installerPath)
    else if (link === 'releases') await shell.openExternal(REPOSITORY_URL + '/releases')
    else if (link === 'privacy') await shell.openExternal(REPOSITORY_URL + '/blob/main/docs/security.md')
    else return false
    return true
  } catch {
    return false
  }
})

const isSquirrelEvent = handleSquirrelEvent(process.argv[1])
const hasSingleInstanceLock = !isSquirrelEvent && app.requestSingleInstanceLock()
if (!hasSingleInstanceLock && !isSquirrelEvent) {
  app.quit()
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (!shouldStartHidden(commandLine)) showMainWindow()
  })
}

app.on('before-quit', () => {
  isQuitting = true
  clipboardFiles.clear()
})

if (hasSingleInstanceLock) app.whenReady().then(async () => {
  await rm(updateDir, { recursive: true, force: true }).catch(() => undefined)
  await clipboardFiles.sweep().catch(() => undefined)
  await createTray().catch(() => {
    tray = null
  })
  createWindow(!shouldStartHidden(process.argv))

  powerMonitor.on('suspend', () => {
    mainWindow?.webContents.send(SYSTEM_POWER_CHANNEL, 'suspend')
  })
  powerMonitor.on('resume', () => {
    mainWindow?.webContents.send(SYSTEM_POWER_CHANNEL, 'resume')
  })

  app.on('activate', () => {
    showMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !tray) {
    app.quit()
  }
})
