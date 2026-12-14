import { useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WORLD_LIGHTING } from './atmosphere'
import { disposeLoadedPlant, generateFoothillForest, generateVegetation, plantScale, preparePlantModel, selectVegetationAsset, VEGETATION_ASSETS, VEGETATION_PATHS, type Plant, type PlantModel } from './vegetation'

const FOOTHILL_TILE = 256
const FOREST_CELL = 42
const FOOTHILL_ALPHA = .38

/** Two source-model views for fixed orthogonal cards outside the flight grid. */
function bakeFoothillViews(renderer: THREE.WebGLRenderer, model: PlantModel, lightingScene?: THREE.Scene) {
  const tile = FOOTHILL_TILE, target = new THREE.WebGLRenderTarget(tile * 2, tile, { depthBuffer: true })
  target.texture.colorSpace = THREE.SRGBColorSpace
  target.texture.generateMipmaps = true; target.texture.minFilter = THREE.LinearMipmapLinearFilter
  const frame = Math.hypot(model.height, model.radius * 2) * 1.08
  const scene = new THREE.Scene(), center = new THREE.Vector3(0, model.height / 2, 0)
  const camera = new THREE.OrthographicCamera(-frame / 2, frame / 2, frame / 2, -frame / 2, .01, frame * 8)
  scene.environment = lightingScene?.environment ?? null; scene.environmentIntensity = WORLD_LIGHTING.environmentIntensity
  scene.add(new THREE.AmbientLight('#dce6df', WORLD_LIGHTING.ambient), new THREE.HemisphereLight('#c8d9db', '#48523a', WORLD_LIGHTING.hemisphere))
  const sun = new THREE.DirectionalLight('#f0e9d8', WORLD_LIGHTING.directional); sun.position.set(...WORLD_LIGHTING.direction); scene.add(sun)
  model.parts.forEach(part => scene.add(new THREE.Mesh(part.geometry, part.material)))
  const previous = renderer.getRenderTarget(), clearColor = renderer.getClearColor(new THREE.Color()), clearAlpha = renderer.getClearAlpha()
  const viewport = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4()), scissorTest = renderer.getScissorTest(), autoClear = renderer.autoClear
  const alpha = new Uint8Array(tile * tile * 2)
  try {
    renderer.setRenderTarget(target); renderer.setScissorTest(false); renderer.setClearColor(0x000000, 0); renderer.clear()
    renderer.autoClear = false
    for (let view = 0; view < 2; view++) {
      camera.position.set(view * frame * 3, 0, (1 - view) * frame * 3).add(center)
      camera.lookAt(center); camera.updateMatrixWorld(true)
      // Renderer.setViewport/setScissor apply the *screen* DPR, even for
      // offscreen draws in r170. Target viewports are already physical pixels.
      target.viewport.set(view * tile, 0, tile, tile)
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    }
    target.viewport.set(0, 0, tile * 2, tile)
    const pixels = new Uint8Array(alpha.length * 4)
    renderer.readRenderTargetPixels(target, 0, 0, tile * 2, tile, pixels)
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3]
  } catch (error) { target.dispose(); throw error } finally {
    renderer.setRenderTarget(previous); renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(scissorTest)
    renderer.setClearColor(clearColor, clearAlpha); renderer.autoClear = autoClear
  }
  return { target, frame, alpha }
}

function applyCutoutRaycast(mesh: THREE.InstancedMesh, visibleAt: (uv: THREE.Vector2) => boolean) {
  const raycast = mesh.raycast.bind(mesh)
  mesh.raycast = (raycaster, intersections) => {
    const candidates: THREE.Intersection[] = []
    raycast(raycaster, candidates)
    for (const hit of candidates) if (hit.uv && visibleAt(hit.uv)) intersections.push(hit)
  }
}

/** Read each leaf mask once and share the UV test across its spatial batches. */
function readLeafCutout(material: THREE.Material | THREE.Material[]) {
  if (!(material instanceof THREE.MeshStandardMaterial) || !material.map || !material.alphaTest || typeof document === 'undefined') return
  const texture = material.map, image = texture.image
  if (!image?.width || !image.height) return
  const { width, height } = image
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) { console.warn('Leaf cutout unavailable for geometric visibility'); return }
  context.drawImage(image, 0, 0)
  const rgba = context.getImageData(0, 0, width, height).data
  const alpha = new Uint8Array(width * height), uv = new THREE.Vector2()
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]
  texture.updateMatrix()
  return (point: THREE.Vector2) => {
    texture.transformUv(uv.copy(point))
    const x = Math.min(width - 1, Math.floor(uv.x * width)), y = Math.min(height - 1, Math.floor(uv.y * height))
    return alpha[y * width + x] >= 255 * material.alphaTest
  }
}

