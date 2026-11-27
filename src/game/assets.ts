/**
 * Loads the art built by the Blender pipeline (see /blender):
 *   assets/blobs.glb          six blob silhouettes plus the stone, AO baked into vertex colours
 *   assets/core.glb           the Core crystal and its shards
 *   assets/worlds/<name>.jpg  skybox,  <name>.hdr  lighting probe
 * Worlds are fetched only when a level needs them.
 */

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export const WORLD_NAMES = ['stairs', 'desert', 'clouds', 'arches'] as const;
export type WorldName = (typeof WORLD_NAMES)[number];

export interface BlobModel {
  geometry: THREE.BufferGeometry;
  /** Where the game draws the eyes: half the spacing, height, and depth of the front surface. */
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  eyeSize: number;
}

export interface Models {
  /** Indexed by colour 1..6. */
  blobs: (BlobModel | undefined)[];
  stone?: THREE.BufferGeometry;
  core?: THREE.BufferGeometry;
  shards: { geometry: THREE.BufferGeometry; origin: THREE.Vector3 }[];
}

export interface World {
  background: THREE.Texture;
  environment: THREE.Texture;
}

const url = (path: string): string => `${import.meta.env.BASE_URL}assets/${path}`;

function geometryOf(object: THREE.Object3D | undefined): THREE.BufferGeometry | undefined {
  let found: THREE.BufferGeometry | undefined;
  object?.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!found && mesh.isMesh) found = mesh.geometry;
  });
  return found;
}

export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader();
  const [blobFile, coreFile] = await Promise.all([loader.loadAsync(url('blobs.glb')), loader.loadAsync(url('core.glb'))]);
  const models: Models = { blobs: [], shards: [] };
  for (let colour = 1; colour <= 6; colour++) {
    const node = blobFile.scene.getObjectByName(`Blob${colour}`);
    const geometry = geometryOf(node);
    if (!node || !geometry) continue;
    const data = node.userData as Record<string, number>;
    models.blobs[colour] = {
      geometry,
      eyeX: data.eye_x ?? 0.15,
      eyeY: data.eye_y ?? 0.07,
      eyeZ: data.eye_z ?? 0.4,
      eyeSize: data.eye_size ?? 1,
    };
  }
  models.stone = geometryOf(blobFile.scene.getObjectByName('Stone'));
  models.core = geometryOf(coreFile.scene.getObjectByName('Core'));
  coreFile.scene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.name.startsWith('Shard')) {
      models.shards.push({ geometry: mesh.geometry, origin: mesh.position.clone() });
    }
  });
  return models;
}

const worldCache = new Map<WorldName, Promise<World>>();

/** Fetch a world's skybox and lighting probe (cached). */
export function loadWorld(name: WorldName): Promise<World> {
  let pending = worldCache.get(name);
  if (!pending) {
    pending = Promise.all([
      new THREE.TextureLoader().loadAsync(url(`worlds/${name}.jpg`)),
      new HDRLoader().loadAsync(url(`worlds/${name}.hdr`)),
    ]).then(([background, environment]) => {
      background.mapping = THREE.EquirectangularReflectionMapping;
      background.colorSpace = THREE.SRGBColorSpace;
      environment.mapping = THREE.EquirectangularReflectionMapping;
      return { background, environment };
    });
    pending.catch(() => worldCache.delete(name)); // allow a retry after a network failure
    worldCache.set(name, pending);
  }
  return pending;
}
