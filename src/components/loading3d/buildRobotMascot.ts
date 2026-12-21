import * as THREE from 'three';
import { IntroMaterialLibrary } from './sceneAssets';

export interface RobotRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  headShellGroup: THREE.Group;
  helmetPart: THREE.Group;
  visorPart: THREE.Mesh;
  foreheadBand: THREE.Mesh;
  earPodL: THREE.Group;
  earPodR: THREE.Group;
  antennaGroup: THREE.Group;
  antennaOrb: THREE.Mesh;
  leftEye: THREE.Group;
  rightEye: THREE.Group;
  smileMesh: THREE.Mesh;
  torsoGroup: THREE.Group;
  chestRing: THREE.Mesh;
  chestBadge: THREE.Mesh;
  lowerHoverPod: THREE.Group;
  hoverRing: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftForearm: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightForearm: THREE.Group;
  rightHand: THREE.Group;
  rightThumbPivot: THREE.Group;
  rightFingersGroup: THREE.Group;
  rightPalmEnergyRing: THREE.Mesh;
  dispose: () => void;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + width - r, y);
  s.quadraticCurveTo(x + width, y, x + width, y + r);
  s.lineTo(x + width, y + height - r);
  s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  s.lineTo(x + r, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export const ROBOT_EYE_OFFSET_X = 0.23;
export const ROBOT_HEAD_BASE_Y = 0.86;
export const ROBOT_EYE_LOCAL_Y = 0.03;
export const ROBOT_EYE_LOCAL_Z = 0.56;

export function buildRobotMascot(mats: IntroMaterialLibrary): RobotRig {
  const geometries: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const root = new THREE.Group();
  root.name = 'GrindBotRoot';

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // =========================================================================
  // 1. HEAD ASSEMBLY (Glossy White Helmet + Sapphire Visor + Cyan Digital Face)
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, ROBOT_HEAD_BASE_Y, 0);
  bodyPivot.add(headGroup);

  const headShellGroup = new THREE.Group();
  headGroup.add(headShellGroup);

  // Main rounded sculpted helmet
  const helmetPart = new THREE.Group();
  headShellGroup.add(helmetPart);

  const helmetShape = createRoundedRectShape(1.16, 0.94, 0.36);
  const helmetGeo = track(
    new THREE.ExtrudeGeometry(helmetShape, {
      depth: 0.68,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.16,
      bevelSegments: 10,
      curveSegments: 24,
    })
  );
  helmetGeo.center();
  const helmetMesh = new THREE.Mesh(helmetGeo, mats.robotWhiteArmor);
  helmetMesh.castShadow = true;
  helmetMesh.receiveShadow = true;
  helmetPart.add(helmetMesh);

  // Top cobalt forehead accent crest
  const bandShape = createRoundedRectShape(0.46, 0.1, 0.045);
  const bandGeo = track(
    new THREE.ExtrudeGeometry(bandShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 5,
      curveSegments: 14,
    })
  );
  bandGeo.center();
  const foreheadBand = new THREE.Mesh(bandGeo, mats.robotBlueMetal);
  foreheadBand.position.set(0, 0.56, 0.15);
  foreheadBand.castShadow = true;
  headShellGroup.add(foreheadBand);

  // Deep sapphire curved visor inset
  const visorShape = createRoundedRectShape(0.92, 0.64, 0.24);
  const visorGeo = track(
    new THREE.ExtrudeGeometry(visorShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 6,
      curveSegments: 20,
    })
  );
  visorGeo.center();
  const visorPart = new THREE.Mesh(visorGeo, mats.robotVisorGlass);
  visorPart.position.set(0, -0.02, 0.45);
  headShellGroup.add(visorPart);

  // Visor cyan outer trim bezel
  const visorRimGeo = track(
    new THREE.TorusGeometry(0.49, 0.015, 10, 48)
  );
  visorRimGeo.scale(1.1, 0.78, 1);
  const visorRim = new THREE.Mesh(visorRimGeo, mats.cyanNeonCore);
  visorRim.position.set(0, -0.02, 0.49);
  headShellGroup.add(visorRim);

  // Glowing Futuristic Eyes (anchored inside headGroup, visible during 3-5s Eye Formation)
  const buildEye = (xOffset: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(xOffset, ROBOT_EYE_LOCAL_Y, ROBOT_EYE_LOCAL_Z);

    const coreGeo = track(new THREE.CapsuleGeometry(0.068, 0.11, 12, 24));
    const core = new THREE.Mesh(coreGeo, mats.eyeCyanGlow);
    core.scale.set(1.05, 1.0, 0.55);
    g.add(core);

    const glintGeo = track(new THREE.SphereGeometry(0.026, 12, 12));
    const glintMat = mats.robotWhiteArmor;
    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(-0.024, 0.045, 0.035);
    g.add(glint);

    return g;
  };
  const leftEye = buildEye(-ROBOT_EYE_OFFSET_X);
  const rightEye = buildEye(ROBOT_EYE_OFFSET_X);
  headGroup.add(leftEye, rightEye);

  // Friendly Digital Smile Curve
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.15, -0.17, 0.555),
    new THREE.Vector3(0, -0.255, 0.568),
    new THREE.Vector3(0.15, -0.17, 0.555)
  );
  const smileGeo = track(new THREE.TubeGeometry(smileCurve, 24, 0.022, 12, false));
  const smileMesh = new THREE.Mesh(smileGeo, mats.eyeCyanGlow);
  headGroup.add(smileMesh);

  // Left & Right Metallic Cobalt Ear Pods with glowing cyan ring
  const buildEarPod = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.78, -0.02, 0.02);

    const podGeo = track(new THREE.CapsuleGeometry(0.13, 0.24, 10, 20));
    const pod = new THREE.Mesh(podGeo, mats.robotBlueMetal);
    pod.castShadow = true;
    g.add(pod);

    const ringGeo = track(new THREE.TorusGeometry(0.125, 0.018, 10, 28));
    const ring = new THREE.Mesh(ringGeo, mats.cyanNeonCore);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = side * 0.08;
    g.add(ring);

    const capGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 20));
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, mats.robotTitanium);
    cap.position.x = -side * 0.05;
    g.add(cap);

    return g;
  };
  const earPodL = buildEarPod(-1);
  const earPodR = buildEarPod(1);
  headShellGroup.add(earPodL, earPodR);

  // Futuristic Antenna Mast + Glowing Energy Node
  const antennaGroup = new THREE.Group();
  antennaGroup.position.set(0, 0.64, -0.02);
  headShellGroup.add(antennaGroup);

  const mastGeo = track(new THREE.CylinderGeometry(0.036, 0.052, 0.26, 18));
  const mast = new THREE.Mesh(mastGeo, mats.robotBlueMetal);
  mast.position.y = 0.1;
  antennaGroup.add(mast);

  const collarGeo = track(new THREE.TorusGeometry(0.055, 0.014, 10, 24));
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, mats.robotTitanium);
  collar.position.y = 0.01;
  antennaGroup.add(collar);

  const orbGeo = track(new THREE.SphereGeometry(0.095, 24, 24));
  const antennaOrb = new THREE.Mesh(orbGeo, mats.eyeCyanGlow);
  antennaOrb.position.y = 0.26;
  antennaGroup.add(antennaOrb);

  // =========================================================================
  // 2. NECK PISTON & TORSO CHASSIS (Glossy White + Metallic Cobalt + "G" Core)
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, -0.02, 0);
  bodyPivot.add(torsoGroup);

  // Brushed titanium articulated neck joint
  const neckGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 0.24, 24));
  const neck = new THREE.Mesh(neckGeo, mats.robotTitanium);
  neck.position.set(0, 0.34, 0);
  torsoGroup.add(neck);

  // Sculpted armored torso
  const torsoLathePoints = [
    new THREE.Vector2(0.001, -0.52),
    new THREE.Vector2(0.32, -0.5),
    new THREE.Vector2(0.49, -0.34),
    new THREE.Vector2(0.58, -0.08),
    new THREE.Vector2(0.59, 0.14),
    new THREE.Vector2(0.51, 0.28),
    new THREE.Vector2(0.3, 0.32),
    new THREE.Vector2(0.001, 0.33),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoLathePoints, 36));
  torsoGeo.scale(1.04, 1.0, 0.84);
  const torsoMesh = new THREE.Mesh(torsoGeo, mats.robotWhiteArmor);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // Metallic Cobalt Shoulder Mantle / Collar Trim
  const mantleGeo = track(new THREE.TorusGeometry(0.46, 0.065, 14, 36));
  mantleGeo.rotateX(Math.PI / 2);
  mantleGeo.scale(1.06, 0.84, 1.0);
  const mantle = new THREE.Mesh(mantleGeo, mats.robotBlueMetal);
  mantle.position.set(0, 0.2, 0);
  torsoGroup.add(mantle);

  // Side neon energy vents
  for (const side of [-1, 1] as const) {
    const finGeo = track(new THREE.CapsuleGeometry(0.032, 0.22, 8, 14));
    const fin = new THREE.Mesh(finGeo, mats.cyanNeonCore);
    fin.position.set(side * 0.56, -0.04, -0.08);
    fin.rotation.z = side * -0.18;
    torsoGroup.add(fin);
  }

  // Chest Core Reactor ("G" Emblem + Glowing Cyan Halo)
  const chestBezelGeo = track(new THREE.TorusGeometry(0.225, 0.028, 12, 36));
  const chestBezel = new THREE.Mesh(chestBezelGeo, mats.robotTitanium);
  chestBezel.position.set(0, -0.05, 0.475);
  torsoGroup.add(chestBezel);

  const chestRingGeo = track(new THREE.TorusGeometry(0.255, 0.015, 10, 36));
  const chestRing = new THREE.Mesh(chestRingGeo, mats.cyanNeonCore);
  chestRing.position.set(0, -0.05, 0.482);
  torsoGroup.add(chestRing);

  const chestDiscGeo = track(new THREE.CircleGeometry(0.205, 36));
  const chestBadge = new THREE.Mesh(chestDiscGeo, mats.chestBadgeMat);
  chestBadge.position.set(0, -0.05, 0.492);
  torsoGroup.add(chestBadge);

  // =========================================================================
  // 3. LOWER HOVER POD & ELECTRIC ENERGY RING
  // =========================================================================
  const lowerHoverPod = new THREE.Group();
  lowerHoverPod.position.set(0, -0.68, 0);
  bodyPivot.add(lowerHoverPod);

  const pelvisGeo = track(new THREE.CylinderGeometry(0.36, 0.22, 0.26, 28));
  const pelvis = new THREE.Mesh(pelvisGeo, mats.robotBlueMetal);
  pelvis.castShadow = true;
  lowerHoverPod.add(pelvis);

  const hoverRimGeo = track(new THREE.CylinderGeometry(0.26, 0.14, 0.14, 28));
  const hoverRim = new THREE.Mesh(hoverRimGeo, mats.robotWhiteArmor);
  hoverRim.position.y = -0.17;
  lowerHoverPod.add(hoverRim);

  const hoverRingGeo = track(new THREE.TorusGeometry(0.22, 0.024, 12, 36));
  hoverRingGeo.rotateX(Math.PI / 2);
  const hoverRing = new THREE.Mesh(hoverRingGeo, mats.eyeCyanGlow);
  hoverRing.position.y = -0.25;
  lowerHoverPod.add(hoverRing);

  // =========================================================================
  // 4. ARTICULATED ARMS & HANDS (Supports Neutral, Thumbs-Up, Conjure & Wave)
  // =========================================================================
  const buildLeftArm = () => {
    const shoulder = new THREE.Group();
    shoulder.position.set(-0.68, 0.11, 0);

    const jointGeo = track(new THREE.SphereGeometry(0.115, 20, 20));
    const sJoint = new THREE.Mesh(jointGeo, mats.robotTitanium);
    shoulder.add(sJoint);

    const upperArmGeo = track(new THREE.CapsuleGeometry(0.088, 0.2, 10, 18));
    const upperArm = new THREE.Mesh(upperArmGeo, mats.robotWhiteArmor);
    upperArm.position.set(-0.04, -0.18, 0);
    upperArm.rotation.z = -0.18;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(-0.08, -0.34, 0);
    shoulder.add(forearm);

    const eJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.086, 18, 18)),
      mats.robotBlueMetal
    );
    forearm.add(eJoint);

    const lowerGeo = track(new THREE.CapsuleGeometry(0.095, 0.2, 10, 18));
    const lower = new THREE.Mesh(lowerGeo, mats.robotWhiteArmor);
    lower.position.set(0, -0.18, 0.03);
    lower.castShadow = true;
    forearm.add(lower);

    const cuffGeo = track(new THREE.TorusGeometry(0.096, 0.018, 10, 24));
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, mats.cyanNeonCore);
    cuff.position.set(0, -0.29, 0.03);
    forearm.add(cuff);

    const hand = new THREE.Group();
    hand.position.set(0, -0.36, 0.04);
    forearm.add(hand);

    const palmGeo = track(new THREE.SphereGeometry(0.115, 18, 18));
    palmGeo.scale(0.95, 1.05, 0.85);
    const palm = new THREE.Mesh(palmGeo, mats.robotWhiteArmor);
    hand.add(palm);

    const padGeo = track(new THREE.SphereGeometry(0.045, 12, 12));
    const pad = new THREE.Mesh(padGeo, mats.cyanNeonCore);
    pad.position.set(0.05, 0, 0.06);
    hand.add(pad);

    return { shoulder, forearm, hand };
  };

  const buildRightArm = () => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.68, 0.11, 0);

    const sJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.115, 20, 20)),
      mats.robotTitanium
    );
    shoulder.add(sJoint);

    const upperArm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.088, 0.2, 10, 18)),
      mats.robotWhiteArmor
    );
    upperArm.position.set(0.04, -0.18, 0);
    upperArm.rotation.z = 0.18;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(0.08, -0.34, 0);
    shoulder.add(forearm);

    const eJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.086, 18, 18)),
      mats.robotBlueMetal
    );
    forearm.add(eJoint);

    const lower = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.095, 0.2, 10, 18)),
      mats.robotWhiteArmor
    );
    lower.position.set(0, -0.18, 0.03);
    lower.castShadow = true;
    forearm.add(lower);

    const cuffGeo = track(new THREE.TorusGeometry(0.096, 0.018, 10, 24));
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, mats.cyanNeonCore);
    cuff.position.set(0, -0.29, 0.03);
    forearm.add(cuff);

    const hand = new THREE.Group();
    hand.position.set(0, -0.36, 0.04);
    forearm.add(hand);

    // Sculpted palm base
    const palmGeo = track(new THREE.CapsuleGeometry(0.088, 0.08, 12, 18));
    palmGeo.scale(1.05, 1.0, 0.72);
    const palm = new THREE.Mesh(palmGeo, mats.robotWhiteArmor);
    hand.add(palm);

    // Palm glowing cyan energy ring (activates when conjuring coins)
    const palmRingGeo = track(new THREE.TorusGeometry(0.14, 0.014, 10, 28));
    palmRingGeo.rotateX(Math.PI / 2);
    const rightPalmEnergyRing = new THREE.Mesh(palmRingGeo, mats.eyeCyanGlow);
    rightPalmEnergyRing.position.set(0, 0.12, 0.08);
    rightPalmEnergyRing.scale.setScalar(0.001);
    hand.add(rightPalmEnergyRing);

    // Articulated Fingers cluster (curls cleanly into fist during Thumbs-Up)
    const rightFingersGroup = new THREE.Group();
    rightFingersGroup.position.set(0, -0.04, 0);
    hand.add(rightFingersGroup);
    for (let i = 0; i < 3; i += 1) {
      const fGeo = track(new THREE.CapsuleGeometry(0.028, 0.065, 8, 12));
      const finger = new THREE.Mesh(fGeo, mats.robotWhiteArmor);
      finger.position.set((i - 1) * 0.044, -0.055, 0.02);
      rightFingersGroup.add(finger);
    }

    // Articulated Thumb (extends upward during Thumbs-Up!)
    const rightThumbPivot = new THREE.Group();
    rightThumbPivot.position.set(-0.08, 0.02, 0.02);
    hand.add(rightThumbPivot);

    const thumbGeo = track(new THREE.CapsuleGeometry(0.034, 0.095, 10, 14));
    const thumbMesh = new THREE.Mesh(thumbGeo, mats.robotWhiteArmor);
    thumbMesh.position.set(-0.02, 0.06, 0);
    rightThumbPivot.add(thumbMesh);

    const thumbCap = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.036, 12, 12)),
      mats.robotBlueMetal
    );
    thumbCap.position.set(-0.02, 0.01, 0);
    rightThumbPivot.add(thumbCap);

    return { shoulder, forearm, hand, rightThumbPivot, rightFingersGroup, rightPalmEnergyRing };
  };

  const leftArm = buildLeftArm();
  const rightArm = buildRightArm();
  bodyPivot.add(leftArm.shoulder, rightArm.shoulder);

  return {
    root,
    bodyPivot,
    headGroup,
    headShellGroup,
    helmetPart,
    visorPart,
    foreheadBand,
    earPodL,
    earPodR,
    antennaGroup,
    antennaOrb,
    leftEye,
    rightEye,
    smileMesh,
    torsoGroup,
    chestRing,
    chestBadge,
    lowerHoverPod,
    hoverRing,
    leftShoulder: leftArm.shoulder,
    leftForearm: leftArm.forearm,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightForearm: rightArm.forearm,
    rightHand: rightArm.hand,
    rightThumbPivot: rightArm.rightThumbPivot,
    rightFingersGroup: rightArm.rightFingersGroup,
    rightPalmEnergyRing: rightArm.rightPalmEnergyRing,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
