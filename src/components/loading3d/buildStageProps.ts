import * as THREE from 'three';
import { IntroMaterialLibrary } from './sceneAssets';

export interface BubbleItem {
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  bouncePhase: number;
  bounceFreq: number;
  bounceAmp: number;
  driftX: number;
  driftZ: number;
  baseScale: number;
  targetEyeSide: -1 | 1;
}

export interface CoinItem {
  group: THREE.Group;
  orbitAngle: number;
  orbitRadius: number;
  orbitHeight: number;
  spinSpeed: number;
  delay: number;
}

export interface GiftBoxItem {
  group: THREE.Group;
  basePos: THREE.Vector3;
  phase: number;
  delay: number;
}

export interface SparkleItem {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  scaleBase: number;
}

export interface StagePropsBundle {
  bubblesGroup: THREE.Group;
  bubbles: BubbleItem[];
  eyeFlashGroup: THREE.Group;
  eyeFlashRing: THREE.Mesh;
  eyeCoreLeftHalo: THREE.Sprite;
  eyeCoreRightHalo: THREE.Sprite;
  gyroRingsGroup: THREE.Group;
  gyroRings: THREE.Group[];
  energyTrailsGroup: THREE.Group;
  energyRibbons: THREE.Mesh[];
  shockwaveGroup: THREE.Group;
  activationWaveRing: THREE.Mesh;
  outroWaveCyan: THREE.Mesh;
  outroWaveGold: THREE.Mesh;
  coinsGroup: THREE.Group;
  coins: CoinItem[];
  giftsGroup: THREE.Group;
  gifts: GiftBoxItem[];
  sparklesGroup: THREE.Group;
  sparkles: SparkleItem[];
  particlesGroup: THREE.Group;
  particlesOuter: THREE.Points;
  particlesInner: THREE.Points;
  floorGroup: THREE.Group;
  pedestalRing: THREE.Mesh;
  pedestalRingInner: THREE.Mesh;
  brandBackdropRing: THREE.Group;
  dispose: () => void;
}

function createFourPointStarGeometry(size: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const inner = size * 0.24;
  shape.moveTo(0, size);
  shape.quadraticCurveTo(inner * 0.4, inner * 0.4, size, 0);
  shape.quadraticCurveTo(inner * 0.4, -inner * 0.4, 0, -size);
  shape.quadraticCurveTo(-inner * 0.4, -inner * 0.4, -size, 0);
  shape.quadraticCurveTo(-inner * 0.4, inner * 0.4, 0, size);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: size * 0.14,
    bevelEnabled: true,
    bevelThickness: size * 0.05,
    bevelSize: size * 0.04,
    bevelSegments: 2,
  });
  g.center();
  return g;
}

