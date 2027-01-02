import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  discoverWorkers,
  findWorker,
  formatWorkerResponse,
  parseMeta,
  parseTimeout,
  parseWorkerOutput,
  runnerCommand,
  validateName,
} from '../src/worker.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginDir = path.resolve(__dirname, '..')
const localCrunesCli = path.resolve(__dirname, '../../../../crunes-cli/dist/cli.js')

function runCrunes(cwd, args, env, input) {
  const useLocal = fs.existsSync(localCrunesCli)
  const cli = useLocal ? localCrunesCli : fileURLToPath(import.meta.resolve('@darkrymit/crunes-cli'))
  return execFileSync(process.execPath, [cli, ...args], { cwd, env, input, encoding: 'utf8' })
}

describe('worker.js (pure unit)', () => {
  it('discovers workers across ordered roots with earlier-root precedence and skips invalid names', () => {
    const workers = discoverWorkers([
      { root: '.workers', files: ['.workers/gus/worker.mjs', '.workers/gus/worker.json', '.workers/bad name/worker.mjs'] },
      { root: '~/.worker/workers', files: ['~/.worker/workers/gus/worker.mjs', '~/.worker/workers/dex/worker.mjs'] },
    ])
    assert.deepEqual(workers, [
      { name: 'dex', root: '~/.worker/workers', file: '~/.worker/workers/dex/worker.mjs' },
      { name: 'gus', root: '.workers', file: '.workers/gus/worker.mjs', metaFile: '.workers/gus/worker.json' },
    ])
    assert.equal(findWorker(workers, 'gus').file, '.workers/gus/worker.mjs')
    assert.throws(() => findWorker(workers, 'missing'), /unknown worker "missing"/)
    assert.throws(() => validateName('../bad'), /invalid worker name/)
  })

  it('parses metadata, timeouts, and structured/plain worker output', () => {
    assert.deepEqual(parseMeta('{"harness":"antigravity","description":"Gus","extra":1}'), {
      harness: 'antigravity',
      description: 'Gus',
    })
    assert.deepEqual(parseMeta('not-json'), {})
    assert.equal(parseTimeout('30'), 30)
    assert.equal(parseTimeout(undefined), undefined)
    assert.throws(() => parseTimeout('0'), /invalid timeout/)

    assert.deepEqual(parseWorkerOutput('debug line\n{"status":"asking","asks":{"text":"Allow?","options":["yes","no"]}}\n', '', 0), {
      status: 'asking',
      asks: { text: 'Allow?', options: ['yes', 'no'] },
    })
    assert.deepEqual(parseWorkerOutput('plain text', '', 0), { status: 'idle', text: 'plain text' })
    assert.deepEqual(parseWorkerOutput('', 'boom', 1), { status: 'error', error: 'boom' })
    assert.match(formatWorkerResponse('gus', { status: 'asking', asks: { text: 'Run?', options: ['yes', 'no'] } }), /1\. yes/)
    assert.equal(runnerCommand('C:/p q/src/runner.mjs'), 'node "C:/p q/src/runner.mjs"')
  })
})

