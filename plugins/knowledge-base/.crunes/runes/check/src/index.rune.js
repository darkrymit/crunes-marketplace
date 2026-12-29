import { shell, section } from '@utils'

export async function run() {
  const res = await shell.exec('node --test test/knowledge-base.test.js', { throw: false })
  if (res.exitCode !== 0) {
    throw new Error(`knowledge-base tests failed (exit ${res.exitCode}):\n${res.stderr || res.stdout}`)
  }
  return [
    section.create('knowledge-base:check', {
      type: 'markdown',
      content: res.stdout.trim(),
    }),
  ]
}
