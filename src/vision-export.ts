import { unzipSync, zipSync } from 'fflate'

export type DatasetManifestFrame = {
  image: string
  annotation: string
  captureSeed: number
  split: 'train' | 'validation' | 'test'
  sceneGroup: number
  requestedComposition: string
  retry: number
  resolution: { width: number; height: number }
  camera: unknown
  scene: unknown
  visibleBuildingCount: number
  annotationPolicy?: string
  annotationStatus?: 'positive' | 'negative' | 'ambiguous'
  labels: Array<{ class: 'building'; yolo: number[]; clipped: boolean; visibleSampleFraction: number }>
}
export type DatasetManifest = {
  format: string
  status: string
  task: string
  classNames: string[]
  inferenceInputs: string
  seed: number
  requestedImageCount: number
  completedImageCount: number
  resolution: { width: number; height: number }
  splitPolicy: string
  compositionCoverage: Record<string, number>
  frames: DatasetManifestFrame[]
}
export type DatasetArchiveFile = { path: string; data: Blob | string | Uint8Array }
export type DatasetArchiveFrame = { imagePath: string; annotationPath: string; image: Blob | Uint8Array; annotation: string }

export const YOLO_DATASET_YAML = [
  'path: .',
  'train: images/train',
  'val: images/validation',
  'test: images/test',
  'names:',
  '  0: building',
  '',
].join('\n')

function isPng(bytes: Uint8Array) {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
}

async function bytesOf(data: DatasetArchiveFile['data']) {
  if (typeof data === 'string') return new TextEncoder().encode(data)
  if (data instanceof Uint8Array) return data
  return new Uint8Array(await data.arrayBuffer())
}

