import { fs, rune, section, shell, stdin, vars } from '@utils'
import {
  DEFAULT_ROOTS,
  discoverWorkers,
  findWorker,
  formatWorkerResponse,
  parseMeta,
  parseTimeout,
  parseWorkerOutput,
  runnerCommand,
} from './worker.js'

async function scanWorkers() {
  const configured = vars.read('roots')
  const roots = [].concat(configured ?? DEFAULT_ROOTS).filter(Boolean)
  const byRoot = []
  for (const root of roots) {
    if (!(await fs.exists(root))) continue
    const files = await fs.glob('**', { cwd: root })
    byRoot.push({ root, files })
  }
  const workers = discoverWorkers(byRoot)
  for (const w of workers) {
    if (!w.metaFile) continue
    try {
      Object.assign(w, parseMeta(await fs.read(w.metaFile)))
    } catch {
      // Ignore unreadable metadata
    }
  }
  return workers
}

function out(key, content, data = {}) {
  return [section.create(`worker:${key}`, { type: 'markdown', content, ...data })]
}

export function args(b) {
  return b
    .option('-h, --help', 'Show help')
    .command('list', 'List workers discovered across configured roots', c => {
      c.option('--json', 'Print JSON', false)
    })
    .command('send', 'Send a prompt to a worker (auto-starts its session if needed)', c => {
      c.positional('<name>', 'Worker name')
       .positional('<prompt>', 'Prompt text, or - to read from stdin')
       .option('--in <dir>', 'Working directory for the worker')
       .option('--fresh', 'Start a fresh session instead of continuing', false)
       .option('--wait', 'Wait until the turn settles or the worker asks a question', false)
       .option('--timeout <seconds>', 'Timeout in seconds when waiting')
       .option('--json', 'Print JSON', false)
    })
    .command('peek', 'Inspect a worker session state, last reply, or pending question', c => {
      c.positional('<name>', 'Worker name')
       .option('--json', 'Print JSON', false)
    })
    .command('answer', 'Answer an open question or approval request from a worker', c => {
      c.positional('<name>', 'Worker name')
       .positional('<text>', 'Answer text or option number, or - to read from stdin')
       .option('--wait', 'Wait until the turn settles after answering', false)
       .option('--timeout <seconds>', 'Timeout in seconds when waiting')
       .option('--json', 'Print JSON', false)
    })
    .command('stop', 'Interrupt a worker turn', c => {
      c.positional('<name>', 'Worker name')
       .option('--force', 'Force-kill the worker process if interrupt is unresponsive', false)
       .option('--json', 'Print JSON', false)
    })
    .command('end', 'Close a worker session and shut down its background process', c => {
      c.positional('<name>', 'Worker name')
       .option('--json', 'Print JSON', false)
    })
}

async function invokeWorker(entry, request, asJson, key) {
  const scriptPath = `${CRUNES_PLUGIN_ROOT}/src/runner.mjs`.replace(/\\/g, '/')
  const execTimeoutMs = request.timeout ? (request.timeout + 30) * 1000 : 1_800_000
  const res = await shell.exec(runnerCommand(scriptPath), {
    throw: false,
    timeout: execTimeoutMs,
    stdin: JSON.stringify({ workerFile: entry.file, request }),
  })
  const parsed = parseWorkerOutput(res.stdout, res.stderr, res.exitCode)
  const payload = { worker: entry.name, ...parsed }
  if (asJson) return [section.create(`worker:${key}`, { type: 'json', value: payload })]
  if (parsed.status === 'error') {
    throw new Error(`worker "${entry.name}": ${parsed.error || `exited with code ${res.exitCode}`}`)
  }
  return out(key, formatWorkerResponse(entry.name, parsed), payload)
}

export async function run(parsed) {
  const stop = rune.guard(parsed, { requireCommand: true })
  if (stop) return stop
  const cmd = parsed.$command

  if (cmd === 'list') {
    const workers = await scanWorkers()
    if (parsed.json) return [section.create('worker:list', { type: 'json', value: workers })]
    if (workers.length === 0) return out('list', 'no workers', { workers })
    return [section.create('worker:list', {
      type: 'table',
      columns: ['Name', 'Harness', 'Description', 'File'],
      rows: workers.map(w => [w.name, w.harness ?? '-', w.description ?? '-', w.file]),
      workers,
    })]
  }

  const workers = await scanWorkers()
  const entry = findWorker(workers, parsed.name)

  if (cmd === 'send') {
    const prompt = parsed.prompt === '-' ? await stdin.read() : parsed.prompt
    if (!prompt?.trim()) throw new Error('no prompt: pass it as text, or pipe it in with -')
    const timeout = parseTimeout(parsed.timeout)
    return invokeWorker(entry, {
      action: 'send',
      name: entry.name,
      prompt,
      ...(parsed.in ? { in: parsed.in } : {}),
      ...(parsed.fresh ? { fresh: true } : {}),
      ...(parsed.wait ? { wait: true } : {}),
      ...(timeout ? { timeout } : {}),
    }, parsed.json, 'send')
  }

  if (cmd === 'peek') {
    return invokeWorker(entry, { action: 'peek', name: entry.name }, parsed.json, 'peek')
  }

  if (cmd === 'answer') {
    const text = parsed.text === '-' ? await stdin.read() : parsed.text
    if (!text?.trim()) throw new Error('no answer: pass it as text, or pipe it in with -')
    const timeout = parseTimeout(parsed.timeout)
    return invokeWorker(entry, {
      action: 'answer',
      name: entry.name,
      answer: text,
      ...(parsed.wait ? { wait: true } : {}),
      ...(timeout ? { timeout } : {}),
    }, parsed.json, 'answer')
  }

  if (cmd === 'stop') {
    return invokeWorker(entry, {
      action: 'stop',
      name: entry.name,
      ...(parsed.force ? { force: true } : {}),
    }, parsed.json, 'stop')
  }

  if (cmd === 'end') {
    return invokeWorker(entry, { action: 'end', name: entry.name }, parsed.json, 'end')
  }

  return rune.helpSection()
}
