import { Box3, BufferGeometry, Group, Matrix4, Mesh, MeshBasicMaterial } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// --- Baking: one mesh per material ------------------------------------------------
// Props are built from many small meshes (a palm is ~20); merging the ones
// that share a look keeps a set piece to a handful of draw calls (mobile).
const matKey = (m) => [m.type, m.color?.getHexString(), m.emissive?.getHexString(), m.vertexColors, m.side, m.flatShading, m.transparent, m.opacity, m.blending, m.map?.uuid, m.roughness, m.metalness, m.userData.k].join('|')
const rel = new Matrix4()
export function bake(root, castShadow = false) {
  root.updateMatrixWorld(true)
  const inv = root.matrixWorld.clone().invert()
  const groups = new Map() // key -> { mat, geos }
  const out = new Group()
  root.traverse((o) => {
    if (!o.isMesh) return
    rel.multiplyMatrices(inv, o.matrixWorld)
    if (Array.isArray(o.material)) {
      out.add(new Mesh(o.geometry.clone().applyMatrix4(rel), o.material)) // multi-material: kept as is
      return
    }
    const key = matKey(o.material)
    let e = groups.get(key)
    if (!e) groups.set(key, (e = { mat: o.material, geos: [] }))
    e.geos.push((o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(rel))
  })
  for (const { mat, geos } of groups.values()) {
    const names = Object.keys(geos[0].attributes).filter((n) => geos.every((g) => g.attributes[n]))
    for (const g of geos) {
      for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n)
      g.morphAttributes = {}
      g.clearGroups()
    }
    const merged = mergeGeometries(geos)
    for (const g of geos) g.dispose()
    if (merged) out.add(new Mesh(merged, mat))
  }
  out.traverse((o) => {
    if (o.isMesh) o.castShadow = castShadow
  })
  return out
}

// --- Shadow proxy ------------------------------------------------------------------
// The sun's shadow pass draws every caster once more. For a baked static set that is
// one call per material; this merges every mesh's positions (flat ground pieces
// skipped) into ONE invisible mesh that only casts, so the shadow pass is one call.
// The visual meshes then stop casting (they still receive).
const proxyMat = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
export function shadowProxy(root, minHeight = 0.12) {
  root.updateMatrixWorld(true)
  const geos = []
  const box = new Box3()
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.noShadow) return
    box.setFromObject(o)
    if (box.max.y - box.min.y < minHeight) return
    const g = new BufferGeometry()
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    g.setAttribute('position', src.attributes.position.clone())
    g.applyMatrix4(o.matrixWorld)
    geos.push(g)
    o.castShadow = false
  })
  const merged = mergeGeometries(geos)
  for (const g of geos) g.dispose()
  const proxy = new Mesh(merged, proxyMat)
  proxy.castShadow = true
  proxy.renderOrder = -10
  return proxy
}
