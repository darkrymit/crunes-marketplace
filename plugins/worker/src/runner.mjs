import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'

const chunks = []
for await (const chunk of process.stdin) chunks.push(chunk)
const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
const rawFile = String(payload.workerFile || '')
const resolved = rawFile.startsWith('~/') || rawFile.startsWith('~\\')
  ? path.join(os.homedir(), rawFile.slice(2))
  : path.resolve(rawFile)

const request = {
  cwd: process.cwd(),
  ...(payload.request ?? {}),
}

const res = spawnSync(process.execPath, [resolved], {
  cwd: process.cwd(),
  env: process.env,
  input: JSON.stringify(request),
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  windowsHide: true,
})

if (res.stdout) process.stdout.write(res.stdout)
if (res.stderr) process.stderr.write(res.stderr)

if (res.error) {
  console.error(res.error.message)
  process.exit(1)
}

process.exit(res.status ?? 1)
