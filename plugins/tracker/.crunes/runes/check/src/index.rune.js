import { shell, section } from '@utils'

export async function run() {
  const res = await shell.exec('node --test test/items.test.js test/tracker.test.js', { throw: false })
  if (res.exitCode !== 0) {
    throw new Error(`tracker tests failed (exit ${res.exitCode}):\n${res.stderr || res.stdout}`)
  }
  return [
    section.create('tracker:check', {
      type: 'markdown',
      content: res.stdout.trim(),
    }),
  ]
}