export function buildStageProps(mats: IntroMaterialLibrary): StagePropsBundle {
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };

  // =========================================================================
  // 1. INTRO 3D GLASS SPHERES / BUBBLES (0–5s bouncing -> coalescing into eyes)
  // =========================================================================
  const bubblesGroup = new THREE.Group();
  const sharedBubbleGeo = trackGeo(new THREE.SphereGeometry(1, 28, 20));
  const bubbles: BubbleItem[] = [];

  for (let i = 0; i < 44; i += 1) {
    const isHighlight = i % 3 === 0;
    const mesh = new THREE.Mesh(
      sharedBubbleGeo,
      isHighlight ? mats.glassBubbleHighlight : mats.glassBubble
    );
    mesh.renderOrder = 6;
    const baseScale = 0.075 + ((i * 37) % 100) / 420;
    const angle = i * 2.39996;
    const spreadX = Math.cos(angle) * (0.42 + (i % 7) * 0.2);
    const spreadY = -1.35 + ((i * 53) % 100) / 34;
    const spreadZ = -0.95 + Math.sin(angle) * 0.9;

    mesh.position.set(spreadX, spreadY, spreadZ);
    mesh.scale.setScalar(baseScale);
    bubblesGroup.add(mesh);

    bubbles.push({
      mesh,
      startPos: new THREE.Vector3(spreadX, spreadY, spreadZ),
      bouncePhase: i * 0.61,
      bounceFreq: 1.6 + (i % 5) * 0.34,
      bounceAmp: 0.26 + (i % 4) * 0.12,
      driftX: Math.sin(i * 1.4) * 0.16,
      driftZ: Math.cos(i * 1.9) * 0.2,
      baseScale,
      targetEyeSide: i % 2 === 0 ? -1 : 1,
    });
  }

  // =========================================================================
  // 2. EYE ACTIVATION FLASH & HALOS (3–5s cyan activation burst)
  // =========================================================================
  const eyeFlashGroup = new THREE.Group();
  const flashRingGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.025, 12, 48));
  const flashRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7DD3FC'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const eyeFlashRing = new THREE.Mesh(flashRingGeo, flashRingMat);
  eyeFlashGroup.add(eyeFlashRing);

  const spriteMatL = trackMat(
    new THREE.SpriteMaterial({
      map: mats.particleMap,
      color: new THREE.Color('#38BDF8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const spriteMatR = trackMat(spriteMatL.clone());
  const eyeCoreLeftHalo = new THREE.Sprite(spriteMatL);
  const eyeCoreRightHalo = new THREE.Sprite(spriteMatR);
  eyeFlashGroup.add(eyeCoreLeftHalo, eyeCoreRightHalo);

  // =========================================================================
  // 3. 3D GYRO ORBITAL RINGS & SATELLITE NODES (Sweeping futuristic depth)
  // =========================================================================
  const gyroRingsGroup = new THREE.Group();
  const gyroRings: THREE.Group[] = [];
  const gyroRadii = [1.85, 2.25, 2.65];
  const nodeGeo = trackGeo(new THREE.SphereGeometry(0.052, 14, 14));

  gyroRadii.forEach((r, idx) => {
    const ringPivot = new THREE.Group();
    const ringGeo = trackGeo(new THREE.TorusGeometry(r, 0.011, 10, 72));
    const ringMesh = new THREE.Mesh(
      ringGeo,
      idx === 1 ? mats.energyRibbon : mats.cyanNeonCore
    );
    ringPivot.add(ringMesh);

    // Dual glowing orbital beads on opposite ends of each ring
    for (const s of [-1, 1] as const) {
      const node = new THREE.Mesh(nodeGeo, mats.eyeCyanGlow);
      node.position.set(s * r, 0, 0);
      ringPivot.add(node);
    }

    ringPivot.rotation.set(0.45 + idx * 0.42, idx * 0.65, idx * 0.35);
    gyroRingsGroup.add(ringPivot);
    gyroRings.push(ringPivot);
  });
  gyroRingsGroup.scale.setScalar(0.001);

  // =========================================================================
  // 4. ELECTRIC BLUE ENERGY FLOW RIBBONS (9.5–14s & 19–24s)
  // =========================================================================
  const energyTrailsGroup = new THREE.Group();
  const energyRibbons: THREE.Mesh[] = [];

  for (let i = 0; i < 3; i += 1) {
    const pts: THREE.Vector3[] = [];
    const radius = 1.08 + i * 0.2;
    const heightSpan = 1.8;
    for (let s = 0; s <= 40; s += 1) {
      const u = s / 40;
      const theta = u * Math.PI * 2.5 + i * ((Math.PI * 2) / 3);
      pts.push(
        new THREE.Vector3(
          Math.cos(theta) * radius,
          -0.85 + u * heightSpan,
          Math.sin(theta) * radius * 0.85
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 56, 0.019, 8, false));
    const ribbon = new THREE.Mesh(tubeGeo, mats.energyRibbon);
    energyTrailsGroup.add(ribbon);
    energyRibbons.push(ribbon);
  }

  // =========================================================================
  // 5. SHOCKWAVE RINGS (Activation pulse + Grand 27.5–30s Outro Burst)
  // =========================================================================
  const shockwaveGroup = new THREE.Group();
  const waveRingGeo = trackGeo(new THREE.TorusGeometry(0.55, 0.022, 12, 56));
  const waveCyanMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38BDF8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const waveOutroCyanMat = trackMat(waveCyanMat.clone());
  const waveOutroGoldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FDE047'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const activationWaveRing = new THREE.Mesh(waveRingGeo, waveCyanMat);
  const outroWaveCyan = new THREE.Mesh(waveRingGeo, waveOutroCyanMat);
  const outroWaveGold = new THREE.Mesh(waveRingGeo, waveOutroGoldMat);
  shockwaveGroup.add(activationWaveRing, outroWaveCyan, outroWaveGold);

  // =========================================================================
  // 6. GLOWING GOLDEN COINS (20 Coins for 14–19s Earning Animation)
  // =========================================================================
  const coinsGroup = new THREE.Group();
  const coins: CoinItem[] = [];
  const coinEdgeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.036, 28));
  coinEdgeGeo.rotateX(Math.PI / 2);
  const coinRimGeo = trackGeo(new THREE.TorusGeometry(0.155, 0.016, 10, 28));
  const coinFaceGeo = trackGeo(new THREE.CircleGeometry(0.145, 28));

  for (let i = 0; i < 20; i += 1) {
    const g = new THREE.Group();
    const edge = new THREE.Mesh(coinEdgeGeo, mats.goldCoin);
    const rim = new THREE.Mesh(coinRimGeo, mats.goldCoin);
    rim.position.z = 0.012;
    const faceFront = new THREE.Mesh(coinFaceGeo, mats.goldCoinFace);
    faceFront.position.z = 0.0195;
    const faceBack = new THREE.Mesh(coinFaceGeo, mats.goldCoinFace);
    faceBack.rotation.y = Math.PI;
    faceBack.position.z = -0.0195;

    g.add(edge, rim, faceFront, faceBack);
    g.scale.setScalar(0.001);
    coinsGroup.add(g);

    coins.push({
      group: g,
      orbitAngle: (i / 20) * Math.PI * 2,
      orbitRadius: 0.72 + (i % 5) * 0.22,
      orbitHeight: -0.3 + (i / 20) * 2.15,
      spinSpeed: 2.3 + (i % 5) * 0.45,
      delay: (i / 20) * 0.52,
    });
  }

  // =========================================================================
  // 7. 3D ROYAL BLUE & GOLD GIFT BOXES (14–19s Earning Animation)
  // =========================================================================
  const giftsGroup = new THREE.Group();
  const gifts: GiftBoxItem[] = [];
  const boxBodyGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.22, 0.28));
  const boxLidGeo = trackGeo(new THREE.BoxGeometry(0.31, 0.06, 0.31));
  const ribbonVGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.235, 0.292));
  const ribbonHGeo = trackGeo(new THREE.BoxGeometry(0.292, 0.235, 0.055));
  const bowLoopGeo = trackGeo(new THREE.TorusGeometry(0.05, 0.015, 8, 18));

  const giftPositions = [
    new THREE.Vector3(-1.14, 1.02, 0.28),
    new THREE.Vector3(1.18, 1.14, 0.18),
    new THREE.Vector3(-1.08, -0.34, 0.42),
    new THREE.Vector3(1.1, -0.28, 0.38),
  ];

  giftPositions.forEach((basePos, idx) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(boxBodyGeo, mats.giftBoxBlue);
    const lid = new THREE.Mesh(boxLidGeo, mats.giftBoxBlue);
    lid.position.y = 0.125;
    const ribV = new THREE.Mesh(ribbonVGeo, mats.giftRibbonGold);
    const ribH = new THREE.Mesh(ribbonHGeo, mats.giftRibbonGold);
    const bowL = new THREE.Mesh(bowLoopGeo, mats.giftRibbonGold);
    bowL.position.set(-0.045, 0.185, 0);
    bowL.rotation.z = 0.45;
    const bowR = new THREE.Mesh(bowLoopGeo, mats.giftRibbonGold);
    bowR.position.set(0.045, 0.185, 0);
    bowR.rotation.z = -0.45;

    g.add(body, lid, ribV, ribH, bowL, bowR);
    g.position.copy(basePos);
    g.scale.setScalar(0.001);
    giftsGroup.add(g);

    gifts.push({
      group: g,
      basePos: basePos.clone(),
      phase: idx * 1.4,
      delay: 0.15 + idx * 0.12,
    });
  });

  // =========================================================================
  // 8. SPARKLING DIAMOND STAR BURSTS (24 3D Sparkles)
  // =========================================================================
  const sparklesGroup = new THREE.Group();
  const sparkles: SparkleItem[] = [];
  const starGeo = trackGeo(createFourPointStarGeometry(0.092));

  for (let i = 0; i < 24; i += 1) {
    const mesh = new THREE.Mesh(starGeo, mats.sparkleStarMat);
    const angle = i * 1.78;
    const r = 0.8 + (i % 6) * 0.24;
    const basePos = new THREE.Vector3(
      Math.cos(angle) * r,
      -0.75 + ((i * 41) % 100) / 38,
      Math.sin(angle) * 0.7
    );
    mesh.position.copy(basePos);
    mesh.scale.setScalar(0.001);
    sparklesGroup.add(mesh);

    sparkles.push({
      mesh,
      basePos,
      phase: i * 0.85,
      scaleBase: 0.6 + (i % 4) * 0.28,
    });
  }

  // =========================================================================
  // 9. ZERO-CPU-OVERHEAD LAYERED 3D STARFIELD PARTICLES (Rotated in GPU)
  // =========================================================================
  const particlesGroup = new THREE.Group();
  const buildParticleLayer = (count: number, radiusMax: number, size: number, opacity: number) => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cCyan = new THREE.Color('#38BDF8');
    const cIce = new THREE.Color('#E0F2FE');
    const cBlue = new THREE.Color('#2563EB');

    for (let i = 0; i < count; i += 1) {
      const a = i * 2.39996;
      const r = 0.8 + (((i * 73) % 100) / 100) * radiusMax;
      const y = (((i * 137) % 200) / 100 - 1) * 4.4;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * r;

      const paletteColor = i % 5 === 0 ? cIce : i % 3 === 0 ? cBlue : cCyan;
      colors[i * 3] = paletteColor.r;
      colors[i * 3 + 1] = paletteColor.g;
      colors[i * 3 + 2] = paletteColor.b;
    }

    const pGeo = trackGeo(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pMat = trackMat(
      new THREE.PointsMaterial({
        size,
        map: mats.particleMap,
        vertexColors: true,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const pts = new THREE.Points(pGeo, pMat);
    pts.frustumCulled = false;
    return pts;
  };

  const particlesOuter = buildParticleLayer(200, 3.6, 0.095, 0.78);
  const particlesInner = buildParticleLayer(120, 2.2, 0.068, 0.9);
  particlesGroup.add(particlesOuter, particlesInner);

  // =========================================================================
  // 10. FLOOR CONTACT SHADOW & DUAL HOLOGRAPHIC STUDIO PEDESTAL RINGS
  // =========================================================================
  const floorGroup = new THREE.Group();
  floorGroup.position.set(0, -1.26, 0);

  const shadowGeo = trackGeo(new THREE.PlaneGeometry(2.9, 2.9));
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadowMat);
  contactShadow.position.y = 0;
  floorGroup.add(contactShadow);

  const pedestalGeo = trackGeo(new THREE.PlaneGeometry(3.1, 3.1));
  pedestalGeo.rotateX(-Math.PI / 2);
  const pedestalRing = new THREE.Mesh(pedestalGeo, mats.pedestalRingMat);
  pedestalRing.position.y = 0.025;
  floorGroup.add(pedestalRing);

  const innerFloorGeo = trackGeo(new THREE.TorusGeometry(0.95, 0.015, 10, 56));
  innerFloorGeo.rotateX(Math.PI / 2);
  const pedestalRingInner = new THREE.Mesh(innerFloorGeo, mats.cyanNeonCore);
  pedestalRingInner.position.y = 0.045;
  floorGroup.add(pedestalRingInner);

  // =========================================================================
  // 11. BRAND REVEAL NEON HALO RING (19–24s & Outro)
  // =========================================================================
  const brandBackdropRing = new THREE.Group();
  brandBackdropRing.position.set(0, 0.2, -1.15);

  const haloOuterGeo = trackGeo(new THREE.TorusGeometry(1.86, 0.024, 12, 72));
  const haloOuter = new THREE.Mesh(haloOuterGeo, mats.cyanNeonCore);
  brandBackdropRing.add(haloOuter);

  const haloInnerGeo = trackGeo(new THREE.TorusGeometry(1.48, 0.014, 10, 64));
  const haloInner = new THREE.Mesh(haloInnerGeo, mats.energyRibbon);
  brandBackdropRing.add(haloInner);

  brandBackdropRing.scale.setScalar(0.001);

  return {
    bubblesGroup,
    bubbles,
    eyeFlashGroup,
    eyeFlashRing,
    eyeCoreLeftHalo,
    eyeCoreRightHalo,
    gyroRingsGroup,
    gyroRings,
    energyTrailsGroup,
    energyRibbons,
    shockwaveGroup,
    activationWaveRing,
    outroWaveCyan,
    outroWaveGold,
    coinsGroup,
    coins,
    giftsGroup,
    gifts,
    sparklesGroup,
    sparkles,
    particlesGroup,
    particlesOuter,
    particlesInner,
    floorGroup,
    pedestalRing,
    pedestalRingInner,
    brandBackdropRing,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}
