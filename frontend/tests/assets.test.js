import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { ASSET_MANIFEST, getAssetEntry, listManifestEntries } from '../src/asset-manifest.js'
import { AssetManager, disposeLoadedValue } from '../src/asset-manager.js'

const repoRoot = resolve(import.meta.dirname, '..', '..')

test('asset manifest classifies verified, procedural, missing, and planned entries accurately', () => {
  assert.ok(ASSET_MANIFEST.verifiedExisting.length > 0)
  assert.ok(ASSET_MANIFEST.procedural.length > 0)
  assert.ok(ASSET_MANIFEST.missingExternal.length > 0)
  assert.ok(ASSET_MANIFEST.plannedFuture.length > 0)

  const ids = new Set()
  for (const entry of listManifestEntries()) {
    assert.ok(entry.id && !ids.has(entry.id), `Duplicate or missing id: ${entry.id}`)
    ids.add(entry.id)
    assert.ok('path' in entry)
    assert.ok('required' in entry)
    assert.ok('loadingStrategy' in entry)
    assert.ok('fallbackStrategy' in entry)
    assert.ok(Array.isArray(entry.animations))
  }

  for (const entry of ASSET_MANIFEST.verifiedExisting) {
    const abs = resolve(repoRoot, entry.workspacePath)
    assert.equal(existsSync(abs), true, `Missing verified asset: ${entry.workspacePath}`)
    assert.equal(statSync(abs).size, entry.sizeBytes, `Size mismatch for ${entry.workspacePath}`)
  }

  for (const entry of [...ASSET_MANIFEST.missingExternal, ...ASSET_MANIFEST.plannedFuture]) {
    assert.equal(entry.path, null, `Nonexistent entry must not expose a runtime path: ${entry.id}`)
    assert.equal(entry.required, false, `Missing/future asset must remain optional: ${entry.id}`)
  }

  const batter = getAssetEntry('batter_model')
  assert.equal(batter.path, '/models/batter.glb')
  assert.equal(batter.required, true)
  assert.deepEqual(batter.animations, ['mixamo.com.001'])
})

test('AssetManager deduplicates concurrent loads, tracks progress, and enforces essential readiness', async () => {
  let calls = 0
  let resolveLoad
  const gltfLoader = {
    loadAsync(url, onProgress) {
      calls++
      assert.equal(url, '/models/batter.glb')
      onProgress({ loaded: 50, total: 100 })
      return new Promise(resolve => { resolveLoad = resolve })
    }
  }

  const manager = new AssetManager({ gltfLoader })
  assert.equal(manager.isEssentialReady(), false)

  const progressEvents = []
  const off = manager.onProgress(evt => progressEvents.push(evt))

  const p1 = manager.load('batter_model')
  const p2 = manager.load('batter_model')
  assert.equal(calls, 1)
  assert.equal(progressEvents.length, 1)
  assert.equal(progressEvents[0].ratio, 0.5)

  const scene = { traverse() {} }
  resolveLoad({ scene, animations: [] })
  const [r1, r2] = await Promise.all([p1, p2])
  off()

  assert.equal(r1, r2)
  assert.equal(r1.status, 'loaded')
  assert.equal(manager.isEssentialReady(), true)

  const cached = await manager.load('batter_model')
  assert.equal(calls, 1)
  assert.equal(cached.value.scene, scene)
})

test('AssetManager distinguishes required failures from optional fallbacks and disposes cleanly', async () => {
  const gltfLoader = {
    async loadAsync(url) {
      if (url.includes('batter')) throw new Error('network error')
      throw new Error('optional missing')
    }
  }
  const manager = new AssetManager({ gltfLoader })

  await assert.rejects(() => manager.load('batter_model'), /network error/)
  assert.equal(manager.isEssentialReady(), false)
  assert.ok(manager.getError('batter_model'))

  const optionalMissing = await manager.load('anim_cover_drive', { fallback: 'STRAIGHT_DRIVE' })
  assert.equal(optionalMissing.status, 'fallback')
  assert.equal(optionalMissing.fallbackUsed, true)
  assert.equal(optionalMissing.value, 'STRAIGHT_DRIVE')

  const optionalFailed = await manager.load(
    { id: 'opt_stadium', path: '/models/stadium/bowl.glb', type: 'glb', required: false },
    { fallback: 'PROCEDURAL_STADIUM' }
  )
  assert.equal(optionalFailed.status, 'fallback')
  assert.equal(optionalFailed.fallbackUsed, true)
  assert.equal(optionalFailed.value, 'PROCEDURAL_STADIUM')

  let disposed = 0
  const mesh = {
    geometry: { dispose() { disposed++ } },
    material: { map: { dispose() { disposed++ } }, dispose() { disposed++ } }
  }
  disposeLoadedValue({ scene: { traverse(fn) { fn(mesh) } } })
  assert.equal(disposed, 3)

  manager.entries.set('temp', { id: 'temp', status: 'loaded', value: { dispose() { disposed++ } } })
  assert.equal(manager.disposeAsset('temp'), true)
  assert.equal(disposed, 4)
  manager.disposeAll()
  assert.equal(manager.entries.size, 0)
})
