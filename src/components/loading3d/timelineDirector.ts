import * as THREE from 'three';
import {
  RobotRig,
  ROBOT_EYE_LOCAL_Y,
  ROBOT_EYE_LOCAL_Z,
  ROBOT_EYE_OFFSET_X,
  ROBOT_HEAD_BASE_Y,
} from './buildRobotMascot';
import { StagePropsBundle } from './buildStageProps';
import { IntroMaterialLibrary } from './sceneAssets';

export const INTRO_DURATION_SECONDS = 30.0;

export type IntroPhaseId =
  | 'bubbles'
  | 'eyes'
  | 'reveal'
  | 'activation'
  | 'earning'
  | 'brand'
  | 'loading'
  | 'outro';

export interface IntroDomSnapshot {
  phase: IntroPhaseId;
  elapsedSeconds: number;
  chapterProgressPercent: number;
  earnRewardsOpacity: number;
  earnRewardsTranslateY: number;
  brandRevealOpacity: number;
  brandRevealScale: number;
  loadingHudOpacity: number;
  loadingBarPercent: number;
  outroOpacity: number;
  outroScale: number;
  stageFadeOpacity: number;
}

export interface TimelineLights {
  keyLight: THREE.DirectionalLight;
  rimLightL: THREE.PointLight;
  rimLightR: THREE.PointLight;
  cyanCoreLight: THREE.PointLight;
  goldEarningLight: THREE.PointLight;
}

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function windowEnvelope(
  t: number,
  start: number,
  fadeInEnd: number,
  fadeOutStart: number,
  end: number
): number {
  if (t <= start || t >= end) return 0;
  if (t < fadeInEnd) return smoothstep(start, fadeInEnd, t);
  if (t > fadeOutStart) return 1 - smoothstep(fadeOutStart, end, t);
  return 1;
}

function blinkFactor(t: number, center: number): number {
  const dist = Math.abs(t - center);
  if (dist > 0.11) return 1;
  return 0.08 + 0.92 * smoothstep(0.0, 0.11, dist);
}

export function getPhaseId(t: number): IntroPhaseId {
  if (t < 2.8) return 'bubbles';
  if (t < 5.0) return 'eyes';
  if (t < 9.5) return 'reveal';
  if (t < 14.0) return 'activation';
  if (t < 19.0) return 'earning';
  if (t < 24.0) return 'brand';
  if (t < 27.5) return 'loading';
  return 'outro';
}

