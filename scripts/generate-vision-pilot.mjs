// DEFERRED ONLY: no model/inference/training. Disk-backed, one image at a time.
// node scripts/generate-vision-pilot.mjs <fresh runs/aura-vision/...> --python <existing python.exe> [--seed 20261213] [--smoke]
import { createServer } from 'vite'
import { spawn, execFileSync } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import { createInterface } from 'node:readline'
import { createHash, randomUUID } from 'node:crypto'
import { resolve, join, relative, sep, dirname } from 'node:path'

const runStarted = Date.now()
const args = process.argv.slice(2)
const value = (flag, fallback) => { const i = args.indexOf(flag); return i < 0 ? fallback : args[i + 1] }
const outputArg = args[0]
if (!outputArg || outputArg.startsWith('--') || !value('--python')) throw Error('Usage: node scripts/generate-vision-pilot.mjs <fresh-output> --python <existing-python> [--seed 20261213]')
const root = process.cwd(), output = resolve(outputArg), python = resolve(value('--python'))
const recoverySource = value('--recover-from') ? resolve(value('--recover-from')) : null
const sourceManifest = recoverySource ? JSON.parse(readFileSync(join(recoverySource, 'manifest.json'), 'utf8')) : null
const sourceExecution = recoverySource ? JSON.parse(readFileSync(join(recoverySource, 'execution.json'), 'utf8')) : null
const seed = Number(value('--seed', String(sourceManifest?.seed ?? 20261213)))
const smoke = args.includes('--smoke'), maxAttempts = recoverySource ? 208 : smoke ? 6 : 600
const missingSlots = sourceManifest ? Array.from({ length: 150 }, (_, i) => i).filter(i => !sourceManifest.frames.some(f => f.index === i)) : []
if (recoverySource && (smoke || seed !== sourceManifest.seed || sourceManifest.frames.length !== 137
  || JSON.stringify(missingSlots) !== '[25,33,39,51,59,72,78,83,107,117,120,132,138]')) throw Error('Recovery requires the original incomplete pilot and seed; no smoke/chained recovery')
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Expected uint32 seed')
if (!existsSync(python)) throw Error('Existing Python executable required; no installation attempted')
const allowed = resolve('runs/aura-vision') + sep
if (!output.startsWith(allowed) || existsSync(output)) throw Error('Use a fresh ignored runs/aura-vision/<name> destination')
if (recoverySource && (!recoverySource.startsWith(allowed) || dirname(output) !== resolve('runs/aura-vision')
  || output.startsWith(recoverySource + sep))) throw Error('Recovery must be a fresh sibling of the original pilot')
const git = (...params) => execFileSync('git', params, { encoding: 'utf8', windowsHide: true }).trim()
const branch = git('branch', '--show-current'), checkpoint = git('rev-parse', 'HEAD')
if (branch !== 'feature/astra-cinematic-rebuild' || !checkpoint.startsWith('152e1e4')) throw Error('Unexpected branch/checkpoint; review baseline before execution')
const allowedEdits = new Set(['src/vision-pilot.ts', 'src/vision-pilot.test.ts', 'scripts/generate-vision-pilot.mjs',
  'scripts/vision-pilot-client.js', 'ai/training/validate_dataset.py', 'ai/training/representative_dataset.py',
  'ai/training/test_representative_dataset.py', 'docs/SZ-05B.2.md', 'docs/SZ-05B.3.md',
  'scripts/vision-recovery-client.js', 'src/vision-recovery.test.ts',
  'ai/training/recover_representative.py', 'ai/training/test_recover_representative.py'])
