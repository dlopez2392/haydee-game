/**
 * Loads the art built by the Blender pipeline (see /blender):
 *   assets/blobs.glb          six blob silhouettes plus the stone, AO baked into vertex colours
 *   assets/core.glb           the Core crystal and its shards
 *   assets/worlds/<name>.jpg  skybox,  <name>.hdr  lighting probe
 * Worlds are fetched only when a level needs them.
 *
 * Some static hosts only serve common web file types. For those, each binary may instead be
 * published as "<name>.json" holding { "base64": "..." }; the loader falls back to that.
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

/**
 * Fetch a binary asset. `magic` is the ASCII signature the file must start with, which guards
 * against hosts that answer a missing file with an HTML page.
 */
async function fetchBinary(path: string, magic: string): Promise<ArrayBuffer> {
  const valid = (buffer: ArrayBuffer): boolean => {
    const head = new Uint8Array(buffer, 0, Math.min(magic.length, buffer.byteLength));
    return magic.split('').every((ch, i) => head[i] === ch.charCodeAt(0));
  };
  // A build made with VITE_WRAPPED_ASSETS=1 goes straight to the JSON copies (no failed requests).
  if (import.meta.env.VITE_WRAPPED_ASSETS !== '1') {
    try {
      const response = await fetch(url(path));
      if (response.ok) {
        const buffer = await response.arrayBuffer();
        if (valid(buffer)) return buffer;
      }
    } catch {
      // Fall through to the JSON-wrapped copy.
    }
  }
  const response = await fetch(url(`${path}.json`));
  if (!response.ok) throw new Error(`asset ${path} is unavailable (${response.status})`);
  const { base64 } = (await response.json()) as { base64: string };
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  if (!valid(bytes.buffer)) throw new Error(`asset ${path} is not in the expected format`);
  return bytes.buffer;
}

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
  const [blobFile, coreFile] = await Promise.all(
    ['blobs.glb', 'core.glb'].map(async (name) => loader.parseAsync(await fetchBinary(name, 'glTF'), '')),
  );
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
      fetchBinary(`worlds/${name}.hdr`, '#?').then((buffer) => new HDRLoader().createDataTexture(buffer)),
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
