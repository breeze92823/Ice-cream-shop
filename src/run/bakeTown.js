// Draw-call savers for the town (the lobby's bake.js merges per material; the town has
// ~150 plain colours, so that alone would still be ~150 draw calls).
//
//  bakeTown(root)        plain-coloured meshes (standard material, no texture, no glow,
//                        opaque) merge into a few meshes with the colour in a vertex
//                        attribute, one per roughness/metalness/shading bucket; the rest
//                        goes through bake() (one mesh per textured/glowing material).
//  shadowChunks(root)    every caster's positions merged per 48 m cell into invisible
//                        meshes on layer 1, which only the sun's shadow camera renders:
//                        the shadow pass draws just the cells round the player, and the
//                        main pass never draws them at all.
//  colouredMesh(group)   one vertex-coloured mesh from a small model (the helpers).
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Box3, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bake } from '../bake.js'

const isPlain = (m) =>
  m && !Array.isArray(m) && m.isMeshStandardMaterial && !m.map && !m.transparent && m.opacity === 1 && m.emissive.getHex() === 0 && !m.vertexColors && !m.userData.keep

// Geometry with only position + normal + color (the material colour), in `matrix` space.
function coloured(geo, matrix, color) {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix)
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n)
  g.morphAttributes = {}
  g.clearGroups()
  const count = g.attributes.position.count
  const c = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    c[i * 3] = color.r
    c[i * 3 + 1] = color.g
    c[i * 3 + 2] = color.b
  }
  g.setAttribute('color', new BufferAttribute(c, 3))
  return g
}

const bucketMats = new Map()
function bucketMaterial(m) {
  const r = Math.round(m.roughness * 5) / 5
  const mt = Math.round(m.metalness * 4) / 4
  const key = `${r}|${mt}|${m.flatShading}|${m.side}`
  if (!bucketMats.has(key)) bucketMats.set(key, new MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: mt, flatShading: m.flatShading, side: m.side }))
  return [key, bucketMats.get(key)]
}

export function bakeTown(root) {
  root.updateMatrixWorld(true)
  const buckets = new Map() // key -> { mat, geos }
  const plain = []
  root.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && isPlain(o.material)) plain.push(o)
  })
  for (const o of plain) {
    const [key, mat] = bucketMaterial(o.material)
    let b = buckets.get(key)
    if (!b) buckets.set(key, (b = { mat, geos: [] }))
    b.geos.push(coloured(o.geometry, o.matrixWorld, o.material.color))
    o.parent.remove(o)
  }
  const out = bake(root, false) // everything textured / glowing / transparent
  for (const { mat, geos } of buckets.values()) {
    const merged = mergeGeometries(geos)
    for (const g of geos) g.dispose()
    if (merged) out.add(new Mesh(merged, mat))
  }
  out.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false
      o.receiveShadow = true
    }
  })
  return out
}

const proxyMat = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
export const SHADOW_LAYER = 1
export function shadowChunks(root, cell = 48, minHeight = 0.25) {
  root.updateMatrixWorld(true)
  const cells = new Map()
  const box = new Box3()
  const centre = new Vector3()
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.noShadow) return
    box.setFromObject(o)
    if (box.max.y - box.min.y < minHeight) return
    box.getCenter(centre)
    const key = `${Math.floor(centre.x / cell)},${Math.floor(centre.z / cell)}`
    const g = new BufferGeometry()
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    g.setAttribute('position', src.attributes.position.clone())
    g.applyMatrix4(o.matrixWorld)
    let list = cells.get(key)
    if (!list) cells.set(key, (list = []))
    list.push(g)
  })
  const group = new Group()
  for (const geos of cells.values()) {
    const merged = mergeGeometries(geos)
    for (const g of geos) g.dispose()
    if (!merged) continue
    merged.computeBoundingSphere()
    const m = new Mesh(merged, proxyMat)
    m.castShadow = true
    m.layers.set(SHADOW_LAYER) // drawn by the shadow camera only
    group.add(m)
  }
  return group
}

// A small multi-material model as ONE vertex-coloured mesh (in the group's own space).
export function colouredMesh(group) {
  group.updateMatrixWorld(true)
  const inv = group.matrixWorld.clone().invert()
  const geos = []
  let sample = null
  group.traverse((o) => {
    if (!o.isMesh) return
    sample ??= o.material
    const rel = inv.clone().multiply(o.matrixWorld)
    geos.push(coloured(o.geometry, rel, o.material.color))
  })
  const merged = mergeGeometries(geos)
  for (const g of geos) g.dispose()
  const m = new Mesh(merged, new MeshStandardMaterial({ vertexColors: true, roughness: sample?.roughness ?? 0.6 }))
  m.castShadow = true
  m.receiveShadow = true
  return m
}