const changedTracked = git('diff', 'HEAD', '--name-only').split(/\r?\n/).filter(Boolean)
if (changedTracked.some(p => !allowedEdits.has(p))) throw Error('Tracked changes outside the pilot implementation; review baseline before execution')
if (!git('check-ignore', output)) throw Error('Destination must be ignored')
const executable = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
if (!executable) throw Error('Existing Microsoft Edge required; no download attempted')
const fileHash = async path => {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])
// Snapshot every original artifact, including rejects/review, read-only. Never
// write into or hardlink from this tree; compare inventory and bytes at finish.
const sourceHashes = recoverySource ? {} : null
if (sourceHashes) for (const path of walk(recoverySource)) sourceHashes[path] = await fileHash(path)
const sourceBytes = recoverySource ? walk(recoverySource).reduce((n, p) => n + statSync(p).size, 0) : 0
const sourceSeconds = sourceExecution?.executionSeconds ?? 0
const diskLimit = 2 * 1024 ** 3 - sourceBytes
const timeLimitMs = ((smoke ? 180 : 1800) - sourceSeconds) * 1000
const checkRecoveryBudget = () => {
  if (Date.now() - runStarted >= timeLimitMs) throw Error('Cumulative capture time budget exhausted')
  if (recoverySource && walk(output).reduce((n, p) => n + statSync(p).size, 0) > diskLimit - 32 * 1024 ** 2) throw Error('Cumulative source + recovery storage budget exhausted')
}
const assetManifest = JSON.parse(readFileSync('public/assets/environment/manifest.json', 'utf8'))
const assets = []
for (const path of walk('public/assets/environment')) assets.push({ path: path.replaceAll('\\', '/'), bytes: statSync(path).size, sha256: await fileHash(path) })
// Read only the existing GLB JSON chunks: expected referenced embedded images,
// not a new load/asset substitution. The browser must decode all of them.
const embeddedImages = assets.filter(a => a.path.endsWith('.glb')).map(({ path }) => {
  const bytes = readFileSync(path)
  if (bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(16) !== 0x4e4f534a) throw Error('Invalid existing GLB: ' + path)
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'))
  const referenced = new Set((gltf.textures ?? []).map(t => t.source))
  return { path, images: (gltf.images ?? []).filter((image, index) => image.bufferView !== undefined && referenced.has(index)).length }
})
const expectedEmbeddedImages = embeddedImages.reduce((n, asset) => n + asset.images, 0)
for (const asset of assetManifest.assets) for (const file of asset.files ?? []) {
  const actual = assets.find(a => a.path === 'public/assets/environment/' + file.path)
  if (!actual || file.sha256 && actual.sha256 !== file.sha256 || file.expectedBytes && actual.bytes !== file.expectedBytes) throw Error('Asset provenance mismatch: ' + file.path)
}
const frozenPaths = ['runs/aura-vision/pilot-seed-422/weights/best.pt', 'distribution/aura-vision-openvino/pilot-seed-422-clean']
  .filter(existsSync).flatMap(p => statSync(p).isDirectory() ? walk(p) : [p])
// Protect operator work and all existing accepted runtime source/assets across capture.
const protectedPaths = ['scripts/inspect-environment-assets.mjs', ...walk('src').filter(p => !p.replaceAll('\\', '/').startsWith('src/vision-pilot')),
  ...walk('ai/inference').filter(p => p.endsWith('.py')), ...assets.map(a => a.path), ...frozenPaths]
const protectedHashes = Object.fromEntries(await Promise.all(protectedPaths.map(async p => [p, await fileHash(p)])))
if (recoverySource) for (const [path, hash] of Object.entries(sourceManifest.provenance.protectedHashes)) {
  if (!existsSync(path) || await fileHash(path) !== hash) throw Error('Original protected baseline changed: ' + path)
}
const pipelineHashes = Object.fromEntries(await Promise.all([...allowedEdits].filter(existsSync).map(async p => [p, await fileHash(p)])))
execFileSync(python, ['-B', '-c', 'from PIL import Image; import yaml'], { windowsHide: true, stdio: 'inherit' })
mkdirSync(output, { recursive: true })
writeFileSync(join(output, 'provenance.json'), JSON.stringify({ version: 'sz05b2-representative-v1', gitCheckpoint: checkpoint, branch,
  workingTree: git('status', '--short'), sourceDiff: git('diff', '--', 'src', 'scripts', 'ai/training'),
  seed, assets, embeddedImages, runKind: smoke ? 'capture-smoke-only' : 'representative-pilot', assetProvenance: assetManifest, protectedHashes, pipelineHashes, createdUtc: new Date().toISOString(),
  execution: 'local existing Edge and Pillow; no inference; no downloads', nodeVersion: process.version, manualReview: 'pending' }, null, 2), { flag: 'wx' })