describe('worker.rune.js (E2E isolate)', () => {
  it('lists metadata, respects roots precedence, and drives send/peek/answer/stop/end', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunes-worker-v2-'))
    try {
      const storeDir = path.join(tmp, 'store')
      const homeDir = path.join(tmp, 'home')
      const workDir = path.join(tmp, 'work')
      fs.mkdirSync(storeDir, { recursive: true })
      fs.mkdirSync(path.join(homeDir, '.worker', 'workers', 'gus'), { recursive: true })
      fs.mkdirSync(path.join(workDir, '.crunes'), { recursive: true })

      const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, '.crunes-package', 'manifest.json'), 'utf8'))
      fs.writeFileSync(
        path.join(storeDir, 'packages.json'),
        JSON.stringify({
          format: '1',
          plugins: {
            'local@worker': {
              version: '2.0.0',
              path: pluginDir,
              cacheDir: pluginDir,
              local: true,
              installedAt: new Date().toISOString(),
              consentedPermissions: { worker: manifest.runes.worker.run.permissions },
            },
          },
        }),
        'utf8'
      )
      fs.writeFileSync(
        path.join(workDir, '.crunes', 'config.json'),
        JSON.stringify({ format: '1', plugins: { 'local@worker': true } }),
        'utf8'
      )

      const env = { ...process.env, CRUNES_STORE: storeDir, HOME: homeDir, USERPROFILE: homeDir }
      const runW = (args, input) => runCrunes(workDir, ['-p', 'run', 'worker', ...args], env, input)

      // Fake REPL worker script that logs requests and responds with structured JSON.
      const fakeWorker = [
        'const chunks = []',
        'for await (const c of process.stdin) chunks.push(c)',
        'const req = JSON.parse(Buffer.concat(chunks).toString("utf8"))',
        'if (req.action === "send" && req.prompt === "ask") {',
        '  console.log(JSON.stringify({ status: "asking", session: "s1", asks: { text: "Proceed?", options: ["yes", "no"] } }))',
        '} else if (req.action === "send") {',
        '  console.log(JSON.stringify({ status: "idle", session: req.fresh ? "s2" : "s1", text: `echo:${req.prompt.length}:${req.in || "default"}` }))',
        '} else if (req.action === "peek") {',
        '  console.log(JSON.stringify({ status: "idle", session: "s1", text: "last reply" }))',
        '} else if (req.action === "answer") {',
        '  console.log(JSON.stringify({ status: "idle", session: "s1", text: `answered:${req.answer}` }))',
        '} else if (req.action === "stop") {',
        '  console.log(JSON.stringify({ status: "stopped", session: "s1", text: req.force ? "forced" : "interrupted" }))',
        '} else if (req.action === "end") {',
        '  console.log(JSON.stringify({ status: "ended", session: "s1" }))',
        '}',
        '',
      ].join('\n')

      fs.writeFileSync(path.join(homeDir, '.worker', 'workers', 'gus', 'worker.mjs'), fakeWorker, 'utf8')
      fs.writeFileSync(
        path.join(homeDir, '.worker', 'workers', 'gus', 'worker.json'),
        JSON.stringify({ harness: 'antigravity', description: 'Global Gus' }),
        'utf8'
      )

      const listOut = runW(['list'])
      assert.match(listOut, /gus\s+antigravity\s+Global Gus/)

      // Send via arg, stdin pipe (200KB), ask/answer, peek, stop --force, end.
      assert.match(runW(['send', 'gus', 'hello', '--in', 'sub', '--wait']), /echo:5:sub/)
      assert.match(runW(['send', 'gus', '-', '--fresh'], 'x'.repeat(200_000)), /session: s2[\s\S]*echo:200000:default/)
      assert.match(runW(['send', 'gus', 'ask', '--wait']), /status: asking[\s\S]*1\. yes/)
      assert.match(runW(['answer', 'gus', '1', '--wait']), /answered:1/)
      assert.match(runW(['peek', 'gus']), /last reply/)
      assert.match(runW(['stop', 'gus', '--force']), /status: stopped[\s\S]*forced/)
      assert.match(runW(['end', 'gus']), /status: ended/)
      assert.throws(() => runW(['send', 'gus', '-'], ''), /no prompt/)

      // Local .workers/gus overrides global ~/.worker/workers/gus.
      fs.mkdirSync(path.join(workDir, '.workers', 'gus'), { recursive: true })
      fs.writeFileSync(path.join(workDir, '.workers', 'gus', 'worker.mjs'), fakeWorker, 'utf8')
      fs.writeFileSync(
        path.join(workDir, '.workers', 'gus', 'worker.json'),
        JSON.stringify({ harness: 'claude-code', description: 'Local Box Gus' }),
        'utf8'
      )
      assert.match(runW(['list']), /gus\s+claude-code\s+Local Box Gus/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 })
    }
  })
})
