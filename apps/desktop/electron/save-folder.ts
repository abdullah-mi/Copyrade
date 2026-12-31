import { readFile, rename, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

export class SaveFolder {
  private readonly file: string

  constructor(userData: string, private readonly downloads: string) {
    this.file = join(userData, 'save-folder.json')
  }

  async get() {
    try {
      const path: unknown = JSON.parse(await readFile(this.file, 'utf8'))
      if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('Invalid save folder')
      return path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return this.downloads
      throw error
    }
  }

  async set(path: string) {
    if (!isAbsolute(path)) throw new Error('Invalid save folder')
    await writeFile(this.file + '.tmp', JSON.stringify(path))
    await rename(this.file + '.tmp', this.file)
  }
}