export function createVegetationRenderer(renderer: THREE.WebGLRenderer, models: (PlantModel | null)[], lightingScene?: THREE.Scene, foothills: Plant[] = []) {
  const group = new THREE.Group(), available = models.map(Boolean)
  group.name = 'Forest vegetation'
  const owned: { dispose: () => void }[] = []
  const cells = new Map<string, { asset: number; plants: Plant[] }>()
  const apron = new Map<number, Plant[]>()
  const dummy = new THREE.Object3D()
  for (const plant of generateVegetation()) {
    const asset = selectVegetationAsset(plant.asset, available)
    if (asset === null) continue
    const key = `${Math.floor(plant.x / FOREST_CELL)},${Math.floor(plant.z / FOREST_CELL)},${asset}`
    let cell = cells.get(key)
    if (!cell) { cell = { asset, plants: [] }; cells.set(key, cell) }
    cell.plants.push(plant)
  }
  for (const plant of foothills) {
    const asset = selectVegetationAsset(plant.asset, available)
    if (asset === null) continue
    let plants = apron.get(asset)
    if (!plants) { plants = []; apron.set(asset, plants) }
    plants.push(plant)
  }
  const addBatch = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], plants: Plant[], model: PlantModel, frame?: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, plants.length)
    owned.push(mesh)
    plants.forEach((plant, index) => {
      const scale = plantScale(plant, model)
      dummy.position.set(plant.x, plant.y - .075 + (frame ? model.height * scale / 2 : 0), plant.z)
      dummy.rotation.set(0, plant.yaw, 0)
      dummy.scale.setScalar(scale * (frame ?? 1))
      dummy.updateMatrix(); mesh.setMatrixAt(index, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.userData.auraOccluder = true
    group.add(mesh)
    return mesh
  }
  const dispose = () => {
    owned.forEach(item => item.dispose())
    owned.length = 0
    group.clear()
  }
  try {
    const cutouts = models.map(model => model?.parts.map(part => readLeafCutout(part.material)))
    for (const { asset, plants } of cells.values()) {
      const model = models[asset]!
      model.parts.forEach((part, index) => {
        const mesh = addBatch(part.geometry, part.material, plants, model)
        const visibleAt = cutouts[asset]?.[index]
        if (visibleAt) applyCutoutRaycast(mesh, visibleAt)
        // Terrain carries a continuous tree shadow. Trees still receive regular scene shadows.
        mesh.receiveShadow = true
      })
    }
    for (const [asset, plants] of apron) {
      const model = models[asset]!, { target, frame, alpha } = bakeFoothillViews(renderer, model, lightingScene)
      owned.push(target)
      const planes = [new THREE.PlaneGeometry(1, 1), new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2)]
      const geometry = mergeGeometries(planes.map((plane, view) => {
        const uv = plane.getAttribute('uv')
        for (let i = 0; i < uv.count; i++) uv.setX(i, (view + .008 + uv.getX(i) * .984) / 2)
        return plane
      }))
      planes.forEach(plane => plane.dispose())
      owned.push(geometry)
      const material = new THREE.MeshBasicMaterial({ map: target.texture, alphaTest: FOOTHILL_ALPHA, side: THREE.DoubleSide })
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          vec4 sampledDiffuseColor = texture2D(map, vMapUv);
          sampledDiffuseColor.rgb /= max(sampledDiffuseColor.a, .35);
          diffuseColor *= sampledDiffuseColor;`)
      }
      owned.push(material)
      const mesh = addBatch(geometry, material, plants, model, frame)
      applyCutoutRaycast(mesh, uv => {
        const x = Math.min(FOOTHILL_TILE * 2 - 1, Math.floor(uv.x * FOOTHILL_TILE * 2))
        const y = Math.min(FOOTHILL_TILE - 1, Math.floor(uv.y * FOOTHILL_TILE))
        return alpha[y * FOOTHILL_TILE * 2 + x] >= 255 * FOOTHILL_ALPHA
      })
    }
    return { group, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}

/** Readiness follows asset loading and the completed static batches. */
export function Vegetation({ onReady }: { onReady: () => void }) {
  const { gl, scene } = useThree(), [forest, setForest] = useState<ReturnType<typeof createVegetationRenderer> | null>(null)
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  useEffect(() => {
    let cancelled = false, rendering: ReturnType<typeof createVegetationRenderer> | null = null
    const loaded: PlantModel[] = [], loader = new GLTFLoader()
    void Promise.all(VEGETATION_PATHS.map(async (path, index) => {
      let root: THREE.Group | null = null
      try {
        root = (await loader.loadAsync(path)).scene
        if (cancelled) { disposeLoadedPlant(root); return null }
        const model = preparePlantModel(root); loaded.push(model)
        if (import.meta.env.DEV) console.info('[ASTRA vegetation]', VEGETATION_ASSETS[index], { min: model.bounds.min.toArray(), max: model.bounds.max.toArray(), height: model.height, radius: model.radius })
        return model
      } catch (error) { if (root) disposeLoadedPlant(root); console.warn(`[SZ-04R.2] ${path} unavailable; selecting surviving vegetation`, error); return null }
    })).then(models => {
      if (cancelled) return
      try { rendering = createVegetationRenderer(gl, models, scene, generateFoothillForest()); setForest(rendering) }
      catch (error) { rendering?.dispose(); loaded.forEach(model => model.dispose()); console.error('[SZ-04R.2] Vegetation renderer unavailable', error); readyRef.current() }
    })
    return () => { cancelled = true; rendering?.dispose(); loaded.forEach(model => model.dispose()) }
  }, [gl, scene])
  useEffect(() => { if (forest) readyRef.current() }, [forest])
  return forest ? <primitive object={forest.group} dispose={null} /> : null
}
