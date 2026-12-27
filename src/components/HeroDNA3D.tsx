import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function StaticMedicalHelixFallback() {
  return (
    <div
      data-testid="hero-3d-fallback"
      className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#EDF5FC] via-[#F7FAFC] to-[#E6F8F6] rounded-2xl border border-slate-200/70 p-8"
      aria-label="Stylized medical helix illustration"
    >
      <svg viewBox="0 0 260 320" className="w-56 h-72" role="img" aria-label="SmartCare clinical helix emblem">
        <defs>
          <linearGradient id="helixBlue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1769AA" />
            <stop offset="100%" stopColor="#14B8A6" />
          </linearGradient>
        </defs>
        <path
          d="M70 28 C190 78, 70 140, 190 192 C70 244, 190 292, 70 300"
          fill="none"
          stroke="url(#helixBlue)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M190 28 C70 78, 190 140, 70 192 C190 244, 70 292, 190 300"
          fill="none"
          stroke="#1769AA"
          strokeOpacity="0.35"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {[58, 92, 126, 160, 194, 228, 262].map((y, idx) => (
          <g key={y}>
            <line
              x1="92"
              y1={y}
              x2="168"
              y2={y}
              stroke={idx % 2 === 0 ? '#14B8A6' : '#1769AA'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeOpacity="0.6"
            />
            <circle cx="92" cy={y} r="6" fill="#1769AA" />
            <circle cx="168" cy={y} r="6" fill="#14B8A6" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function HeroDNA3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [useStaticFallback, setUseStaticFallback] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Respect prefers-reduced-motion and low-core low-power devices
    const lowHardware =
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 2;

    if (prefersReduced || lowHardware) {
      setUseStaticFallback(true);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    // Detect WebGL2 + software rasterizer (SwiftShader/llvmpipe) per threejs skill
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) {
      setUseStaticFallback(true);
      return;
    }
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = String(
      gl.getParameter(debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 440;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#F1F6FB', 9, 18);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.2, 7.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio environment reflections (PMREM + RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced warm/cool clinical studio lighting
    const hemiLight = new THREE.HemisphereLight('#E6F4FE', '#CBD5E1', 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF8EE', 1.9);
    keyLight.position.set(4.5, 6.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#14B8A6', 1.35);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    // Composite Procedural 3D Medical DNA Helix (multi-part THREE.Group)
    const sculpture = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const strandMatA = new THREE.MeshPhysicalMaterial({
      color: '#1769AA',
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      transmission: isSoftwareGl ? 0 : 0.35,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.92 : 1,
      ior: 1.5,
      thickness: 0.8,
    });
    const strandMatB = new THREE.MeshPhysicalMaterial({
      color: '#14B8A6',
      metalness: 0.2,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      transmission: isSoftwareGl ? 0 : 0.35,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.9 : 1,
      ior: 1.5,
      thickness: 0.8,
    });
    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: '#DCE7F3',
      metalness: 0.85,
      roughness: 0.28,
    });
    const nodeCobaltMat = new THREE.MeshStandardMaterial({
      color: '#1769AA',
      metalness: 0.55,
      roughness: 0.24,
    });
    const nodeTealMat = new THREE.MeshStandardMaterial({
      color: '#14B8A6',
      metalness: 0.45,
      roughness: 0.26,
    });
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#B8D4EE',
      metalness: 0.75,
      roughness: 0.22,
      transparent: true,
      opacity: 0.55,
    });
    disposables.push(strandMatA, strandMatB, brushedMetalMat, nodeCobaltMat, nodeTealMat, haloMat);

    // Build dual smooth CatmullRom curves for the double helix
    const heightSpan = 4.2;
    const radius = 0.92;
    const turns = 1.65;
    const samples = 44;
    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const y = (t - 0.5) * heightSpan;
      const angle = t * Math.PI * 2 * turns;
      ptsA.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
      ptsB.push(
        new THREE.Vector3(
          Math.cos(angle + Math.PI) * radius,
          y,
          Math.sin(angle + Math.PI) * radius
        )
      );
    }

    const tubeGeoA = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 72, 0.11, 16, false);
    const tubeGeoB = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 72, 0.11, 16, false);
    disposables.push(tubeGeoA, tubeGeoB);

    const meshA = new THREE.Mesh(tubeGeoA, strandMatA);
    const meshB = new THREE.Mesh(tubeGeoB, strandMatB);
    sculpture.add(meshA, meshB);

    // Shared geometries for base-pair rungs and nucleotide joint caps
    const rungGeo = new THREE.CylinderGeometry(0.036, 0.036, radius * 1.9, 12);
    rungGeo.rotateZ(Math.PI / 2);
    const capGeo = new THREE.SphereGeometry(0.135, 16, 16);
    const corePulseGeo = new THREE.OctahedronGeometry(0.11, 1);
    disposables.push(rungGeo, capGeo, corePulseGeo);

    const rungCount = 11;
    for (let i = 1; i <= rungCount; i++) {
      const t = i / (rungCount + 1);
      const y = (t - 0.5) * heightSpan;
      const angle = t * Math.PI * 2 * turns;

      const rungGroup = new THREE.Group();
      rungGroup.position.y = y;
      rungGroup.rotation.y = -angle;

      const bar = new THREE.Mesh(rungGeo, brushedMetalMat);
      const capLeft = new THREE.Mesh(capGeo, i % 2 === 0 ? nodeCobaltMat : nodeTealMat);
      capLeft.position.x = -radius;
      const capRight = new THREE.Mesh(capGeo, i % 2 === 0 ? nodeTealMat : nodeCobaltMat);
      capRight.position.x = radius;
      const centerNode = new THREE.Mesh(corePulseGeo, i % 2 === 0 ? nodeTealMat : nodeCobaltMat);

      rungGroup.add(bar, capLeft, capRight, centerNode);
      sculpture.add(rungGroup);
    }

    // Precision architectural orbital ring accent
    const orbitGeo = new THREE.TorusGeometry(1.72, 0.018, 12, 64);
    disposables.push(orbitGeo);
    const orbitRing = new THREE.Mesh(orbitGeo, haloMat);
    orbitRing.rotation.x = Math.PI * 0.42;
    orbitRing.rotation.y = 0.25;
    sculpture.add(orbitRing);

    sculpture.rotation.z = -0.18;
    scene.add(sculpture);

    // Soft radial contact shadow disc underneath the sculpture
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 60);
      grad.addColorStop(0, 'rgba(23, 43, 77, 0.20)');
      grad.addColorStop(1, 'rgba(23, 43, 77, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeo = new THREE.CircleGeometry(1.8, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    disposables.push(shadowTex, shadowGeo, shadowMat);
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.45;
    scene.add(shadowPlane);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    const startMs = performance.now();
    let lastMs = startMs;

    function afterDraw(cb: () => void) {
      const ctx = renderer.getContext() as WebGL2RenderingContext;
      const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      ctx.flush();
      const poll = () => {
        if (disposed) {
          if (sync) ctx.deleteSync(sync);
          return;
        }
        const state = sync && ctx.getSyncParameter(sync, ctx.SYNC_STATUS);
        if (state === ctx.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) ctx.deleteSync(sync);
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastMs) / 1000, 0.1);
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;

      // Gentle slow rotation + vertical float + damped mouse parallax
      sculpture.rotation.y += dt * 0.28;
      sculpture.position.y = Math.sin(elapsed * 0.9) * 0.14;
      orbitRing.rotation.z = elapsed * 0.12;

      const targetX = pointerRef.current.x * 0.35;
      const targetY = 0.2 - pointerRef.current.y * 0.25;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetX, 3.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 3.5, dt);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver.disconnect();
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  if (useStaticFallback) {
    return <StaticMedicalHelixFallback />;
  }

  return (
    <div
      data-testid="hero-3d-canvas"
      className="relative w-full h-full rounded-2xl bg-gradient-to-br from-[#EAF3FC] via-[#F7FAFC] to-[#E6F7F5] border border-slate-200/80 overflow-hidden"
      aria-label="Interactive 3D medical DNA helix visualization"
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
}
