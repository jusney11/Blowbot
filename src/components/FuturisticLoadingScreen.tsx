import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GrindBotLogo, GrindBotMascot } from './BrandLogo';
import { createIntroMaterials } from './loading3d/sceneAssets';
import { buildRobotMascot } from './loading3d/buildRobotMascot';
import { buildStageProps } from './loading3d/buildStageProps';
import {
  evaluateIntroTimeline,
  INTRO_DURATION_SECONDS,
} from './loading3d/timelineDirector';

interface FuturisticLoadingScreenProps {
  /** Real live loading progress percentage (0 - 100) connected to actual startup/hydration milestones */
  progress: number;
  /** Whether the application is still loading */
  active: boolean;
  /** Current signed-in user UID, used to ensure intro only plays once per newly created account */
  userUid?: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function FuturisticLoadingScreen({
  progress,
  active,
  userUid,
}: FuturisticLoadingScreenProps) {
  const [replayCycle, setReplayCycle] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [activeIntroUid, setActiveIntroUid] = useState<string>('');
  const [fadingOut, setFadingOut] = useState(false);
  const [sequenceComplete, setSequenceComplete] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [reducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const earnOverlayRef = useRef<HTMLDivElement | null>(null);
  const brandOverlayRef = useRef<HTMLDivElement | null>(null);
  const loadingHudRef = useRef<HTMLDivElement | null>(null);
  const loadingBarFillRef = useRef<HTMLDivElement | null>(null);
  const loadingGlowHeadRef = useRef<HTMLDivElement | null>(null);
  const loadingPctTextRef = useRef<HTMLSpanElement | null>(null);
  const outroOverlayRef = useRef<HTMLDivElement | null>(null);

  const activePropRef = useRef(active);
  activePropRef.current = active;

  // Trigger intro ONLY for newly created accounts (or explicit replay event)
  useEffect(() => {
    const startIntro = (targetUid?: string) => {
      if (targetUid) {
        try {
          if (localStorage.getItem(`grindbot_intro_seen_${targetUid}`) === '1') {
            return;
          }
        } catch {
          // ignore storage errors
        }
        setActiveIntroUid(targetUid);
      }
      setSequenceComplete(false);
      setFadingOut(false);
      setMounted(true);
      setReplayCycle((n) => n + 1);
    };

    const handleNewUserIntro = (ev: Event) => {
      const detail = (ev as CustomEvent<{ uid?: string }>).detail;
      startIntro(detail?.uid || userUid);
    };

    const handleReplay = () => {
      setActiveIntroUid('');
      setSequenceComplete(false);
      setFadingOut(false);
      setMounted(true);
      setReplayCycle((n) => n + 1);
    };

    window.addEventListener('grindbot:play-new-user-intro', handleNewUserIntro);
    window.addEventListener('grindbot:replay-intro', handleReplay);
    return () => {
      window.removeEventListener('grindbot:play-new-user-intro', handleNewUserIntro);
      window.removeEventListener('grindbot:replay-intro', handleReplay);
    };
  }, [userUid]);

  // Check if current signed-in user just created a brand-new account and hasn't seen intro yet
  useEffect(() => {
    if (!userUid || mounted) return;
    try {
      const pendingNewUid = localStorage.getItem('grindbot_new_account_uid');
      const seen = localStorage.getItem(`grindbot_intro_seen_${userUid}`) === '1';
      if (pendingNewUid === userUid && !seen) {
        setActiveIntroUid(userUid);
        setSequenceComplete(false);
        setFadingOut(false);
        setMounted(true);
        setReplayCycle((n) => n + 1);
      }
    } catch {
      // ignore storage errors
    }
  }, [userUid, mounted]);

  // Track intro screen active state on document.body so overlays wait cleanly
  useEffect(() => {
    document.body.dataset.grindbotIntroActive = mounted ? '1' : '0';
    if (!mounted) {
      window.dispatchEvent(new CustomEvent('grindbot:intro-closed'));
    }
    return () => {
      document.body.dataset.grindbotIntroActive = '0';
    };
  }, [mounted]);

  // Single unified exit transition after 30s Outro completes AND initial app load settles
  useEffect(() => {
    if (!sequenceComplete || active) return;

    const uidToMark = activeIntroUid || userUid;
    if (uidToMark) {
      try {
        localStorage.setItem(`grindbot_intro_seen_${uidToMark}`, '1');
        if (localStorage.getItem('grindbot_new_account_uid') === uidToMark) {
          localStorage.removeItem('grindbot_new_account_uid');
        }
      } catch {
        // ignore storage errors
      }
    }

    setFadingOut(true);
    const unmountTimer = window.setTimeout(() => {
      setMounted(false);
    }, 420);

    return () => {
      window.clearTimeout(unmountTimer);
    };
  }, [sequenceComplete, active, activeIntroUid, userUid]);

  // Core 3D WebGL stage setup & 60fps deterministic 30-second timeline loop
  useEffect(() => {
    if (!mounted) return;
    const container = stageMountRef.current;
    if (!container) return;

    if (reducedMotion) {
      setWebglUnavailable(true);
      const t = window.setTimeout(() => setSequenceComplete(true), 1500);
      return () => window.clearTimeout(t);
    }

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      const t = window.setTimeout(() => setSequenceComplete(true), 2500);
      return () => window.clearTimeout(t);
    }

    const width = Math.max(container.clientWidth, window.innerWidth || 360);
    const height = Math.max(container.clientHeight, window.innerHeight || 640);
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Scene, deep royal blue background & atmospheric fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020A29');
    scene.fog = new THREE.FogExp2('#030D36', 0.048);

    const aspect = width / height;
    const cameraFov = Math.min(52, Math.max(42, 42 * (0.52 / Math.max(aspect, 0.38))));
    const camera = new THREE.PerspectiveCamera(cameraFov, aspect, 0.1, 60);
    camera.position.set(0, 0.4, 4.0);

    // Studio HDR reflections via RoomEnvironment on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Fast studio 3-point + neon lighting rig (zero shadow-pass stall)
    const hemiLight = new THREE.HemisphereLight('#7DD3FC', '#020B2B', 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.75);
    keyLight.position.set(3.2, 5.2, 4.6);
    scene.add(keyLight);

    const rimLightL = new THREE.PointLight('#2563EB', 2.9, 14, 1.5);
    rimLightL.position.set(-2.9, 2.2, -1.8);
    scene.add(rimLightL);

    const rimLightR = new THREE.PointLight('#06B6D4', 2.9, 14, 1.5);
    rimLightR.position.set(2.9, 1.8, -1.5);
    scene.add(rimLightR);

    const cyanCoreLight = new THREE.PointLight('#38BDF8', 1.9, 12, 1.5);
    cyanCoreLight.position.set(0, 0.9, 2.6);
    scene.add(cyanCoreLight);

    const goldEarningLight = new THREE.PointLight('#FACC15', 0, 10, 1.6);
    goldEarningLight.position.set(0.4, 1.2, 2.2);
    scene.add(goldEarningLight);

    // Build procedural materials, sculpted robot mascot & rich 3D stage props
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const mats = createIntroMaterials(isSoftwareGl, maxAnisotropy);
    const robot = buildRobotMascot(mats);
    const stageProps = buildStageProps(mats);

    scene.add(
      stageProps.particlesGroup,
      stageProps.floorGroup,
      stageProps.gyroRingsGroup,
      stageProps.brandBackdropRing,
      stageProps.bubblesGroup,
      stageProps.eyeFlashGroup,
      stageProps.energyTrailsGroup,
      stageProps.shockwaveGroup,
      stageProps.coinsGroup,
      stageProps.giftsGroup,
      stageProps.sparklesGroup,
      robot.root
    );

    // Half-resolution Bloom + OutputPass on GPU for zero-lag silky 60fps glow
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(180, Math.floor(width * 0.5)), Math.max(320, Math.floor(height * 0.5))),
        0.48,
        0.38,
        0.82
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(container.clientWidth, 320);
      const nextH = Math.max(container.clientHeight, 480);
      const nextAspect = nextW / nextH;
      camera.fov = Math.min(52, Math.max(42, 42 * (0.52 / Math.max(nextAspect, 0.38))));
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(nextW, nextH, false);
      if (composer) composer.setSize(nextW, nextH);
      if (bloomPass) {
        bloomPass.resolution.set(
          Math.max(180, Math.floor(nextW * 0.5)),
          Math.max(320, Math.floor(nextH * 0.5))
        );
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let disposed = false;
    const startMs = performance.now();
    let completedEmitted = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      frameId = window.setTimeout(cb, 80);
    };

    const tick = () => {
      if (disposed) return;

      const elapsed = Math.min(INTRO_DURATION_SECONDS, (performance.now() - startMs) / 1000);
      const snap = evaluateIntroTimeline(elapsed, camera, robot, stageProps, mats, {
        keyLight,
        rimLightL,
        rimLightR,
        cyanCoreLight,
        goldEarningLight,
      });

      // Compositor-only DOM transforms & opacity (zero layout thrash, zero CSS drop-shadow lag)
      if (earnOverlayRef.current) {
        earnOverlayRef.current.style.opacity = String(snap.earnRewardsOpacity);
        earnOverlayRef.current.style.transform = `translate3d(0, ${snap.earnRewardsTranslateY.toFixed(2)}px, 0)`;
      }
      if (brandOverlayRef.current) {
        brandOverlayRef.current.style.opacity = String(snap.brandRevealOpacity);
        brandOverlayRef.current.style.transform = `translate3d(0, 0, 0) scale(${snap.brandRevealScale.toFixed(4)})`;
      }
      if (loadingHudRef.current) {
        loadingHudRef.current.style.opacity = String(snap.loadingHudOpacity);
      }
      if (outroOverlayRef.current) {
        outroOverlayRef.current.style.opacity = String(snap.outroOpacity);
        outroOverlayRef.current.style.transform = `translate3d(0, 0, 0) scale(${snap.outroScale.toFixed(4)})`;
      }
      if (stageContainerRef.current) {
        stageContainerRef.current.style.opacity = String(snap.stageFadeOpacity);
      }

      const barPct =
        snap.phase === 'loading'
          ? activePropRef.current && snap.loadingBarPercent > 96
            ? 96
            : snap.loadingBarPercent
          : snap.phase === 'outro'
          ? 100
          : 0;

      if (loadingBarFillRef.current) {
        loadingBarFillRef.current.style.transform = `scaleX(${(barPct / 100).toFixed(4)})`;
      }
      if (loadingGlowHeadRef.current) {
        loadingGlowHeadRef.current.style.left = `${barPct.toFixed(2)}%`;
        loadingGlowHeadRef.current.style.opacity = barPct > 2 && barPct < 100 ? '1' : '0';
      }
      if (loadingPctTextRef.current) {
        loadingPctTextRef.current.textContent = `${Math.round(barPct)}%`;
      }

      if (elapsed >= INTRO_DURATION_SECONDS && !completedEmitted) {
        completedEmitted = true;
        setSequenceComplete(true);
      }

      if (isSoftwareGl || !composer) {
        renderer.render(scene, camera);
      } else {
        composer.render();
      }

      if (elapsed < INTRO_DURATION_SECONDS || activePropRef.current) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      robot.dispose();
      stageProps.dispose();
      mats.dispose();
      envTarget.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mounted, replayCycle, reducedMotion]);

  if (!mounted) return null;

  const fallbackPct = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="BlowBot 3D Loading Screen"
      className={`fixed inset-0 w-screen h-[100dvh] z-[100] bg-[#020A29] overflow-hidden transition-opacity duration-400 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Fullscreen Seamless Edge-to-Edge Stage */}
      <div
        ref={stageContainerRef}
        className="relative w-full h-full overflow-hidden bg-[#020A29]"
      >
        {/* Dedicated WebGL Canvas Container */}
        <div ref={stageMountRef} className="absolute inset-0 z-0" />

        {/* Subtle Top/Bottom Contrast Gradient */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-b from-[#020A29]/40 via-transparent to-[#020A29]/65"
        />

        {/* Fallback Only If WebGL Context Cannot Be Created Or Reduced Motion Is Enabled */}
        {webglUnavailable && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-[#041447] via-[#062373] to-[#020A29]">
            <GrindBotMascot className="w-36 h-36 mb-4" pose="wave" />
            <GrindBotLogo size="lg" showTagline />
            <p className="mt-6 text-sm font-semibold text-sky-100">Preparing your experience...</p>
            <p className="text-xs text-sky-300/80 mt-1">Please wait ({fallbackPct}%)</p>
          </div>
        )}

        {/* 14–19 SECONDS: FLOATING "EARN REWARDS" DISPLAY */}
        <div
          ref={earnOverlayRef}
          style={{ opacity: 0 }}
          className="absolute inset-x-0 top-[14%] z-20 pointer-events-none flex flex-col items-center text-center px-6"
        >
          <p
            className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.14em] text-[#FEF08A]"
            style={{ textShadow: '0 0 24px rgba(250, 204, 21, 0.72), 0 4px 14px rgba(2, 10, 41, 0.85)' }}
          >
            EARN REWARDS
          </p>
        </div>

        {/* 19–24 SECONDS: BRAND REVEAL BESIDE THE ROBOT */}
        <div
          ref={brandOverlayRef}
          style={{ opacity: 0 }}
          className="absolute inset-y-0 right-0 w-[56%] z-20 pointer-events-none flex flex-col justify-center pr-5 pl-2"
        >
          <div className="space-y-2 text-left">
            <div className="inline-flex items-center gap-2">
              <div
                className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-blue-700 border border-emerald-200/60 flex items-center justify-center font-display text-lg font-black text-white"
                style={{ boxShadow: '0 0 20px rgba(52, 211, 153, 0.65)' }}
              >
                B
              </div>
              <span
                className="font-display text-2xl sm:text-[28px] font-black tracking-tight text-white whitespace-nowrap"
                style={{ textShadow: '0 0 18px rgba(52, 211, 153, 0.65), 0 2px 10px rgba(2, 10, 41, 0.85)' }}
              >
                Blow<span className="text-emerald-300">Bot</span>
              </span>
            </div>
            <p
              className="text-xs sm:text-sm font-semibold text-sky-100/95 leading-snug"
              style={{ textShadow: '0 2px 10px rgba(2, 10, 41, 0.9)' }}
            >
              Complete Tasks. Earn Rewards!
            </p>
          </div>
        </div>

        {/* 24–27.5 SECONDS: UNIFIED ANIMATED CYAN LOADING BAR */}
        <div
          ref={loadingHudRef}
          style={{ opacity: 0 }}
          className="absolute inset-x-0 bottom-[8.5%] z-20 pointer-events-none px-7 flex flex-col items-center text-center"
        >
          <p
            className="font-display text-base sm:text-lg font-bold tracking-tight text-white"
            style={{ textShadow: '0 0 14px rgba(56, 189, 248, 0.48)' }}
          >
            Preparing your experience...
          </p>
          <div className="w-full max-w-[290px] mt-3.5">
            <div
              className="relative h-2.5 w-full rounded-full bg-[#071A52] border border-sky-400/40 overflow-hidden"
              style={{ boxShadow: '0 0 20px rgba(37, 99, 235, 0.45)' }}
            >
              <div
                ref={loadingBarFillRef}
                style={{
                  transform: 'scaleX(0)',
                  transformOrigin: 'left center',
                  boxShadow: '0 0 16px rgba(56, 189, 248, 0.9)',
                }}
                className="absolute inset-0 bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#A5F3FC]"
              />
              <div
                ref={loadingGlowHeadRef}
                style={{
                  left: '0%',
                  opacity: 0,
                  boxShadow: '0 0 14px 4px rgba(125, 211, 252, 0.95)',
                }}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white"
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between text-xs font-semibold text-sky-200/85 px-0.5">
              <span>Please wait</span>
              <span
                ref={loadingPctTextRef}
                className="font-mono-num font-bold text-cyan-300 tabular-nums"
              >
                0%
              </span>
            </div>
          </div>
        </div>

        {/* 27.5–30.0 SECONDS: CINEMATIC OUTRO FINALE */}
        <div
          ref={outroOverlayRef}
          style={{ opacity: 0 }}
          className="absolute inset-x-0 bottom-[10%] z-20 pointer-events-none px-6 flex flex-col items-center text-center"
        >
          <p
            className="font-display text-2xl sm:text-3xl font-black tracking-tight text-white"
            style={{ textShadow: '0 0 24px rgba(56, 189, 248, 0.8), 0 4px 12px rgba(2, 10, 41, 0.9)' }}
          >
            Welcome to Blow<span className="text-emerald-300">Bot</span>
          </p>
          <p
            className="mt-1.5 text-xs sm:text-sm font-semibold text-[#FEF08A] tracking-wide"
            style={{ textShadow: '0 0 16px rgba(250, 204, 21, 0.65)' }}
          >
            Ready to Earn Rewards!
          </p>
        </div>

      </div>
    </div>
  );
}
