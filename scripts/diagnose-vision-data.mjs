// Bounded real-render diagnostic. No environment changes, inference or dataset export.
// node scripts/diagnose-vision-data.mjs runs/aura-vision/sz05b1-diagnostic
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

const output = resolve(process.argv[2] ?? 'runs/aura-vision/sz05b1-diagnostic')
if (existsSync(output)) throw Error('Refusing an existing diagnostic destination: ' + output)
const evidence = JSON.parse(readFileSync('runs/aura-vision/astra-settlements-20261213/pass10/result.json', 'utf8'))
const poses = ['spawn', 'low-flight', 'high-recon', 'settlement', 'relay', 'roof', 'west', 'south',
  'kelagur-low', 'kelagur-high', 'west-low', 'west-high', 'ridge-low', 'ridge-high',
  'river', 'woodland', 'stream', 'bank'].map(name => ({ ...evidence.captures[name].pose, name }))
const sites = evidence.bounds.map(({ position }) => position)
sites.forEach(({ x, y, z }, i) => {
  const name = ['kelagur', 'west', 'ridge'][i], f = i === 2 ? -1 : 1
  poses.push({ name: name + '-medium', position: [x + 8, y + 12, z + f * 22], target: [x, y + 1, z], fov: 52 })
  const offset = Math.hypot(14, 6) * Math.tan(26 * Math.PI / 180) * 16 / 9 * .97
  poses.push({ name: name + '-edge', position: [x - offset, y + 7, z + 14], target: [x - offset, y + 1, z], fov: 52 })
})
if (poses.length !== 24) throw Error('Diagnostic must contain exactly 24 frames')
const executable = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
if (!executable) throw Error('Existing Microsoft Edge installation not found; no download attempted')
mkdirSync(output, { recursive: true })
const protectedScript = 'scripts/inspect-environment-assets.mjs'
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const originalScriptHash = hash(protectedScript)
const nonce = randomUUID(), prefix = '/sz05b1-' + nonce + '/', port = 5187, origin = 'http://127.0.0.1:' + port
let release, done = false, failure = null, child, timer
const client = `
let diagnosticWorld
localStorage.setItem('signal-zero.preferences.v1', JSON.stringify({reducedMotion:true}))
const diagnosticSend = async(name, body) => {
  const res = await fetch(${JSON.stringify(prefix)} + name, {method:'POST',body})
  if (!res.ok) throw Error('Diagnostic write failed: ' + res.status)
}
async function runVisionDiagnostic(api) {
  const {scene,gl}=diagnosticWorld
  const poses=${JSON.stringify(poses)}
  const bounds=()=>{const a=[];scene.traverse(o=>{if(o.userData.auraBuilding)a.push({legacy:new THREE.Box3().setFromObject(o),tight:new THREE.Box3().setFromObject(o,true)})});return a}
  const before=bounds(), frames=[], previews=[]
  const overlay=async(blob,boxes,title)=>{
    const canvas=document.createElement('canvas'); canvas.width=1280; canvas.height=720
    const ctx=canvas.getContext('2d'),bitmap=await createImageBitmap(blob)
    ctx.drawImage(bitmap,0,0);bitmap.close();ctx.lineWidth=2;ctx.font='15px monospace'
    for(const {box,color,text} of boxes){
      if(!box)continue
      const x=(box.x-box.width/2)*1280,y=(box.y-box.height/2)*720
      ctx.strokeStyle=ctx.fillStyle=color;ctx.strokeRect(x,y,box.width*1280,box.height*720)
      ctx.fillText(text,Math.max(2,x),Math.max(32,y-5))
    }
    ctx.fillStyle='#111c';ctx.fillRect(0,0,1280,24);ctx.fillStyle='white';ctx.fillText(title,6,17)
    const png=await new Promise(r=>canvas.toBlob(r,'image/png'))
    return {canvas,png}
  }
  for(const pose of poses){
    const frame=await api.render(pose,1280,720,{ambient:WORLD_LIGHTING.ambient,directional:WORLD_LIGHTING.directional,direction:WORLD_LIGHTING.direction,foliageSeed:1729},true)
    if(!frame.training)throw Error('Missing repaired annotation contract')
    const {training}=frame
    await diagnosticSend(pose.name+'.png',frame.blob)
    const old=await overlay(frame.blob,frame.buildings.map(({box})=>({box,color:'#ff5555',text:'historical bounds'})),pose.name+' | BEFORE: historical capture bounds')
    const repaired=await overlay(frame.blob,[...training.labels.map(({box,buildingIndex})=>({box,color:'#55ff77',text:'owner '+buildingIndex})),...training.candidates.map(({box,reason})=>({box,color:'#ffc044',text:'REVIEW: '+reason}))],pose.name+' | AFTER: '+training.status)
    await diagnosticSend(pose.name+'-before.png',old.png)
    await diagnosticSend(pose.name+'-after.png',repaired.png)
    if(training.status!=='ambiguous')await diagnosticSend(pose.name+'.txt',training.labels.map(({box})=>formatYoloBox(box)).join('\\n'))
    frames.push({name:pose.name,pose,historical:frame.buildings,training})
    previews.push({old:old.canvas,repaired:repaired.canvas,name:pose.name,status:training.status})
    await new Promise(r=>requestAnimationFrame(r))
  }
  const sheet=document.createElement('canvas');sheet.width=1280;sheet.height=24*110
  const ctx=sheet.getContext('2d');ctx.fillStyle='#111';ctx.fillRect(0,0,sheet.width,sheet.height)
  previews.forEach((p,i)=>{ctx.drawImage(p.old,0,i*110,192,108);ctx.drawImage(p.repaired,192,i*110,192,108);ctx.fillStyle='white';ctx.font='16px monospace';ctx.fillText(p.name+' | '+p.status,400,i*110+24)})
  await diagnosticSend('sheet.png',await new Promise(r=>sheet.toBlob(r,'image/png')))
  const after=bounds()
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Capture changed building bounds')
  const ctxGL=gl.getContext(),debug=ctxGL.getExtension('WEBGL_debug_renderer_info')
  await diagnosticSend('result.json',JSON.stringify({kind:'SZ-05B.1 diagnostic only; not training data',frames,boundsBefore:before,boundsAfter:after,lighting:WORLD_LIGHTING,adapter:debug?ctxGL.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unavailable',browser:navigator.userAgent,glError:ctxGL.getError(),render:api.rendererInfo()},null,2))
}
`
const server = await createServer({
  root: process.cwd(), cacheDir: 'node_modules/.tmp/sz05b1/cache', clearScreen: false,
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, cors: false, watch: null },
  plugins: [{
    name: 'sz05b1-bounded-diagnostic', enforce: 'pre',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('<body>', '<body><img style="display:none" src="' + prefix + 'until-ready">') },
    transform(source, id) {
      if (!id.endsWith('/src/App.tsx')) return
      if (!source.includes('const settings = <SettingsPanel') || !source.includes('<Canvas shadows')) throw Error('Capture fixture insertion points changed')
      return client + source.replace('const settings = <SettingsPanel', `
        useEffect(()=>{if(flow.getSnapshot().screen==='menu'){flow.begin();flow.launch()}},[flow])
        const diagnosticRan=useRef(false)
        useEffect(()=>{if(!captureReady||!sceneAssetsReady||!capture.current||diagnosticRan.current)return
          diagnosticRan.current=true
          void runVisionDiagnostic(capture.current).catch(e=>diagnosticSend('failure.txt',e.stack??String(e)))
        },[captureReady,sceneAssetsReady])
        const settings = <SettingsPanel`).replace('<Canvas shadows', '<Canvas onCreated={r=>{diagnosticWorld=r}} shadows')
    },
    configureServer(instance) {
      instance.middlewares.use((req, res, next) => {
        if (!req.url.startsWith(prefix)) return next()
        const name = req.url.slice(prefix.length)
        if (req.method === 'GET' && name === 'until-ready') {
          release = () => { if (!res.writableEnded) { res.setHeader('Content-Type', 'image/svg+xml'); res.end('<svg xmlns="http://www.w3.org/2000/svg"/>') } }
          if (done) release()
          return
        }
        if (req.method !== 'POST' || req.headers.origin !== origin || !/^[a-z0-9-]+\.(png|json|txt)$/.test(name)) { res.statusCode = 400; res.end(); return }
        const chunks = []; let bytes = 0
        req.on('data', chunk => { bytes += chunk.length; if (bytes > 20 * 1024 * 1024) req.destroy(); else chunks.push(chunk) })
        req.on('end', () => {
          const body = Buffer.concat(chunks)
          writeFileSync(join(output, name), body, { flag: 'wx' }); res.end('ok')
          if (name === 'result.json' || name === 'failure.txt') {
            failure = name === 'failure.txt' ? body.toString() : null
            done = true; release?.()
          }
        })
      })
    },
  }],
})
try {
  await server.listen()
  child = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--user-data-dir=' + resolve('node_modules/.tmp/sz05b1/edge-' + nonce), '--window-size=1306,813', '--force-device-scale-factor=1',
    '--screenshot=' + join(output, 'gameplay.png'), origin + '/?runtime=hosted'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', data => { stderr = (stderr + data).slice(-5000) })
  timer = setTimeout(() => child.kill(), 240000)
  const code = await new Promise((res, rej) => { child.once('error', rej); child.once('exit', res) })
  if (code !== 0 || !done || failure) throw Error(JSON.stringify({ code, done, failure, stderr }))
  if (hash(protectedScript) !== originalScriptHash) throw Error('Protected operator script changed')
  const report = JSON.parse(readFileSync(join(output, 'result.json'), 'utf8'))
  const objects = report.frames.flatMap(f => [...f.training.labels, ...f.training.candidates])
  const coverage = {
    allThreeHousesLabelled: [0, 1, 2].every(i => report.frames.some(f => f.training.labels.some(b => b.buildingIndex === i))),
    clipped: objects.some(b => b.box?.clipped),
    partialExternalOcclusion: objects.some(b => b.visibleSamples > 0 && b.occludedSamples > 0),
    atLeastTwoNegatives: report.frames.filter(f => f.training.status === 'negative').length >= 2,
  }
  report.protectedScriptSha256 = originalScriptHash
  report.images = report.frames.map(({ name }) => ({ name, sha256: hash(join(output, name + '.png')) }))
  writeFileSync(join(output, 'integrity.json'), JSON.stringify({ protectedScriptSha256: originalScriptHash, images: report.images }, null, 2), { flag: 'wx' })
  writeFileSync(join(output, 'coverage.json'), JSON.stringify({ coverage, operatorAcceptance: 'pending; coverage is not annotation-quality acceptance' }, null, 2), { flag: 'wx' })
  writeFileSync(join(output, 'index.html'), '<!doctype html><meta charset="utf-8"><title>SZ-05B.1 annotation review</title><style>body{background:#15191b;color:white;font:16px sans-serif}img{width:49%}section{margin:24px 0}</style><h1>Historical bounds / repaired annotations</h1><p>Green: proposed label. Amber: ambiguous; no training label exported. Human approval required.</p>' + report.frames.map(({ name, training }) => `<section><h2>${name}: ${training.status}</h2><a href="${name}.png">Original</a><br><img src="${name}-before.png"><img src="${name}-after.png"></section>`).join(''), { flag: 'wx' })
  console.log(JSON.stringify({ output, frames: report.frames.length, statuses: report.frames.reduce((a, f) => { a[f.training.status] = (a[f.training.status] ?? 0) + 1; return a }, {}), coverage, glError: report.glError }, null, 2))
  if (report.glError || !Object.values(coverage).every(Boolean)) process.exitCode = 1
} finally {
  clearTimeout(timer)
  release?.()
  if (child && child.exitCode === null) child.kill()
  await server.close()
}
