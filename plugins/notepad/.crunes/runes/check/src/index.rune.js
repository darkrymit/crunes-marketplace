import { shell, section } from '@utils'

export async function run() {
  const res = await shell.exec('node --test test/notepad.test.js', { throw: false })
  if (res.exitCode !== 0) {
    throw new Error(`notepad tests failed (exit ${res.exitCode}):\n${res.stderr || res.stdout}`)
  }
  return [
    section.create('notepad:check', {
      type: 'markdown',
      content: res.stdout.trim(),
    }),
  ]
}
