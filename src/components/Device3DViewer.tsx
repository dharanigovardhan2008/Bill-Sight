import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, RefreshCw } from 'lucide-react';
import { DEVICE_CATEGORY_CATALOG, DeviceCategory } from '../lib/types';
import { buildDevice3DModel, ProceduralDeviceRig } from '../lib/device3dModels';

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Softpipe|Software Rasterizer/i.test(str)) {
        return true;
      }
    }
  } catch {
    // Ignore extension query errors
  }
  return false;
}

export function Device3DViewer({
  category,
  deviceName,
  isOn,
  watts,
  fallbackImageUrl,
  heightClass = 'h-[280px] sm:h-[320px]',
  compact = false,
}: {
  category: DeviceCategory;
  deviceName: string;
  isOn: boolean;
  watts?: number | null;
  fallbackImageUrl?: string;
  heightClass?: string;
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<ProceduralDeviceRig | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const resetViewRef = useRef<() => void>(() => {});
  const isOnRef = useRef(isOn);
  const autoSpinRef = useRef(false);

  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    isOnRef.current = isOn;
    if (rigRef.current) {
      rigRef.current.setPowerState(isOn);
      requestRenderRef.current();
    }
  }, [isOn]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
    requestRenderRef.current();
  }, [autoSpin]);

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL(renderer);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-label', `Interactive 3D model of ${deviceName}`);
    host.appendChild(canvas);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const width = Math.max(200, host.clientWidth || 320);
    const height = Math.max(180, host.clientHeight || 280);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);

    const rig = buildDevice3DModel(category, isOnRef.current);
    rigRef.current = rig;
    scene.add(rig.root);

    // Subtle studio floor shadow disc
    const shadowTexCanvas = document.createElement('canvas');
    shadowTexCanvas.width = 128;
    shadowTexCanvas.height = 128;
    const ctx = shadowTexCanvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.09)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowTexCanvas);
    const floorDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = 0.002;
    scene.add(floorDisc);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
    keyLight.position.set(3.2, 4.6, 3.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(-3.2, 2.2, -2.4);
    scene.add(rimLight);

    const box = new THREE.Box3().setFromObject(rig.root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1.1);
    const fovRad = (camera.fov * Math.PI) / 180;
    const camDist = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.65;

    const defaultCamPos = new THREE.Vector3(camDist * 0.72, center.y + camDist * 0.42, camDist * 0.92);
    const defaultTarget = new THREE.Vector3(center.x, center.y, center.z);

    camera.position.copy(defaultCamPos);
    camera.lookAt(defaultTarget);

    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(defaultTarget);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = maxDim * 0.9;
    controls.maxDistance = maxDim * 3.4;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.update();

    let disposed = false;
    let rafId = 0;
    let renderQueued = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const resizeRenderer = () => {
      if (disposed || !host) return;
      const w = Math.max(200, host.clientWidth);
      const h = Math.max(180, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resizeRenderer();

    const ro = new ResizeObserver(() => {
      resizeRenderer();
      requestRender();
    });
    ro.observe(host);

    const needsContinuousLoop = () =>
      !prefersReducedMotion &&
      (autoSpinRef.current || (isOnRef.current && rig.hasContinuousAnimation));

    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const canFence =
      isSoftwareGl &&
      typeof glCtx.fenceSync === 'function' &&
      typeof glCtx.clientWaitSync === 'function';

    const scheduleFrame = (fn: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl || !canFence) {
        rafId = window.requestAnimationFrame(fn);
        return;
      }
      const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        rafId = window.setTimeout(() => fn(), 80);
        return;
      }
      glCtx.flush();
      const pollFence = () => {
        if (disposed) {
          glCtx.deleteSync(sync);
          return;
        }
        const status = glCtx.clientWaitSync(sync, 0, 0);
        if (status === glCtx.TIMEOUT_EXPIRED) {
          window.setTimeout(pollFence, 10);
        } else {
          glCtx.deleteSync(sync);
          window.setTimeout(fn, 80);
        }
      };
      window.setTimeout(pollFence, 0);
    };

    const drawFrame = () => {
      renderQueued = false;
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (autoSpinRef.current && !prefersReducedMotion) {
        rig.root.rotation.y += dt * 0.65;
      }
      if (!prefersReducedMotion) {
        rig.tick(dt, elapsed, isOnRef.current);
      }

      controls.update();
      renderer.render(scene, camera);

      if (needsContinuousLoop() && !renderQueued) {
        renderQueued = true;
        scheduleFrame(drawFrame);
      }
    };

    const requestRender = () => {
      if (disposed || renderQueued) return;
      renderQueued = true;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    requestRenderRef.current = requestRender;
    resetViewRef.current = () => {
      rig.root.rotation.y = 0;
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
      requestRender();
    };

    const handleControlChange = () => {
      requestRender();
    };
    controls.addEventListener('change', handleControlChange);

    drawFrame();

    return () => {
      disposed = true;
      ro.disconnect();
      controls.removeEventListener('change', handleControlChange);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      controls.dispose();
      envTarget.dispose();
      shadowTex.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else if (obj.material) {
            obj.material.dispose();
          }
        }
      });

      renderer.dispose();
      if (canvas.parentNode === host) {
        host.removeChild(canvas);
      }
      rigRef.current = null;
    };
  }, [category, deviceName]);

  const imgFallback = fallbackImageUrl || DEVICE_CATEGORY_CATALOG[category].imageUrl;

  if (webglFailed) {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-[20px] bg-white/[0.06] border border-[var(--stroke-soft)] flex items-center justify-center overflow-hidden`}
      >
        <img
          src={imgFallback}
          alt={deviceName}
          className="w-44 h-44 object-contain select-none"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${heightClass} rounded-[20px] border border-[var(--stroke-soft)] overflow-hidden select-none`}
      style={{
        background:
          'radial-gradient(circle at 50% 35%, rgba(110, 168, 255, 0.14), rgba(15, 21, 43, 0.24) 72%)',
      }}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
        <span
          className="px-3 py-1 rounded-full text-[11px] font-medium border border-[var(--stroke-soft)]"
          style={{
            backgroundColor: 'var(--glass-solid)',
            color: isOn ? 'var(--ok)' : 'var(--text-2)',
          }}
        >
          {isOn ? (watts !== null && watts !== undefined ? `ON · ${watts} W` : 'ON · Live 3D') : 'OFF · Standby'}
        </span>
        {!compact && (
          <span
            className="hidden sm:inline-block px-2.5 py-1 rounded-full text-[11px] border border-[var(--stroke-soft)] text-[var(--text-2)]"
            style={{ backgroundColor: 'var(--glass-solid)' }}
          >
            Drag to orbit · Scroll to zoom
          </span>
        )}
      </div>

      <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAutoSpin((v) => !v)}
          aria-pressed={autoSpin}
          title={autoSpin ? 'Pause 3D rotation' : 'Auto-rotate 3D model'}
          className="min-h-[34px] px-3 rounded-full text-[12px] font-medium border border-[var(--stroke-soft)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            backgroundColor: autoSpin ? 'var(--accent)' : 'var(--glass-solid)',
            color: autoSpin ? 'var(--accent-fg)' : 'var(--text-1)',
          }}
        >
          <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>{autoSpin ? 'Spinning' : 'Spin'}</span>
        </button>

        <button
          type="button"
          onClick={() => resetViewRef.current()}
          aria-label="Reset 3D camera angle"
          title="Reset camera angle"
          className="min-h-[34px] min-w-[34px] px-2.5 rounded-full border border-[var(--stroke-soft)] text-[var(--text-1)] inline-flex items-center justify-center cursor-pointer transition-colors"
          style={{ backgroundColor: 'var(--glass-solid)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
