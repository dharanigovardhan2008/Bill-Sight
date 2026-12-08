import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DeviceCategory } from './types';
import { buildDevice3DModel } from './device3dModels';

const THUMB_SIZE = 256;

const thumbnailCache = new Map<string, string>();

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedEnvTarget: THREE.WebGLRenderTarget | null = null;
let rendererFailed = false;

function getSharedRenderer(): {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture;
} | null {
  if (rendererFailed || typeof document === 'undefined') return null;

  if (sharedRenderer && sharedEnvTarget) {
    return { renderer: sharedRenderer, envTexture: sharedEnvTarget.texture };
  }

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    sharedRenderer = renderer;
    sharedEnvTarget = envTarget;
    return { renderer, envTexture: envTarget.texture };
  } catch {
    rendererFailed = true;
    return null;
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else if (obj.material) {
        obj.material.dispose();
      }
    }
  });
}

function computeTightCameraPose(
  box: THREE.Box3,
  fovDeg: number,
  viewDir: THREE.Vector3
): { position: THREE.Vector3; target: THREE.Vector3 } {
  const center = box.getCenter(new THREE.Vector3());
  const min = box.min;
  const max = box.max;

  const corners = [
    new THREE.Vector3(min.x, min.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(min.x, max.y, min.z),
    new THREE.Vector3(min.x, max.y, max.z),
    new THREE.Vector3(max.x, min.y, min.z),
    new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3(max.x, max.y, min.z),
    new THREE.Vector3(max.x, max.y, max.z),
  ];

  const dir = viewDir.clone().normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
  const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();

  const halfFovRad = THREE.MathUtils.degToRad(fovDeg * 0.5);
  const tanHalfFov = Math.tan(halfFovRad);
  // Target ~78% frame coverage for crisp card visibility without clipping
  const fillMargin = 1.24;

  let requiredDist = 2.0;
  for (const c of corners) {
    const rel = c.clone().sub(center);
    const xProj = Math.abs(rel.dot(right));
    const yProj = Math.abs(rel.dot(camUp));
    const zDepth = rel.dot(dir); // positive means closer to camera

    const distX = (xProj * fillMargin) / tanHalfFov + zDepth;
    const distY = (yProj * fillMargin) / tanHalfFov + zDepth;
    requiredDist = Math.max(requiredDist, distX, distY);
  }

  return {
    position: center.clone().addScaledVector(dir, requiredDist),
    target: center,
  };
}

/**
 * Renders a crisp, studio-lit 3D PNG thumbnail for an appliance category + power state
 * using a single pooled offscreen WebGLRenderer and caches the data URL.
 */
export function getDevice3DThumbnailUrl(
  category: DeviceCategory,
  isOn: boolean
): string | null {
  const key = `${category}:${isOn ? 'on' : 'off'}`;
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  const ctx = getSharedRenderer();
  if (!ctx) return null;

  const { renderer, envTexture } = ctx;
  const scene = new THREE.Scene();
  scene.environment = envTexture;

  const rig = buildDevice3DModel(category, isOn);
  scene.add(rig.root);

  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig.root);
  const size = box.getSize(new THREE.Vector3());

  // Soft studio contact shadow disc beneath appliance
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(10, 16, 36, 0.34)');
    grad.addColorStop(0.58, 'rgba(10, 16, 36, 0.14)');
    grad.addColorStop(1, 'rgba(10, 16, 36, 0.0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 128, 128);
  }
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const footprint = Math.max(size.x, size.z, 1.0) * 1.48;
  const floorDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(footprint, footprint),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = 0.002;
  scene.add(floorDisc);

  // Studio 3-point lighting for clear 3D edge separation against Light & Dark backgrounds
  const hemi = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
  keyLight.position.set(3.2, 4.8, 3.6);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.9);
  rimLight.position.set(-3.4, 2.4, -2.2);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.45);
  fillLight.position.set(-2.2, 1.2, 3.4);
  scene.add(fillLight);

  const fovDeg = 34;
  const camera = new THREE.PerspectiveCamera(fovDeg, 1, 0.1, 40);
  const viewDir = new THREE.Vector3(0.68, 0.38, 0.96);
  const { position, target } = computeTightCameraPose(box, fovDeg, viewDir);
  camera.position.copy(position);
  camera.lookAt(target);

  renderer.clear();
  renderer.render(scene, camera);

  let dataUrl: string | null = null;
  try {
    dataUrl = renderer.domElement.toDataURL('image/png');
    if (dataUrl && dataUrl.startsWith('data:image/png')) {
      thumbnailCache.set(key, dataUrl);
    }
  } catch {
    dataUrl = null;
  }

  shadowTex.dispose();
  disposeObjectTree(scene);
  scene.clear();

  return dataUrl;
}
