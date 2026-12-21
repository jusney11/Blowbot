import * as THREE from 'three';

export interface IntroMaterialLibrary {
  robotWhiteArmor: THREE.MeshPhysicalMaterial;
  robotBlueMetal: THREE.MeshPhysicalMaterial;
  robotTitanium: THREE.MeshStandardMaterial;
  robotVisorGlass: THREE.MeshPhysicalMaterial;
  eyeCyanGlow: THREE.MeshStandardMaterial;
  cyanNeonCore: THREE.MeshStandardMaterial;
  energyRibbon: THREE.MeshStandardMaterial;
  glassBubble: THREE.MeshPhysicalMaterial;
  glassBubbleHighlight: THREE.MeshPhysicalMaterial;
  goldCoin: THREE.MeshPhysicalMaterial;
  goldCoinFace: THREE.MeshPhysicalMaterial;
  giftBoxBlue: THREE.MeshPhysicalMaterial;
  giftRibbonGold: THREE.MeshPhysicalMaterial;
  chestBadgeMat: THREE.MeshStandardMaterial;
  pedestalRingMat: THREE.MeshStandardMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  sparkleStarMat: THREE.MeshStandardMaterial;
  particleMap: THREE.CanvasTexture;
  textures: THREE.Texture[];
  dispose: () => void;
}

function createChestLogoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);

  // Outer cobalt core disc
  const grad = ctx.createRadialGradient(210, 180, 30, 256, 256, 250);
  grad.addColorStop(0, '#60A5FA');
  grad.addColorStop(0.55, '#2563EB');
  grad.addColorStop(1, '#0F2A7A');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.fill();

  // Inner metallic cyan bezel ring
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp G mark matching GrindBotPHP mascot
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.85)';
  ctx.shadowBlur = 18;
  ctx.font = '900 280px Sora, "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G', 256, 272);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCoinFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Brushed radial gold gradient
  const grad = ctx.createRadialGradient(200, 180, 24, 256, 256, 256);
  grad.addColorStop(0, '#FFF8C5');
  grad.addColorStop(0.45, '#FACC15');
  grad.addColorStop(0.85, '#EAB308');
  grad.addColorStop(1, '#B45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concentric lathe lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let r = 36; r < 245; r += 10) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer coin rim ring
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(256, 256, 212, 0, Math.PI * 2);
  ctx.stroke();

  // Embossed Philippine Peso / GrindBot Star Crest
  ctx.fillStyle = '#FEF9C3';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 6;
  ctx.font = '900 230px Sora, "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText('₱', 256, 268);
  ctx.fillText('₱', 256, 268);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createParticleGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(186, 230, 253, 0.92)');
  grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.42)');
  grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0, 'rgba(2, 8, 32, 0.82)');
  grad.addColorStop(0.45, 'rgba(3, 18, 66, 0.48)');
  grad.addColorStop(1, 'rgba(3, 18, 66, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPedestalRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Subtle royal blue & cyan concentric rings
  const glow = ctx.createRadialGradient(256, 256, 60, 256, 256, 248);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
  glow.addColorStop(0.55, 'rgba(37, 99, 235, 0.16)');
  glow.addColorStop(1, 'rgba(2, 11, 46, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 206, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 256, 174, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 134, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createIntroMaterials(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): IntroMaterialLibrary {
  const chestTex = createChestLogoTexture(maxAnisotropy);
  const coinFaceTex = createCoinFaceTexture(maxAnisotropy);
  const particleMap = createParticleGlowTexture();
  const shadowTex = createContactShadowTexture();
  const pedestalTex = createPedestalRingTexture(maxAnisotropy);

  const robotWhiteArmor = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F3F8FF'),
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35,
  });

  const robotBlueMetal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1D56E8'),
    roughness: 0.2,
    metalness: 0.85,
    anisotropy: 0.72,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55,
  });

  const robotTitanium = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7C97BF'),
    roughness: 0.28,
    metalness: 0.86,
    envMapIntensity: 1.25,
  });

  const robotVisorGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#041547'),
    roughness: 0.05,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.65,
  });

  const eyeCyanGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E0F7FF'),
    emissive: new THREE.Color('#00E5FF'),
    emissiveIntensity: 2.35,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 1,
  });

  const cyanNeonCore = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7DD3FC'),
    emissive: new THREE.Color('#22D3EE'),
    emissiveIntensity: 1.9,
    roughness: 0.12,
    metalness: 0.1,
  });

  const energyRibbon = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#BAE6FD'),
    emissive: new THREE.Color('#0EA5E9'),
    emissiveIntensity: 2.1,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Fast single-pass iridescent physical glass bubbles (60fps smooth with vivid studio HDR reflections)
  const glassBubble = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#7DD3FC'),
    emissive: new THREE.Color('#0284C7'),
    emissiveIntensity: 0.28,
    metalness: 0.12,
    roughness: 0.03,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.48,
    iridescence: 1.0,
    iridescenceIOR: 1.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.1,
    depthWrite: false,
  });

  const glassBubbleHighlight = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E0F2FE'),
    emissive: new THREE.Color('#38BDF8'),
    emissiveIntensity: 0.68,
    metalness: 0.14,
    roughness: 0.03,
    transparent: true,
    opacity: isSoftwareGl ? 0.5 : 0.58,
    iridescence: 1.0,
    iridescenceIOR: 1.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
    depthWrite: false,
  });

  const goldCoin = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FACC15'),
    metalness: 0.94,
    roughness: 0.16,
    anisotropy: 0.82,
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
    emissive: new THREE.Color('#B45309'),
    emissiveIntensity: 0.24,
    envMapIntensity: 1.6,
  });

  const goldCoinFace = new THREE.MeshPhysicalMaterial({
    map: coinFaceTex,
    metalness: 0.9,
    roughness: 0.18,
    anisotropy: 0.78,
    clearcoat: 0.75,
    emissive: new THREE.Color('#CA8A04'),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.5,
  });

  const giftBoxBlue = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1D4ED8'),
    metalness: 0.48,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.4,
  });

  const giftRibbonGold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FDE047'),
    metalness: 0.9,
    roughness: 0.18,
    clearcoat: 0.8,
    emissive: new THREE.Color('#D97706'),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.5,
  });

  const chestBadgeMat = new THREE.MeshStandardMaterial({
    map: chestTex,
    roughness: 0.18,
    metalness: 0.2,
    emissive: new THREE.Color('#2563EB'),
    emissiveMap: chestTex,
    emissiveIntensity: 0.5,
  });

  const pedestalRingMat = new THREE.MeshStandardMaterial({
    map: pedestalTex,
    transparent: true,
    opacity: 0.92,
    roughness: 0.25,
    metalness: 0.2,
    emissive: new THREE.Color('#38BDF8'),
    emissiveMap: pedestalTex,
    emissiveIntensity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const sparkleStarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FEF9C3'),
    emissive: new THREE.Color('#FDE047'),
    emissiveIntensity: 1.9,
    roughness: 0.1,
    metalness: 0.3,
  });

  const textures = [chestTex, coinFaceTex, particleMap, shadowTex, pedestalTex];
  const materials = [
    robotWhiteArmor,
    robotBlueMetal,
    robotTitanium,
    robotVisorGlass,
    eyeCyanGlow,
    cyanNeonCore,
    energyRibbon,
    glassBubble,
    glassBubbleHighlight,
    goldCoin,
    goldCoinFace,
    giftBoxBlue,
    giftRibbonGold,
    chestBadgeMat,
    pedestalRingMat,
    contactShadowMat,
    sparkleStarMat,
  ];

  return {
    robotWhiteArmor,
    robotBlueMetal,
    robotTitanium,
    robotVisorGlass,
    eyeCyanGlow,
    cyanNeonCore,
    energyRibbon,
    glassBubble,
    glassBubbleHighlight,
    goldCoin,
    goldCoinFace,
    giftBoxBlue,
    giftRibbonGold,
    chestBadgeMat,
    pedestalRingMat,
    contactShadowMat,
    sparkleStarMat,
    particleMap,
    textures,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
