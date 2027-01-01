import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a stable desktop version')
const compiler = process.env.ISCC || join(process.env['ProgramFiles(x86)'], 'Inno Setup 6', 'ISCC.exe')
execFileSync(compiler, ['/DVersionNumber=' + version, 'installer/copyrade.iss'], { stdio: 'inherit' })