if (sourceHashes) writeFileSync(join(output, 'source-integrity.json'), JSON.stringify(sourceHashes, null, 2), { flag: 'wx' })
const worker = spawn(python, ['-B', recoverySource ? 'ai/training/recover_representative.py' : 'ai/training/representative_dataset.py',
  '--worker', output, ...(recoverySource ? ['--source', recoverySource, '--deadline-unix', String((runStarted + timeLimitMs) / 1000)] : [])], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
const lines = createInterface({ input: worker.stdout })
let pending, workerFailure
let readyResolve, readyReject
const workerReady = recoverySource ? new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject }) : Promise.resolve()
lines.on('line', line => {
  try {
    const result = JSON.parse(line)
    if (result.ready && recoverySource) { readyResolve(); return }
    if (result.error && recoverySource && !pending) { readyReject(Error(result.error)); return }
    if (!pending) throw Error('Unexpected worker response')
    const current = pending; pending = null
    if (result.error) current.reject(Error(result.error)); else current.resolve(result)
  } catch (error) { pending?.reject(error); pending = null; workerFailure = error }
})
worker.on('error', error => { workerFailure = error; readyReject?.(error); pending?.reject(error); pending = null })
worker.on('exit', code => { workerFailure = Error('Writer exited: ' + code); readyReject?.(workerFailure); pending?.reject(workerFailure); pending = null })
const requestWorker = command => new Promise((resolve, reject) => {
  if (workerFailure || pending) { reject(workerFailure ?? Error('Concurrent writer request')); return }
  pending = { resolve, reject }; worker.stdin.write(JSON.stringify(command) + '\n')
})
const nonce = randomUUID(), prefix = '/sz05b2-' + nonce + '/', port = 5188, origin = 'http://127.0.0.1:' + port
let child, timer, release, done = false, metadata = null, busy = false, attempts = 0
let resolveCompletion
const completion = new Promise(r => { resolveCompletion = r })
const bootstrap = `
import {runRepresentativePilot} from '/scripts/vision-pilot-client.js'
let pilotWorld
const pilotTelemetry={glErrors:[],assetFallbacks:[],cspViolations:[],loadedModels:[]}
const pilotWarn=console.warn.bind(console),pilotError=console.error.bind(console),pilotInfo=console.info.bind(console)
console.info=(...a)=>{if(a[0]==='[ASTRA vegetation]')pilotTelemetry.loadedModels.push(a[1]);pilotInfo(...a)}
console.warn=(...a)=>{if(a.some(v=>/unavailable|fallback|WebGL|shader/i.test(String(v))))pilotTelemetry.assetFallbacks.push(a.map(String).join(' '));pilotWarn(...a)}
console.error=(...a)=>{pilotTelemetry.assetFallbacks.push(a.map(String).join(' '));pilotError(...a)}
window.addEventListener('securitypolicyviolation',e=>{pilotTelemetry.cspViolations.push({directive:e.effectiveDirective,blockedURI:e.blockedURI});pilotTelemetry.assetFallbacks.push('CSP '+e.effectiveDirective+': '+e.blockedURI)})
window.addEventListener('error',e=>pilotTelemetry.assetFallbacks.push(e.message))
window.addEventListener('unhandledrejection',e=>pilotTelemetry.assetFallbacks.push(String(e.reason)))
localStorage.setItem('signal-zero.preferences.v1',JSON.stringify({reducedMotion:true}))
`
let server
try {
timer = setTimeout(() => {
  readyReject?.(Error('Cumulative capture time bound exceeded during initialization'))
  resolveCompletion({ status: 'failed', error: 'Cumulative capture time bound exceeded' })
}, Math.max(1, timeLimitMs - (Date.now() - runStarted)))
await workerReady
checkRecoveryBudget()
server = await createServer({ root, cacheDir: 'node_modules/.tmp/sz05b2/cache', clearScreen: false,
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, cors: false, watch: null,
    // ImageBitmapLoader uses fetch(blob:), governed by connect-src, not img-src.
    headers: { 'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob:; img-src 'self' blob: data:" } },
  plugins: [{ name: 'sz05b2-offline-pilot', enforce: 'pre',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('<body>', `<body><img style="display:none" src="${prefix}until-ready">`) },
    transform(source, id) {
      if (id.endsWith('/src/environment/Environment.tsx')) {
        const marker = 'return <ProceduralTerrainFallback />'
        if (!source.includes(marker)) throw Error('Fallback fixture insertion point changed')
        return source.replace(marker, "throw new Error('Pilot refuses environment fallback')")
      }
      if (!id.endsWith('/src/App.tsx')) return
      if (!source.includes('const settings = <SettingsPanel') || !source.includes('<Canvas shadows')) throw Error('Capture fixture insertion points changed')
      return bootstrap + source.replace('const settings = <SettingsPanel', `
        useEffect(()=>{if(flow.getSnapshot().screen==='menu'){flow.begin();flow.launch()}},[flow])
        const pilotRan=useRef(false)
        useEffect(()=>{if(!captureReady||!sceneAssetsReady||!capture.current||pilotRan.current)return
          pilotRan.current=true
          if(!${smoke})flow.pause()
          void runRepresentativePilot(capture.current,{...pilotWorld,THREE,pauseGameplay:()=>flow.pause()},${JSON.stringify({ prefix, seed, smoke, expectedEmbeddedImages, expectedModels: embeddedImages.length,
            ...(recoverySource ? { recovery: { missingSlots, maxAttempts } } : {}) })},pilotTelemetry)
            .catch(e=>fetch(${JSON.stringify(prefix + 'failure')},{method:'POST',body:String(e.stack??e)}))
        },[captureReady,sceneAssetsReady])
        const settings = <SettingsPanel`).replace('<Canvas shadows', '<Canvas onCreated={r=>{pilotWorld=r}} shadows')
    },
    configureServer(instance) {
      instance.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith(prefix)) return next()
        const action = req.url.slice(prefix.length)
        if (req.method === 'GET' && action === 'until-ready') {
          release = () => { if (!res.writableEnded) { res.setHeader('Content-Type', 'image/svg+xml'); res.end('<svg xmlns="http://www.w3.org/2000/svg"/>') } }
          if (done) release()
          return
        }
        if (req.method !== 'POST' || req.headers.origin !== origin || !['metadata', 'image', 'finish', 'failure', ...(smoke ? ['gameplay'] : [])].includes(action) || busy || done) {
          res.statusCode = 400; res.end('Invalid, concurrent or completed request'); return
        }
        busy = true
        try {
          checkRecoveryBudget()
          if (action === 'image' || action === 'gameplay') {
            if (action === 'image' && (!metadata || attempts >= maxAttempts)) throw Error('Missing metadata or attempt limit')
            if (action === 'image') attempts++
            const used = walk(output).reduce((n, p) => n + statSync(p).size, 0)
            if (used > diskLimit - 32 * 1024 ** 2) throw Error('Disk bound exceeded')
            let bytes = 0
            const limiter = new Transform({ transform(chunk, _encoding, callback) {
              bytes += chunk.length; callback(bytes > 8 * 1024 ** 2 ? Error('Frame exceeds 8 MiB') : null, chunk)
            } })
            await pipeline(req, limiter, createWriteStream(join(output, action === 'gameplay' ? 'gameplay.png' : 'incoming.png'), { flags: 'wx' }))
            if (action === 'gameplay') { res.end('{}'); return }
            const frame = metadata; metadata = null
            const result = await requestWorker(frame)
            res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(result))
          } else {
            const chunks = []; let bytes = 0
            for await (const chunk of req) { bytes += chunk.length; if (bytes > 256 * 1024) throw Error('Metadata too large'); chunks.push(chunk) }
            const text = Buffer.concat(chunks).toString()
            if (action === 'metadata') {
              if (metadata) throw Error('Unconsumed metadata')
              metadata = JSON.parse(text); res.end('{}')
            } else {
              const capture = action === 'failure' ? { failure: text } : JSON.parse(text)
              capture.protectedFilesUnchanged = (await Promise.all(Object.entries(protectedHashes).map(async ([p, hash]) => await fileHash(p) === hash))).every(Boolean)
              if (recoverySource) {
                capture.sourceFilesUnchanged = walk(recoverySource).length === Object.keys(sourceHashes).length
                for (const [path, hash] of Object.entries(sourceHashes)) {
                  if (!existsSync(path) || await fileHash(path) !== hash) capture.sourceFilesUnchanged = false
                }
                capture.cumulativeAttempts = sourceExecution.report.capture.attempts + attempts
                capture.cumulativeSecondsBeforeAudit = sourceSeconds + (Date.now() - runStarted) / 1000
              }
              const result = await requestWorker({ finish: true, capture })
              if (smoke) {
                // Never mark the six-frame manifest complete or change dataset quotas.
                const manifest = JSON.parse(readFileSync(join(output, 'manifest.json'), 'utf8'))
                const exported = result.report.accepted + result.report.rejected
                const healthy = !capture.failure && !capture.assetFallbacks?.length && !capture.glErrors?.length
                  && !capture.cspViolations?.length && capture.boundsUnchanged && capture.protectedFilesUnchanged
                  && capture.textureAudit?.complete && capture.gameplay && attempts === 6 && exported === 6
                result.status = healthy ? 'smoke-complete' : 'smoke-failed'
                result.runKind = 'capture-smoke-only'; result.manifestStatus = manifest.status
              }
              done = true; res.end(JSON.stringify(result)); release?.(); resolveCompletion(result)
            }
          }
        } catch (error) {
          res.statusCode = 500; res.end(String(error.stack ?? error))
          writeFileSync(join(output, 'failure.txt'), String(error.stack ?? error))
          resolveCompletion({ status: 'failed', error: String(error) })
        } finally { busy = false }
      })
    },
  }],
})
  await server.listen()
  child = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--user-data-dir=' + resolve('node_modules/.tmp/sz05b2/edge-' + nonce), '--window-size=1306,813', '--force-device-scale-factor=1',
    '--screenshot=' + join(output, 'startup.png'), origin + '/?runtime=hosted'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
  const log = createWriteStream(join(output, 'browser.log'), { flags: 'wx' })
  let logBytes = 0
  child.stderr.on('data', chunk => { if (logBytes < 1024 ** 2) { log.write(chunk.subarray(0, 1024 ** 2 - logBytes)); logBytes += chunk.length } })
  child.stderr.on('end', () => log.end())
  child.once('error', error => resolveCompletion({ status: 'failed', error: String(error) }))
  child.once('exit', code => { if (!done) resolveCompletion({ status: 'failed', error: 'Browser exited before completion: ' + code }) })
  const result = await completion
  writeFileSync(join(output, 'execution.json'), JSON.stringify({ ...result, executionSeconds: (Date.now() - runStarted) / 1000,
    storageBytes: walk(output).reduce((n, p) => n + statSync(p).size, 0),
    ...(recoverySource ? { cumulativeExecutionSeconds: sourceSeconds + (Date.now() - runStarted) / 1000,
      cumulativeStorageBytes: sourceBytes + walk(output).reduce((n, p) => n + statSync(p).size, 0),
      originalPilotFilesUnchanged: result.report?.capture?.sourceFilesUnchanged === true } : {}) }, null, 2), { flag: 'wx' })
  console.log(JSON.stringify({ output: relative(root, output), ...result }, null, 2))
  if (result.status !== (smoke ? 'smoke-complete' : 'complete')) process.exitCode = 1
} finally {
  clearTimeout(timer); release?.()
  if (child && child.exitCode === null) child.kill()
  worker.stdin.end(); worker.kill(); lines.close()
  await server?.close()
}
