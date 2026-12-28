import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { clipboardWriteFailure } from './clipboard-request.js'

const MAX_FILE_BYTES = 16 * 1024 * 1024

export function validatePhotoFile(filename: unknown, bytes: unknown) {
  if (
    typeof filename !== 'string' ||
    filename.length > 255 ||
    filename !== filename.trim() ||
    /[<>:"/\\|?*\p{Cc}\p{Cf}]/u.test(filename) ||
    /^(?:con|conin\$|conout\$|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])\s*\./i.test(filename) ||
    !/^.+\.(?:jpe?g|png|heic|heif)$/i.test(filename)
  ) {
    return clipboardWriteFailure('INVALID_PAYLOAD', 'Windows rejected the photo filename.')
  }
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    return clipboardWriteFailure('INVALID_PAYLOAD', 'The photo file is empty or invalid.')
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return clipboardWriteFailure('PAYLOAD_TOO_LARGE', 'Choose a photo file up to 16 MiB.')
  }
  return { ok: true as const, filename, bytes }
}

export async function savePhotoFile(destination: string, bytes: Uint8Array): Promise<void> {
  const folder = await mkdtemp(join(dirname(destination), '.copyrade-'))
  const partial = join(folder, 'photo.partial')
  try {
    await writeFile(partial, bytes, { flag: 'wx' })
    await rename(partial, destination)
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
}
