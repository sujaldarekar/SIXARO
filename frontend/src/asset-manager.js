import { ASSET_MANIFEST, getAssetEntry } from './asset-manifest.js'

function disposeMaterial(material) {
  if (!material) return
  for (const value of Object.values(material)) {
    if (value && typeof value === 'object' && typeof value.dispose === 'function') {
      value.dispose()
    }
  }
  if (typeof material.dispose === 'function') material.dispose()
}

export function disposeLoadedValue(value) {
  if (!value) return
  const root = value.scene ?? value
  if (typeof root?.traverse === 'function') {
    root.traverse(node => {
      if (node.geometry && typeof node.geometry.dispose === 'function') {
        node.geometry.dispose()
      }
      if (Array.isArray(node.material)) {
        node.material.forEach(disposeMaterial)
      } else if (node.material) {
        disposeMaterial(node.material)
      }
    })
  } else if (typeof value.dispose === 'function') {
    value.dispose()
  }
}

export class AssetManager {
  constructor({ gltfLoader = null, textureLoader = null, manifest = ASSET_MANIFEST } = {}) {
    this.gltfLoader = gltfLoader
    this.textureLoader = textureLoader
    this.manifest = manifest
    this.entries = new Map()
    this.inflight = new Map()
    this.progress = new Map()
    this.errors = new Map()
    this.listeners = new Set()
  }

  onProgress(listener) {
    if (typeof listener !== 'function') return () => {}
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  _emitProgress(snapshot) {
    for (const listener of this.listeners) {
      try { listener(snapshot) } catch { /* Listener errors must not break loading. */ }
    }
  }

  _resolveEntry(idOrSpec) {
    if (typeof idOrSpec === 'string') {
      return getAssetEntry(idOrSpec) ?? this.manifest?.verifiedExisting?.find(e => e.id === idOrSpec) ?? null
    }
    return idOrSpec ?? null
  }

  getEntry(id) {
    return this.entries.get(id) ?? null
  }

  getError(id) {
    return this.errors.get(id) ?? null
  }

  isEssentialReady() {
    const required = (this.manifest?.verifiedExisting ?? []).filter(
      entry => entry.required && typeof entry.path === 'string' && entry.path.length > 0
    )
    return required.every(entry => this.entries.get(entry.id)?.status === 'loaded')
  }

  getSummary() {
    let loaded = 0
    let failed = 0
    let fallback = 0
    for (const item of this.entries.values()) {
      if (item.status === 'loaded') loaded++
      else if (item.status === 'fallback') fallback++
      else if (item.status === 'error') failed++
    }
    return {
      loaded,
      fallback,
      failed,
      inflight: this.inflight.size,
      essentialReady: this.isEssentialReady()
    }
  }

  async load(idOrSpec, { onProgress = null, fallback = null, loader = null } = {}) {
    const spec = this._resolveEntry(idOrSpec)
    if (!spec || !spec.id) {
      throw new Error(`Unknown asset specification: ${String(idOrSpec)}`)
    }
    const id = spec.id

    const cached = this.entries.get(id)
    if (cached && (cached.status === 'loaded' || cached.status === 'fallback')) {
      return cached
    }

    if (this.inflight.has(id)) {
      return this.inflight.get(id)
    }

    if (!spec.path) {
      if (spec.required) {
        const err = new Error(`Required asset "${id}" has no runtime path`)
        this.errors.set(id, err)
        this.entries.set(id, { id, spec, status: 'error', value: null, error: err, loadMs: 0 })
        throw err
      }
      const record = {
        id,
        spec,
        status: 'fallback',
        value: fallback,
        fallbackUsed: true,
        error: null,
        loadMs: 0
      }
      this.entries.set(id, record)
      return record
    }

    const activeLoader = loader ?? (spec.type === 'glb' || spec.type === 'gltf' ? this.gltfLoader : this.textureLoader)
    if (!activeLoader || typeof activeLoader.loadAsync !== 'function') {
      const err = new Error(`No compatible loader configured for asset "${id}" (${spec.type})`)
      if (spec.required) {
        this.errors.set(id, err)
        this.entries.set(id, { id, spec, status: 'error', value: null, error: err, loadMs: 0 })
        throw err
      }
      this.errors.set(id, err)
      const record = { id, spec, status: 'fallback', value: fallback, fallbackUsed: true, error: err, loadMs: 0 }
      this.entries.set(id, record)
      return record
    }

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const promise = (async () => {
      try {
        const handleProgress = event => {
          const total = event?.total || 0
          const loaded = event?.loaded || 0
          const ratio = total > 0 ? Math.min(1, loaded / total) : null
          const snapshot = { id, loaded, total, ratio }
          this.progress.set(id, snapshot)
          this._emitProgress(snapshot)
          if (typeof onProgress === 'function') onProgress(event, snapshot)
        }
        const value = await activeLoader.loadAsync(spec.path, handleProgress)
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const loadMs = Math.max(0, now - start)
        this.errors.delete(id)
        this.progress.set(id, { id, loaded: 1, total: 1, ratio: 1 })
        const record = { id, spec, status: 'loaded', value, fallbackUsed: false, error: null, loadMs }
        this.entries.set(id, record)
        return record
      } catch (error) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const loadMs = Math.max(0, now - start)
        this.errors.set(id, error)
        if (spec.required) {
          this.entries.set(id, { id, spec, status: 'error', value: null, fallbackUsed: false, error, loadMs })
          throw error
        }
        const record = { id, spec, status: 'fallback', value: fallback, fallbackUsed: true, error, loadMs }
        this.entries.set(id, record)
        return record
      } finally {
        this.inflight.delete(id)
      }
    })()

    this.inflight.set(id, promise)
    return promise
  }

  async loadOptional(idsOrSpecs, options = {}) {
    return Promise.all(idsOrSpecs.map(item => this.load(item, options)))
  }

  disposeAsset(id) {
    const record = this.entries.get(id)
    if (!record) return false
    if (record.value) disposeLoadedValue(record.value)
    this.entries.delete(id)
    this.progress.delete(id)
    this.errors.delete(id)
    return true
  }

  disposeAll() {
    for (const id of [...this.entries.keys()]) {
      this.disposeAsset(id)
    }
    this.inflight.clear()
    this.listeners.clear()
  }
}