export function evaluateIntroTimeline(
  rawSeconds: number,
  camera: THREE.PerspectiveCamera,
  robot: RobotRig,
  props: StagePropsBundle,
  mats: IntroMaterialLibrary,
  lights: TimelineLights
): IntroDomSnapshot {
  const t = Math.max(0, Math.min(INTRO_DURATION_SECONDS, rawSeconds));

  // Robot world positioning across phases
  const brandSlideIn = smoothstep(19.0, 20.2, t);
  const brandSlideOut = smoothstep(23.6, 24.7, t);
  const brandWeight = brandSlideIn * (1 - brandSlideOut);
  const loadingWeight = smoothstep(23.7, 24.75, t);
  const outroLift = smoothstep(27.5, 30.0, t);

  const hoverY = t >= 5.0 ? Math.sin(t * 2.2) * 0.048 : 0;
  const robotWorldX = THREE.MathUtils.lerp(0, -0.78, brandWeight);
  const robotWorldY =
    -0.15 +
    hoverY +
    THREE.MathUtils.lerp(0, 0.36, loadingWeight) -
    brandWeight * 0.06 +
    outroLift * 0.18;
  const robotScale =
    1 - brandWeight * 0.15 - loadingWeight * 0.06 + outroLift * 0.06;

  robot.root.position.set(robotWorldX, robotWorldY, 0);
  robot.root.scale.setScalar(robotScale);
  robot.root.rotation.y =
    THREE.MathUtils.lerp(0, 0.28, brandWeight) +
    Math.sin(t * 0.85) * 0.045 * (t > 9.5 && t < 27.5 ? 1 : 0);

  const restEyeY = -0.15 + ROBOT_HEAD_BASE_Y + ROBOT_EYE_LOCAL_Y;
  const restEyeZ = ROBOT_EYE_LOCAL_Z;

  // =========================================================================
  // CAMERA CHOREOGRAPHY (9:16 Vertical Framing, Continuous Smooth Flow)
  // =========================================================================
  if (t < 2.8) {
    // Intro Pt.1: Floating spheres bouncing in deep royal blue
    const p = easeInOutCubic(t / 2.8);
    _camPos.set(
      Math.sin(t * 0.7) * 0.15,
      THREE.MathUtils.lerp(0.4, restEyeY, p),
      THREE.MathUtils.lerp(4.0, 2.55, p)
    );
    _camLook.set(0, THREE.MathUtils.lerp(0.3, restEyeY, p), 0);
  } else if (t < 5.0) {
    // Intro Pt.2: Spheres coalesce into two glowing eyes
    const p = easeInOutCubic((t - 2.8) / 2.2);
    _camPos.set(0, restEyeY, THREE.MathUtils.lerp(2.55, 2.15, p));
    _camLook.set(0, restEyeY, 0.22 * p);
  } else if (t < 9.5) {
    // Robot Mechanical Reveal
    const p = easeInOutCubic((t - 5.0) / 4.5);
    _camPos.set(
      Math.sin(p * Math.PI) * 0.38,
      THREE.MathUtils.lerp(restEyeY, 0.26, p),
      THREE.MathUtils.lerp(2.15, 5.25, p)
    );
    _camLook.set(0, THREE.MathUtils.lerp(restEyeY, 0.06, p), 0);
  } else if (t < 14.0) {
    // Robot Activation & Thumbs-Up + Energy Flow
    const p = easeInOutCubic((t - 9.5) / 4.5);
    _camPos.set(
      Math.sin(p * Math.PI) * 0.48,
      THREE.MathUtils.lerp(0.26, 0.36, p),
      THREE.MathUtils.lerp(5.25, 4.45, p)
    );
    _camLook.set(0, THREE.MathUtils.lerp(0.06, 0.18, p), 0);
  } else if (t < 19.0) {
    // Earning Animation (Golden Coins + Gifts + Sparkles)
    const p = easeInOutCubic((t - 14.0) / 5.0);
    _camPos.set(
      THREE.MathUtils.lerp(0, -0.22, Math.sin(p * Math.PI)),
      THREE.MathUtils.lerp(0.36, 0.42, p),
      THREE.MathUtils.lerp(4.45, 5.25, p)
    );
    _camLook.set(0, THREE.MathUtils.lerp(0.18, 0.22, p), 0);
  } else if (t < 24.0) {
    // Brand Reveal beside GrindBotPHP logo
    const p = easeInOutCubic((t - 19.0) / 5.0);
    _camPos.set(
      THREE.MathUtils.lerp(0, 0.08, Math.sin(p * Math.PI)),
      THREE.MathUtils.lerp(0.42, 0.18, p),
      THREE.MathUtils.lerp(5.25, 5.5, p)
    );
    _camLook.set(0, THREE.MathUtils.lerp(0.22, 0.02, p), 0);
  } else if (t < 27.5) {
    // Center Wave & Loading Bar
    const p = easeInOutCubic((t - 24.0) / 3.5);
    _camPos.set(0, THREE.MathUtils.lerp(0.18, 0.15, p), THREE.MathUtils.lerp(5.5, 4.95, p));
    _camLook.set(0, THREE.MathUtils.lerp(0.02, -0.04, p), 0);
  } else {
    // Grand Finale Outro (27.5–30.0s): Smooth cinematic hero zoom-out / ascending farewell
    const p = easeInOutCubic((t - 27.5) / 2.5);
    _camPos.set(0, THREE.MathUtils.lerp(0.15, 0.35, p), THREE.MathUtils.lerp(4.95, 3.95, p));
    _camLook.set(0, THREE.MathUtils.lerp(-0.04, 0.16, p), 0);
  }
  camera.position.copy(_camPos);
  camera.lookAt(_camLook);

  // =========================================================================
  // 0–5s: INTRO — GLASS SPHERES BOUNCING -> COALESCING INTO GLOWING EYES
  // =========================================================================
  const bubbleFadeIn = smoothstep(0.0, 0.55, t);
  const convergeP = smoothstep(2.65, 4.25, t);
  const bubbleFadeOut = 1 - smoothstep(4.05, 4.55, t);
  props.bubblesGroup.visible = t < 4.75;

  if (props.bubblesGroup.visible) {
    for (let i = 0; i < props.bubbles.length; i += 1) {
      const b = props.bubbles[i];
      const bounceY = Math.sin(t * b.bounceFreq + b.bouncePhase) * b.bounceAmp;
      const swayX = Math.cos(t * 0.9 + b.bouncePhase) * b.driftX;
      const swayZ = Math.sin(t * 0.8 + b.bouncePhase) * b.driftZ;

      const curX = b.startPos.x + swayX;
      const curY = b.startPos.y + bounceY;
      const curZ = b.startPos.z + swayZ;

      const eyeTargetX = b.targetEyeSide * ROBOT_EYE_OFFSET_X;
      const spiralTwist =
        (1 - convergeP) * Math.sin(convergeP * Math.PI) * 0.48 * b.targetEyeSide;

      b.mesh.position.set(
        THREE.MathUtils.lerp(curX, eyeTargetX, convergeP) + spiralTwist,
        THREE.MathUtils.lerp(curY, restEyeY, convergeP),
        THREE.MathUtils.lerp(curZ, restEyeZ, convergeP)
      );
      const s = Math.max(
        0.0001,
        b.baseScale * bubbleFadeIn * bubbleFadeOut * (1 - convergeP * 0.42)
      );
      b.mesh.scale.setScalar(s);
    }
  }

  // Eyes materialize cleanly at 3.75s and flash bright cyan at 4.15s
  const eyesAppear = easeOutCubic((t - 3.75) / 0.55);
  const flashPulse = windowEnvelope(t, 4.05, 4.3, 4.55, 5.25);
  const blink = Math.min(
    blinkFactor(t, 10.1),
    blinkFactor(t, 10.45),
    blinkFactor(t, 13.0),
    blinkFactor(t, 16.4),
    blinkFactor(t, 21.2),
    blinkFactor(t, 25.3),
    blinkFactor(t, 28.4)
  );

  const eyeShow = t >= 3.75 ? eyesAppear : 0;
  robot.leftEye.visible = eyeShow > 0.005;
  robot.rightEye.visible = eyeShow > 0.005;
  robot.leftEye.scale.set(eyeShow, Math.max(0.01, eyeShow * blink), eyeShow);
  robot.rightEye.scale.set(eyeShow, Math.max(0.01, eyeShow * blink), eyeShow);

  props.eyeFlashGroup.visible = flashPulse > 0.005;
  if (props.eyeFlashGroup.visible) {
    const ringMat = props.eyeFlashRing.material as THREE.MeshBasicMaterial;
    const expand = smoothstep(4.05, 5.2, t);
    props.eyeFlashRing.position.set(0, restEyeY, restEyeZ + 0.04);
    props.eyeFlashRing.scale.setScalar(0.25 + expand * 3.4);
    ringMat.opacity = flashPulse * 0.88;

    props.eyeCoreLeftHalo.position.set(-ROBOT_EYE_OFFSET_X, restEyeY, restEyeZ + 0.05);
    props.eyeCoreRightHalo.position.set(ROBOT_EYE_OFFSET_X, restEyeY, restEyeZ + 0.05);
    const haloScale = 0.35 + flashPulse * 1.05;
    props.eyeCoreLeftHalo.scale.set(haloScale, haloScale, 1);
    props.eyeCoreRightHalo.scale.set(haloScale, haloScale, 1);
    (props.eyeCoreLeftHalo.material as THREE.SpriteMaterial).opacity = flashPulse * 0.94;
    (props.eyeCoreRightHalo.material as THREE.SpriteMaterial).opacity = flashPulse * 0.94;
  }

  // =========================================================================
  // 5–9.5s: ROBOT MECHANICAL ASSEMBLY
  // =========================================================================
  const visorReveal = easeOutCubic((t - 4.95) / 1.15);
  const helmetReveal = easeOutCubic((t - 5.25) / 1.3);
  const earsReveal = easeOutCubic((t - 5.85) / 1.2);
  const antennaReveal = easeOutCubic((t - 6.25) / 1.15);
  const torsoReveal = easeOutCubic((t - 6.1) / 1.45);
  const armsReveal = easeOutCubic((t - 6.85) / 1.45);
  const hoverReveal = easeOutCubic((t - 7.35) / 1.45);

  robot.visorPart.visible = visorReveal > 0.01;
  robot.visorPart.scale.setScalar(Math.max(0.001, visorReveal));
  robot.visorPart.position.z = THREE.MathUtils.lerp(0.15, 0.45, visorReveal);

  robot.helmetPart.visible = helmetReveal > 0.01;
  robot.helmetPart.scale.setScalar(Math.max(0.001, helmetReveal));
  robot.helmetPart.position.set(0, (1 - helmetReveal) * 0.42, (1 - helmetReveal) * -1.2);

  robot.foreheadBand.visible = helmetReveal > 0.01;
  robot.foreheadBand.scale.setScalar(Math.max(0.001, helmetReveal));
  robot.foreheadBand.position.y = THREE.MathUtils.lerp(1.2, 0.56, helmetReveal);

  robot.earPodL.visible = earsReveal > 0.01;
  robot.earPodR.visible = earsReveal > 0.01;
  robot.earPodL.scale.setScalar(Math.max(0.001, earsReveal));
  robot.earPodR.scale.setScalar(Math.max(0.001, earsReveal));
  robot.earPodL.position.x = THREE.MathUtils.lerp(-1.75, -0.78, earsReveal);
  robot.earPodR.position.x = THREE.MathUtils.lerp(1.75, 0.78, earsReveal);

  robot.antennaGroup.visible = antennaReveal > 0.01;
  robot.antennaGroup.scale.setScalar(Math.max(0.001, antennaReveal));
  robot.antennaGroup.position.y = THREE.MathUtils.lerp(0.24, 0.64, antennaReveal);

  robot.torsoGroup.visible = torsoReveal > 0.01;
  robot.torsoGroup.scale.setScalar(Math.max(0.001, torsoReveal));
  robot.torsoGroup.position.y = THREE.MathUtils.lerp(-1.2, -0.02, torsoReveal);
  robot.torsoGroup.rotation.y = (1 - torsoReveal) * 0.65;

  robot.lowerHoverPod.visible = hoverReveal > 0.01;
  robot.lowerHoverPod.scale.setScalar(Math.max(0.001, hoverReveal));
  robot.lowerHoverPod.position.y = THREE.MathUtils.lerp(-1.6, -0.68, hoverReveal);

  robot.leftShoulder.visible = armsReveal > 0.01;
  robot.rightShoulder.visible = armsReveal > 0.01;
  robot.leftShoulder.scale.setScalar(Math.max(0.001, armsReveal));
  robot.rightShoulder.scale.setScalar(Math.max(0.001, armsReveal));
  robot.leftShoulder.position.set(
    THREE.MathUtils.lerp(-1.65, -0.68, armsReveal),
    THREE.MathUtils.lerp(0.45, 0.11, armsReveal),
    0
  );

  const smileAppear = smoothstep(9.2, 9.85, t);
  robot.smileMesh.visible = smileAppear > 0.01;
  const smilePulse = 1 + windowEnvelope(t, 9.7, 10.3, 13.4, 14.0) * 0.18;
  robot.smileMesh.scale.set(smileAppear * smilePulse, smileAppear * smilePulse, smileAppear);

  // =========================================================================
  // EXPRESSIVE ROBOT CHOREOGRAPHY (Thumbs-Up -> Conjure -> Wave -> Outro Wave)
  // =========================================================================
  const thumbsW = windowEnvelope(t, 9.65, 10.45, 13.45, 14.1);
  const conjureW = windowEnvelope(t, 13.95, 14.7, 18.5, 19.2);
  const waveW = smoothstep(24.0, 24.85, t);
  const waveSpeed = t >= 27.5 ? 7.8 : 6.5;
  const waveOsc = waveW > 0.01 ? Math.sin((t - 24.0) * waveSpeed) * 0.36 * waveW : 0;

  robot.headGroup.rotation.y =
    Math.sin(t * 1.05) * 0.065 * (t > 9.5 ? 1 : 0) + brandWeight * 0.15;
  robot.headGroup.rotation.z =
    thumbsW * 0.08 - conjureW * 0.06 + Math.sin((t - 24.0) * 3.2) * 0.06 * waveW;
  robot.headGroup.rotation.x = thumbsW * -0.05 + conjureW * -0.06 + outroLift * -0.04;

  robot.rightShoulder.position.set(
    THREE.MathUtils.lerp(1.65, 0.68, armsReveal),
    THREE.MathUtils.lerp(0.45, 0.11, armsReveal),
    0
  );

  robot.rightShoulder.rotation.set(
    thumbsW * -0.68 + conjureW * -0.78 + waveW * -0.28,
    thumbsW * -0.25 + conjureW * 0.22,
    0.08 + thumbsW * 0.72 + conjureW * 1.18 + waveW * 2.08
  );
  robot.rightForearm.rotation.set(
    thumbsW * -1.08 + conjureW * -0.62 + waveW * -0.24,
    0,
    thumbsW * 0.24 + waveOsc
  );
  robot.rightHand.rotation.set(conjureW * 0.55, thumbsW * 0.38, waveOsc * 0.45);

  robot.rightFingersGroup.rotation.x = thumbsW * 1.35;
  robot.rightFingersGroup.position.y = -0.04 + thumbsW * 0.03;
  robot.rightThumbPivot.rotation.z = thumbsW * 0.48;
  robot.rightThumbPivot.scale.setScalar(1 + thumbsW * 0.22);

  robot.rightPalmEnergyRing.scale.setScalar(
    Math.max(0.001, conjureW * (0.95 + Math.sin(t * 7) * 0.1))
  );
  robot.rightPalmEnergyRing.rotation.z = t * 2.5;

  robot.leftShoulder.rotation.set(
    conjureW * -0.22 + waveW * -0.18 - outroLift * 0.22,
    0,
    -0.08 - thumbsW * 0.14 - conjureW * 0.24 - waveW * 0.18 - outroLift * 0.25
  );
  robot.leftForearm.rotation.set(-0.22 - thumbsW * 0.25 - outroLift * 0.18, 0, -0.08);

  // =========================================================================
  // GYRO ORBITAL RINGS, ENERGY RIBBONS & SHOCKWAVES (Rich 3D Effects!)
  // =========================================================================
  const gyroEnv = smoothstep(5.5, 8.2, t);
  props.gyroRingsGroup.visible = gyroEnv > 0.01;
  props.gyroRingsGroup.position.set(robotWorldX, robotWorldY + 0.15, -0.35);
  props.gyroRingsGroup.scale.setScalar(Math.max(0.001, gyroEnv * (0.9 + outroLift * 0.28)));
  for (let i = 0; i < props.gyroRings.length; i += 1) {
    const gr = props.gyroRings[i];
    const dir = i % 2 === 0 ? 1 : -1;
    gr.rotation.z += 0.006 * dir;
    gr.rotation.y = (0.65 * i + t * (0.35 + i * 0.12)) * dir;
  }

  const energyFlowW = Math.max(
    windowEnvelope(t, 9.7, 10.6, 13.5, 14.2),
    brandWeight * 0.85,
    outroLift * 0.95
  );
  mats.eyeCyanGlow.emissiveIntensity =
    2.25 + flashPulse * 3.1 + energyFlowW * (0.7 + Math.sin(t * 9) * 0.25);
  mats.cyanNeonCore.emissiveIntensity = 1.65 + energyFlowW * (1.15 + Math.sin(t * 8) * 0.35);
  mats.chestBadgeMat.emissiveIntensity = 0.42 + energyFlowW * 0.95;
  mats.energyRibbon.opacity = energyFlowW * 0.85;

  props.energyTrailsGroup.visible = energyFlowW > 0.02;
  props.energyTrailsGroup.position.set(robotWorldX, robotWorldY, 0);
  props.energyTrailsGroup.rotation.y = t * 1.55;
  props.energyTrailsGroup.scale.setScalar(0.85 + energyFlowW * 0.28);

  // Activation shockwave (10.1–11.6s) + Grand Outro Cyan & Gold Shockwaves (27.5–30.0s)
  const actWaveEnv = windowEnvelope(t, 10.0, 10.25, 10.8, 11.6);
  const outroCyanEnv = windowEnvelope(t, 27.5, 27.8, 28.9, 29.9);
  const outroGoldEnv = windowEnvelope(t, 27.85, 28.2, 29.2, 30.0);

  props.shockwaveGroup.visible = actWaveEnv > 0.01 || outroCyanEnv > 0.01 || outroGoldEnv > 0.01;
  props.shockwaveGroup.position.set(robotWorldX, robotWorldY - 0.05, 0.35);

  props.activationWaveRing.visible = actWaveEnv > 0.01;
  if (props.activationWaveRing.visible) {
    const exp = smoothstep(10.0, 11.6, t);
    props.activationWaveRing.scale.setScalar(0.3 + exp * 3.4);
    (props.activationWaveRing.material as THREE.MeshBasicMaterial).opacity = actWaveEnv * 0.72;
  }

  props.outroWaveCyan.visible = outroCyanEnv > 0.01;
  if (props.outroWaveCyan.visible) {
    const exp = smoothstep(27.5, 29.9, t);
    props.outroWaveCyan.scale.setScalar(0.3 + exp * 4.4);
    (props.outroWaveCyan.material as THREE.MeshBasicMaterial).opacity = outroCyanEnv * 0.85;
  }

  props.outroWaveGold.visible = outroGoldEnv > 0.01;
  if (props.outroWaveGold.visible) {
    const exp = smoothstep(27.85, 30.0, t);
    props.outroWaveGold.scale.setScalar(0.25 + exp * 4.0);
    (props.outroWaveGold.material as THREE.MeshBasicMaterial).opacity = outroGoldEnv * 0.78;
  }

  // =========================================================================
  // 14–19s: GOLDEN COINS, GIFT BOXES & SPARKLES
  // =========================================================================
  const earningEnv = windowEnvelope(t, 14.0, 14.8, 18.4, 19.2);
  props.coinsGroup.visible = earningEnv > 0.01;
  if (props.coinsGroup.visible) {
    const localT = t - 14.0;
    for (let i = 0; i < props.coins.length; i += 1) {
      const c = props.coins[i];
      const spawn = easeOutCubic((localT - c.delay) / 0.85) * earningEnv;
      const angle = c.orbitAngle + localT * 1.4;
      const r = THREE.MathUtils.lerp(0.18, c.orbitRadius, spawn);
      const liftY = THREE.MathUtils.lerp(
        0.35,
        c.orbitHeight + Math.sin(localT * 2.2 + i) * 0.14,
        spawn
      );
      c.group.position.set(
        robotWorldX + Math.cos(angle) * r,
        robotWorldY + liftY,
        Math.sin(angle) * r * 0.85
      );
      c.group.rotation.y = localT * c.spinSpeed + i;
      c.group.rotation.x = Math.sin(localT * 2 + i) * 0.22;
      c.group.scale.setScalar(Math.max(0.001, spawn));
    }
  }

  props.giftsGroup.visible = earningEnv > 0.01;
  if (props.giftsGroup.visible) {
    const localT = t - 14.0;
    for (let i = 0; i < props.gifts.length; i += 1) {
      const g = props.gifts[i];
      const spawn = easeOutCubic((localT - g.delay) / 0.75) * earningEnv;
      g.group.position.set(
        g.basePos.x,
        g.basePos.y + Math.sin(localT * 2.6 + g.phase) * 0.12,
        g.basePos.z
      );
      g.group.rotation.y = localT * 1.15 + g.phase;
      g.group.rotation.z = Math.sin(localT * 2 + g.phase) * 0.09;
      g.group.scale.setScalar(Math.max(0.001, spawn * 0.94));
    }
  }

  const sparkleEnv = Math.max(earningEnv, energyFlowW * 0.65);
  props.sparklesGroup.visible = sparkleEnv > 0.02;
  if (props.sparklesGroup.visible) {
    for (let i = 0; i < props.sparkles.length; i += 1) {
      const sp = props.sparkles[i];
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(t * 4.4 + sp.phase));
      sp.mesh.position.set(
        sp.basePos.x + Math.sin(t * 0.8 + sp.phase) * 0.09,
        sp.basePos.y + Math.cos(t * 0.9 + sp.phase) * 0.09,
        sp.basePos.z
      );
      sp.mesh.rotation.y = t * 1.9 + sp.phase;
      sp.mesh.scale.setScalar(Math.max(0.001, sp.scaleBase * twinkle * sparkleEnv));
    }
  }

  // =========================================================================
  // FLOOR PEDESTAL, BRAND HALO & GPU-ROTATED STARFIELD (Zero Buffer Upload!)
  // =========================================================================
  props.floorGroup.visible = hoverReveal > 0.02;
  props.floorGroup.position.set(robotWorldX, robotWorldY - 1.08, 0);
  props.floorGroup.scale.setScalar(Math.max(0.001, hoverReveal * robotScale));
  props.pedestalRing.rotation.z = -t * 0.34;
  props.pedestalRingInner.rotation.z = t * 0.52;

  const haloActive = Math.max(brandWeight, outroLift);
  props.brandBackdropRing.visible = haloActive > 0.02;
  props.brandBackdropRing.scale.setScalar(Math.max(0.001, haloActive * (1 + outroLift * 0.15)));
  props.brandBackdropRing.rotation.z = t * 0.28;

  // Smooth GPU-only rotation of layered particle fields (0ms CPU array updates!)
  props.particlesOuter.rotation.y = t * 0.09;
  props.particlesOuter.rotation.x = Math.sin(t * 0.18) * 0.08;
  props.particlesInner.rotation.y = -t * 0.14;
  props.particlesInner.position.y = Math.sin(t * 0.45) * 0.18;

  // Dynamic neon lights across scenes
  lights.cyanCoreLight.intensity =
    1.6 + flashPulse * 4.2 + energyFlowW * 2.2 + brandWeight * 1.5 + outroLift * 2.4;
  lights.rimLightL.intensity = 2.8 + brandWeight * 2.4 + energyFlowW * 1.2 + outroLift * 1.6;
  lights.rimLightR.intensity = 2.8 + brandWeight * 2.4 + energyFlowW * 1.2 + outroLift * 1.6;
  lights.goldEarningLight.intensity = earningEnv * 4.4 + outroGoldEnv * 3.0;

  // =========================================================================
  // SEMANTIC DOM OVERLAY STATE
  // =========================================================================
  const earnRewardsOpacity = windowEnvelope(t, 14.3, 15.05, 18.2, 18.95);
  const earnRewardsTranslateY = (1 - smoothstep(14.3, 15.1, t)) * 18;

  const brandRevealOpacity = windowEnvelope(t, 19.25, 20.1, 23.45, 24.2);
  const brandRevealScale = 0.92 + smoothstep(19.25, 20.1, t) * 0.08;

  // Loading bar appears cleanly at 24.2s, hits 100% by 27.4s, then smoothly yields to 27.5–30s Outro!
  const loadingHudOpacity = windowEnvelope(t, 24.2, 24.85, 27.35, 27.95);
  const loadingBarPercent = clamp01((t - 24.3) / (27.35 - 24.3)) * 100;

  // Grand Finale Outro banner (27.65–29.85s) + overall fade out at 29.2–30.0s
  const outroOpacity = windowEnvelope(t, 27.65, 28.25, 29.25, 29.85);
  const outroScale = 0.9 + smoothstep(27.65, 28.3, t) * 0.12;
  const stageFadeOpacity = t > 29.2 ? 1 - smoothstep(29.2, 30.0, t) : 1;

  return {
    phase: getPhaseId(t),
    elapsedSeconds: t,
    chapterProgressPercent: (t / INTRO_DURATION_SECONDS) * 100,
    earnRewardsOpacity,
    earnRewardsTranslateY,
    brandRevealOpacity,
    brandRevealScale,
    loadingHudOpacity,
    loadingBarPercent,
    outroOpacity,
    outroScale,
    stageFadeOpacity,
  };
}