export async function validateDatasetArchive(files: DatasetArchiveFile[], manifest: DatasetManifest) {
  const fileMap = new Map<string, DatasetArchiveFile>()
  for (const file of files) {
    if (!file.path || file.path.startsWith('/') || file.path.includes('..') || file.path.includes('\\') || fileMap.has(file.path)) throw new Error(`Invalid or duplicate archive path: ${file.path}`)
    fileMap.set(file.path, file)
  }
  if (manifest.status !== 'complete' || manifest.completedImageCount !== manifest.requestedImageCount || manifest.frames.length !== manifest.requestedImageCount) throw new Error('Dataset manifest is incomplete')
  const jsonFile = fileMap.get('manifest.json')
  if (!jsonFile || JSON.stringify(JSON.parse(new TextDecoder().decode(await bytesOf(jsonFile.data)))) !== JSON.stringify(manifest)) throw new Error('Archive manifest is missing or does not match the dataset')
  const yamlFile = fileMap.get('dataset.yaml'), classesFile = fileMap.get('classes.txt')
  if (!yamlFile || !classesFile || new TextDecoder().decode(await bytesOf(yamlFile.data)) !== YOLO_DATASET_YAML || new TextDecoder().decode(await bytesOf(classesFile.data)) !== 'building\n') throw new Error('Archive is missing or has invalid YOLO configuration files')

  const expected = new Set(['manifest.json', 'dataset.yaml', 'classes.txt']), sceneGroups = new Map<number, string>()
  const splitCounts = { train: 0, validation: 0, test: 0 }
  for (const frame of manifest.frames) {
    if (frame.annotationStatus === 'ambiguous') throw new Error(`Ambiguous frame cannot be exported as training data: ${frame.image}`)
    if (frame.annotationPolicy && (frame.annotationStatus !== (frame.visibleBuildingCount ? 'positive' : 'negative'))) throw new Error(`Missing or inconsistent annotation review status: ${frame.image}`)
    const imageParts = frame.image.split('/'), annotationParts = frame.annotation.split('/')
    const imageName = imageParts[imageParts.length - 1] ?? '', annotationName = annotationParts[annotationParts.length - 1] ?? ''
    if (frame.image !== `images/${frame.split}/${imageName}` || frame.annotation !== `labels/${frame.split}/${annotationName}` || !imageName.endsWith('.png') || annotationName !== imageName.replace(/\.png$/i, '.txt')) throw new Error(`Image/label split or filename mismatch: ${frame.image}`)
    if (expected.has(frame.image) || expected.has(frame.annotation)) throw new Error(`Duplicate frame path: ${frame.image}`)
    expected.add(frame.image); expected.add(frame.annotation); splitCounts[frame.split]++
    const previousSplit = sceneGroups.get(frame.sceneGroup)
    if (previousSplit && previousSplit !== frame.split) throw new Error(`Scene group ${frame.sceneGroup} leaks across dataset splits`)
    sceneGroups.set(frame.sceneGroup, frame.split)
    const imageFile = fileMap.get(frame.image), labelFile = fileMap.get(frame.annotation)
    if (!imageFile || !labelFile) throw new Error(`Missing image or YOLO label for ${frame.image}`)
    if (!isPng(await bytesOf(imageFile.data))) throw new Error(`Invalid PNG data for ${frame.image}`)
    const labelText = new TextDecoder().decode(await bytesOf(labelFile.data)), rows = labelText.length ? labelText.trim().split(/\r?\n/) : []
    if (frame.visibleBuildingCount === 0 && labelText !== '') throw new Error(`Negative image must have an empty annotation: ${frame.annotation}`)
    if (rows.length !== frame.visibleBuildingCount || rows.length !== frame.labels.length) throw new Error(`Label count mismatch for ${frame.image}`)
    for (const [rowIndex, row] of rows.entries()) {
      const values = row.trim().split(/\s+/).map(Number), [classId, x, y, width, height] = values
      if (values.length !== 5 || classId !== 0 || !values.every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1 || width <= 0 || width > 1 || height <= 0 || height > 1 || x - width / 2 < -1e-6 || x + width / 2 > 1 + 1e-6 || y - height / 2 < -1e-6 || y + height / 2 > 1 + 1e-6) throw new Error(`Invalid YOLO annotation row: ${frame.annotation}`)
      const groundTruth = frame.labels[rowIndex]?.yolo
      if (!groundTruth || groundTruth.length !== 4 || groundTruth.some((value, index) => Math.abs(value - values[index + 1]) > 1.1e-6)) throw new Error(`Annotation does not match manifest ground truth: ${frame.annotation}`)
    }
  }
  if (manifest.requestedImageCount >= 50) {
    if (manifest.requestedImageCount % 10 !== 0) throw new Error('Pilot split size must be divisible by ten')
    const groups = manifest.requestedImageCount / 10
    const expectedTrain = Math.floor(groups * .7) * 10, expectedValidation = Math.floor(groups * .2) * 10
    if (splitCounts.train !== expectedTrain || splitCounts.validation !== expectedValidation || splitCounts.test !== manifest.requestedImageCount - expectedTrain - expectedValidation) throw new Error('Dataset split counts do not match the grouped 70/20/10 policy')
  }
  if (fileMap.size !== expected.size || [...fileMap.keys()].some(path => !expected.has(path))) throw new Error('Archive contains unreferenced or missing files')
  return { images: manifest.frames.length, labels: manifest.frames.length, splitCounts }
}

export async function createDatasetZip(frames: DatasetArchiveFrame[], manifest: DatasetManifest) {
  const files: DatasetArchiveFile[] = [
    ...frames.flatMap(frame => [{ path: frame.imagePath, data: frame.image }, { path: frame.annotationPath, data: frame.annotation }]),
    { path: 'dataset.yaml', data: YOLO_DATASET_YAML },
    { path: 'classes.txt', data: 'building\n' },
    { path: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
  ]
  await validateDatasetArchive(files, manifest)
  const entries: Record<string, Uint8Array> = Object.create(null)
  for (const file of files) entries[file.path] = await bytesOf(file.data)
  const archive = zipSync(entries, { level: 0 })
  const copy = new Uint8Array(archive.length); copy.set(archive)
  const archiveBuffer = new ArrayBuffer(copy.byteLength); new Uint8Array(archiveBuffer).set(copy)
  const blob = new Blob([archiveBuffer], { type: 'application/zip' })
  await validateDatasetZip(blob, manifest)
  return blob
}

export async function validateDatasetZip(blob: Blob, manifest: DatasetManifest) {
  const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const files = Object.entries(entries).map(([path, data]) => ({ path, data }))
  return validateDatasetArchive(files, manifest)
}
