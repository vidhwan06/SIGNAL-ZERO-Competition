import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import { createDatasetZip, type DatasetArchiveFrame, type DatasetManifest, validateDatasetArchive } from './vision-export'

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const positiveRow = '0 0.500000 0.500000 0.250000 0.300000'
const frames: DatasetArchiveFrame[] = [
  { imagePath: 'images/train/image-0000.png', annotationPath: 'labels/train/image-0000.txt', image: png, annotation: positiveRow },
  { imagePath: 'images/test/image-0001.png', annotationPath: 'labels/test/image-0001.txt', image: png, annotation: '' },
]
const manifest: DatasetManifest = {
  format: 'SIGNAL-ZERO-AURA-VISION-v1', status: 'complete', task: 'settlement/building detection', classNames: ['building'],
  inferenceInputs: 'RGB PNG files only.', seed: 7, requestedImageCount: 2, completedImageCount: 2,
  resolution: { width: 640, height: 640 }, splitPolicy: 'fixture', compositionCoverage: { negative: 1 },
  frames: [
    { image: frames[0].imagePath, annotation: frames[0].annotationPath, captureSeed: 10, split: 'train', sceneGroup: 0, requestedComposition: 'positive', retry: 0, resolution: { width: 640, height: 640 }, camera: {}, scene: {}, visibleBuildingCount: 1, labels: [{ class: 'building', yolo: [.5, .5, .25, .3], clipped: false, visibleSampleFraction: 1 }] },
    { image: frames[1].imagePath, annotation: frames[1].annotationPath, captureSeed: 11, split: 'test', sceneGroup: 1, requestedComposition: 'negative', retry: 0, resolution: { width: 640, height: 640 }, camera: {}, scene: {}, visibleBuildingCount: 0, labels: [] },
  ],
}

describe('AURA dataset ZIP export', () => {
  it('packages every image, matching label, empty negative annotation, manifest and YOLO config in one archive', async () => {
    const blob = await createDatasetZip(frames, manifest), entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const names = Object.keys(entries).sort()
    expect(names).toEqual([
      'classes.txt', 'dataset.yaml', 'images/test/image-0001.png', 'images/train/image-0000.png', 'labels/test/image-0001.txt', 'labels/train/image-0000.txt', 'manifest.json',
    ].sort())
    expect(Array.from(entries['images/train/image-0000.png'])).toEqual(Array.from(png))
    expect(new TextDecoder().decode(entries['labels/train/image-0000.txt'])).toBe(positiveRow)
    expect(new TextDecoder().decode(entries['labels/test/image-0001.txt'])).toBe('')
    expect(new TextDecoder().decode(entries['dataset.yaml'])).toContain('val: images/validation')
    expect(JSON.parse(new TextDecoder().decode(entries['manifest.json'])).frames).toHaveLength(2)
  })

  it('rejects missing/mismatched labels and non-empty negative annotations before export', async () => {
    const files = [
      { path: frames[0].imagePath, data: png }, { path: frames[0].annotationPath, data: positiveRow },
      { path: frames[1].imagePath, data: png }, { path: frames[1].annotationPath, data: positiveRow },
      { path: 'dataset.yaml', data: 'path: .\ntrain: images/train\nval: images/validation\ntest: images/test\nnames:\n  0: building\n' },
      { path: 'classes.txt', data: 'building\n' }, { path: 'manifest.json', data: JSON.stringify(manifest) },
    ]
    await expect(validateDatasetArchive(files, manifest)).rejects.toThrow(/Negative image/)
    await expect(validateDatasetArchive(files.filter(file => file.path !== frames[0].annotationPath), manifest)).rejects.toThrow(/Missing image or YOLO label/)
  })

  it('rejects archive entries whose label path does not correspond to the image split/name', async () => {
    const invalidManifest = { ...manifest, frames: manifest.frames.map(frame => ({ ...frame, annotation: frame.annotation.replace('image-0000.txt', 'wrong.txt') })) }
    await expect(createDatasetZip(frames, invalidManifest)).rejects.toThrow(/Image\/label split or filename mismatch/)
  })

  it('never serializes ambiguous frames as negative training examples', async () => {
    const invalid: DatasetManifest = { ...manifest, frames: manifest.frames.map(frame => ({ ...frame, annotationPolicy: 'projected-triangles-amodal-v2', annotationStatus: 'ambiguous' })) }
    await expect(createDatasetZip(frames, invalid)).rejects.toThrow(/Ambiguous frame/)
  })

  it('requires explicit consistent status for the new annotation contract, preserving legacy re-export', async () => {
    const invalid: DatasetManifest = { ...manifest, frames: manifest.frames.map(frame => ({ ...frame, annotationPolicy: 'projected-triangles-amodal-v2' })) }
    await expect(createDatasetZip(frames, invalid)).rejects.toThrow(/annotation review status/)
    const repaired: DatasetManifest = { ...invalid, frames: invalid.frames.map(frame => ({ ...frame, annotationStatus: frame.visibleBuildingCount ? 'positive' : 'negative' })) }
    await expect(createDatasetZip(frames, repaired)).resolves.toBeInstanceOf(Blob)
  })
})
