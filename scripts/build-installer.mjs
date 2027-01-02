import { windowsVersion } from '../apps/desktop/dist-electron/release-version.js'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const numericVersion = windowsVersion(version).join('.')
const compiler = process.env.ISCC || join(process.env['ProgramFiles(x86)'], 'Inno Setup 6', 'ISCC.exe')
execFileSync(compiler, ['/DVersionNumber=' + version, '/DNumericVersion=' + numericVersion, 'installer/copyrade.iss'], { stdio: 'inherit' })
