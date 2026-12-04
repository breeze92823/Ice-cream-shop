// Puts a Boxity look on a base rig: an uploaded custom character (which replaces the whole body),
// else the platform character kit (SDK.character, one outfit file per
// look, covers every item type) when Boxity has it switched on, else the manual loader.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { characterKit, getCharacterFor } from '../bloxity.js'
import { applyProportions, attachEquippedAccessories, attachToCharacter } from './loader.js'
import { loadBaseCharacter, loadCustomRig } from './character.js'

// look: { equipped, proportions, outfit, skinUrl } (all optional); root: avatar/character.js.
// Resolves to the rig to use: `root`, or a custom character's own.
export async function dressLook(root, look) {
  if (!look) return root
  const character = look.equipped?.characterId ? await getCharacterFor(look.equipped) : null
  if (character?.glbUrl) {
    try {
      const own = await loadCustomRig(character.glbUrl)
      await attachToCharacter(own, character, look.equipped, await loadBaseCharacter())
      return own
    } catch (err) {
      console.warn('[avatar] custom character failed; using the regular avatar', err) // never hide the player
    }
  }
  const kit = look.outfit ? characterKit(look.outfit) : null
  let handle = null
  if (kit) {
    try {
      handle = await kit.dress({ THREE, GLTFLoader, root, outfitKey: look.outfit, proportions: 'game' })
    } catch (err) {
      console.warn('[avatar] character kit failed; dressing by hand', err)
    }
  }
  if (handle) root.userData.outfit = handle
  else await attachEquippedAccessories(root, look.equipped, { skinTextureUrl: look.skinUrl || undefined })
  applyProportions(root, look.proportions)
  return root
}

// Before a rig is thrown away.
export function undress(root) {
  try {
    root?.userData.outfit?.dispose()
  } catch {
    // Already gone.
  }
}
