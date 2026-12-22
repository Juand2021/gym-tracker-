import type * as THREE from "three";
import { box } from "./bench-press";
import { addSeatBench } from "./face-pull";
import { buildDHandle } from "./fly";
import {
  buildFist,
  buildMannequin,
  MANNEQUIN,
  makeMaterials,
  orientFist,
  solveArmIK,
  type ArmRig,
  type Mannequin,
} from "./mannequin";
import type { ExerciseScene } from "./pushdown";
import {
  createStage,
  disposeScene,
  orbitCamera,
  placeBetween,
  repCycle,
  type CameraOrbit,
} from "./stage";

type T = typeof THREE;

/** Sentado en un asiento a 52 cm; `reach` estira las piernas hacia el apoyapiés. */
function sit(man: Mannequin, spread: number, reach = 0.1) {
  man.root.position.set(0, -0.41, 0.02);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-Math.PI / 2, 0, leg.side * spread);
    leg.knee.rotation.set(Math.PI / 2 - reach, 0, 0);
  }
}

function equipment(three: T) {
  return {
    pad: new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 }),
    frame: new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 }),
    rubber: new three.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 }),
  };
}

type TowerMats = { frame: THREE.Material; dark: THREE.Material; steel: THREE.Material; accent: THREE.Material };

/**
 * Torre de placas frente al atleta. La polea sale hacia él desde la torre.
 * Devuelve cómo levantar las placas elegidas (metros).
 */
function buildStackTower(
  three: T,
  scene: THREE.Scene,
  { frame, dark, steel, accent }: TowerMats,
  z: number,
  pulley: THREE.Vector3,
) {
  const H = 2.35;
  for (const s of [-1, 1]) {
    scene.add(box(three, frame, [0.06, H, 0.08], [s * 0.2, H / 2, z]));
    const guide = new three.Mesh(new three.CylinderGeometry(0.01, 0.01, H - 0.1, 10), steel);
    guide.position.set(s * 0.1, H / 2, z);
    scene.add(guide);
  }
  scene.add(box(three, frame, [0.46, 0.08, 0.1], [0, H, z]));
  scene.add(box(three, frame, [0.6, 0.05, 0.34], [0, 0.025, z]));
  // Brazo que lleva la polea hacia el atleta
  const boomY = pulley.y + 0.08;
  const boom = z - pulley.z;
  scene.add(box(three, frame, [0.46, 0.06, 0.06], [0, boomY, z]));
  scene.add(box(three, frame, [0.06, 0.06, boom], [pulley.x, boomY, pulley.z + boom / 2]));
  const wheel = new three.Mesh(new three.CylinderGeometry(0.055, 0.055, 0.04, 28), dark);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.copy(pulley);
  scene.add(wheel);

  const lifted: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const plate = box(three, i === 6 ? accent : dark, [0.3, 0.05, 0.13], [0, 0.09 + i * 0.056, z]);
    scene.add(plate);
    if (i >= 6) lifted.push(plate);
  }
  return (lift: number) =>
    lifted.forEach((p, k) => (p.position.y = 0.09 + (6 + k) * 0.056 + lift));
}

function buildCable(three: T) {
  return new three.Mesh(
    new three.CylinderGeometry(0.0065, 0.0065, 1, 8),
    new three.MeshStandardMaterial({ color: 0xdadde2, metalness: 0.6, roughness: 0.35 }),
  );
}

// ── Jalón al pecho ────────────────────────────────────────────
const PULLDOWN_ORBIT: CameraOrbit = {
  angle: 1.12,
  sweep: 0.3,
  radius: 5,
  height: 1.75,
  target: [0, 1.12, 0.3],
};

/** Barra ancha de jalón: recta al centro y con las puntas caídas. */
function buildLatBar(three: T, steel: THREE.Material, grip: THREE.Material) {
  const g = new three.Group();
  const pts = [
    [-0.58, -0.09],
    [-0.36, 0],
    [0.36, 0],
    [0.58, -0.09],
  ].map(([x, y]) => new three.Vector3(x, y, 0));
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = new three.Mesh(new three.CylinderGeometry(0.0145, 0.0145, 1, 18), steel);
    placeBetween(three, seg, pts[i], pts[i + 1]);
    g.add(seg);
    if (i !== 1) {
      const sleeve = new three.Mesh(new three.CylinderGeometry(0.0175, 0.0175, 1, 18), grip);
      placeBetween(three, sleeve, pts[i].clone().lerp(pts[i + 1], 0.12), pts[i].clone().lerp(pts[i + 1], 0.88));
      g.add(sleeve);
    }
  }
  for (const p of pts.slice(1, 3)) {
    const joint = new three.Mesh(new three.SphereGeometry(0.0145, 14, 10), steel);
    joint.position.copy(p);
    g.add(joint);
  }
  const eye = new three.Mesh(new three.TorusGeometry(0.02, 0.006, 8, 20), steel);
  eye.position.y = 0.03;
  g.add(eye);
  return g;
}

export function buildLatPulldownScene(three: T): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const { pad, frame, rubber } = equipment(three);

  const pulley = new three.Vector3(0, 2.2, 0.2);
  const TOWER_Z = 0.92;
  const setLift = buildStackTower(three, scene, { frame, dark, steel, accent }, TOWER_Z, pulley);

  // Asiento y rodillos que sujetan los muslos
  scene.add(box(three, pad, [0.36, 0.07, 0.38], [0, 0.485, -0.02]));
  scene.add(box(three, accent, [0.362, 0.012, 0.382], [0, 0.445, -0.02]));
  scene.add(box(three, frame, [0.07, 0.42, 0.07], [0, 0.22, 0]));
  scene.add(box(three, frame, [0.08, 0.05, 1.1], [0, 0.025, 0.36]));
  scene.add(box(three, frame, [0.5, 0.05, 0.08], [0, 0.025, -0.16]));
  scene.add(box(three, frame, [0.05, 0.72, 0.05], [0, 0.36, 0.52]));
  scene.add(box(three, frame, [0.05, 0.05, 0.3], [0, 0.7, 0.38]));
  const roller = new three.Mesh(new three.CylinderGeometry(0.055, 0.055, 0.52, 28), pad);
  roller.rotation.z = Math.PI / 2;
  roller.position.set(0, 0.675, 0.25);
  scene.add(roller);

  const man = buildMannequin(three);
  scene.add(man.root);
  sit(man, 0.2);
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });

  const bar = buildLatBar(three, steel, rubber);
  scene.add(bar);
  const cable = buildCable(three);
  scene.add(cable);

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const axis = new three.Vector3();
  const HAND_X = 0.43;
  const DROP = ((HAND_X - 0.36) / 0.22) * 0.09; // caída de la barra donde van las manos

  function update(t: number) {
    // 0 = brazos estirados arriba, 1 = barra en la parte alta del pecho
    const pull = repCycle(t, 3.2, [0.36, 0.12, 0.38, 0.14]);
    man.spine.rotation.x = -0.05 - 0.17 * pull;
    scene.updateMatrixWorld(true);
    // La barra baja por delante de la cara
    bar.position.set(0, 1.65 - 0.5 * pull, 0.12 + 0.07 * Math.min(1, pull * 2.2));
    arms.forEach((rig, i) => {
      target.set(rig.side * HAND_X, bar.position.y - DROP, bar.position.z);
      pole.set(rig.side * 0.45, -1, -0.25);
      solveArmIK(three, rig, target, pole);
      axis.set(1, rig.side * -0.4, 0).normalize();
      orientFist(three, fists[i], rig, axis);
    });
    placeBetween(three, cable, pulley, target.copy(bar.position).setY(bar.position.y + 0.045));
    setLift(0.5 * pull);
    orbitCamera(three, camera, t, PULLDOWN_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Remo en máquina con discos, con apoyo de pecho ────────────
const MACHINE_ORBIT: CameraOrbit = {
  angle: 0.95,
  sweep: 0.3,
  radius: 4.2,
  height: 1.7,
  target: [0, 0.78, 0.18],
};
// Cada palanca gira en un eje bajo, delante del asiento
const LEVER = { x: 0.44, y: 0.33, z: 0.42, r: 0.64 };
const GRIP_X = 0.31;

/** `single`: solo trabaja la palanca derecha y la otra queda sin discos. */
export function buildPlateRowScene(three: T, single: boolean): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const { pad, frame, rubber } = equipment(three);

  // Asiento, apoyo de pecho y base
  scene.add(box(three, pad, [0.36, 0.07, 0.36], [0, 0.485, -0.02]));
  scene.add(box(three, accent, [0.362, 0.012, 0.362], [0, 0.445, -0.02]));
  scene.add(box(three, frame, [0.07, 0.42, 0.07], [0, 0.22, -0.02]));
  scene.add(box(three, pad, [0.24, 0.34, 0.07], [0, 0.98, 0.25]));
  scene.add(box(three, accent, [0.242, 0.342, 0.012], [0, 0.98, 0.29]));
  scene.add(box(three, frame, [0.06, 1.0, 0.06], [0, 0.5, 0.33]));
  scene.add(box(three, frame, [0.08, 0.05, 0.95], [0, 0.025, 0.12]));
  scene.add(box(three, frame, [0.6, 0.05, 0.08], [0, 0.025, -0.32]));
  scene.add(box(three, frame, [LEVER.x * 2 + 0.1, 0.05, 0.08], [0, 0.025, LEVER.z]));

  const man = buildMannequin(three);
  scene.add(man.root);
  sit(man, 0.26);
  man.spine.rotation.x = 0.1;

  const sides = [man.arms.left, man.arms.right].map((rig) => {
    const s = rig.side;
    const works = !single || s === 1;
    const fist = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(fist);

    scene.add(box(three, frame, [0.06, LEVER.y, 0.08], [s * (LEVER.x + 0.06), LEVER.y / 2, LEVER.z]));
    const hub = new three.Mesh(new three.CylinderGeometry(0.045, 0.045, 0.13, 24), dark);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(s * (LEVER.x + 0.02), LEVER.y, LEVER.z);
    scene.add(hub);

    // Palanca rígida: brazo, manija vertical y tubo para los discos
    const lever = new three.Group();
    lever.position.set(s * LEVER.x, LEVER.y, LEVER.z);
    lever.add(box(three, frame, [0.05, LEVER.r + 0.1, 0.06], [0, (LEVER.r + 0.1) / 2, 0]));
    const inward = s * (GRIP_X - LEVER.x);
    for (const dy of [-0.075, 0.075]) {
      lever.add(box(three, steel, [Math.abs(inward), 0.022, 0.022], [inward / 2, LEVER.r + dy, 0]));
    }
    const grip = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.17, 18), dark);
    grip.position.set(inward, LEVER.r, 0);
    lever.add(grip);
    const horn = new three.Mesh(new three.CylinderGeometry(0.022, 0.022, 0.24, 18), steel);
    horn.rotation.z = Math.PI / 2;
    horn.position.set(s * 0.13, 0.4, 0);
    lever.add(horn);
    if (works) {
      for (const [d, r, w] of [
        [0.065, 0.17, 0.045],
        [0.115, 0.17, 0.045],
        [0.158, 0.12, 0.03],
      ]) {
        const plate = new three.Mesh(new three.CylinderGeometry(r, r, w, 40), rubber);
        plate.rotation.z = Math.PI / 2;
        plate.position.set(s * d, 0.4, 0);
        lever.add(plate);
        const rim = new three.Mesh(new three.TorusGeometry(r - 0.012, 0.007, 8, 40), dark);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(s * (d + w / 2), 0.4, 0);
        lever.add(rim);
      }
    }
    scene.add(lever);
    return { rig, fist, lever, works };
  });

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const axis = new three.Vector3();
  const across = new three.Vector3(1, 0, 0);
  const FRONT = 0.38;
  const BACK = -0.5;

  function update(t: number) {
    // 0 = brazos estirados al frente, 1 = codos atrás y escápulas juntas
    const pull = repCycle(t, 3, [0.36, 0.14, 0.36, 0.14]);
    scene.updateMatrixWorld(true);
    for (const { rig, fist, lever, works } of sides) {
      const a = works ? FRONT + (BACK - FRONT) * pull : FRONT;
      lever.rotation.x = a;
      if (works) {
        axis.set(0, Math.cos(a), Math.sin(a));
        target.set(rig.side * GRIP_X, LEVER.y, LEVER.z).addScaledVector(axis, LEVER.r);
        pole.set(rig.side * 0.35, -0.7, -1);
      } else {
        // Mano libre sobre el muslo
        axis.copy(across);
        target.set(rig.side * 0.2, 0.615, 0.28);
        pole.set(rig.side, 0.1, -0.6);
      }
      solveArmIK(three, rig, target, pole);
      orientFist(three, fist, rig, axis);
    }
    orbitCamera(three, camera, t, MACHINE_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Remo unilateral en polea (al frente o alta) ───────────────
export type CableRowKind = "front" | "high";

const CABLE_ORBIT: Record<CableRowKind, CameraOrbit> = {
  front: { angle: 1.1, sweep: 0.28, radius: 4.9, height: 1.65, target: [0, 0.98, 0.5] },
  high: { angle: 1.1, sweep: 0.28, radius: 5, height: 1.75, target: [0, 1.12, 0.3] },
};

export function buildCableRowScene(three: T, kind: CableRowKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const { frame, rubber } = equipment(three);
  const high = kind === "high";

  const HAND_X = 0.23;
  const pulley = high
    ? new three.Vector3(HAND_X, 2.2, 0.42)
    : new three.Vector3(HAND_X, 0.98, 1.22);
  const towerZ = high ? 1.05 : 1.45;
  const setLift = buildStackTower(three, scene, { frame, dark, steel, accent }, towerZ, pulley);
  addSeatBench(three, scene, accent);

  const man = buildMannequin(three);
  scene.add(man.root);
  sit(man, 0.16, high ? 0.1 : 0.62);
  if (!high) {
    // Apoyapiés como el de la máquina de remo
    for (const s of [-1, 1]) {
      const plate = box(three, rubber, [0.15, 0.3, 0.03], [s * 0.17, 0.2, 0.93]);
      plate.rotation.x = -0.25;
      scene.add(plate);
    }
    scene.add(box(three, frame, [0.5, 0.05, 0.05], [0, 0.2, 0.97]));
    scene.add(box(three, frame, [0.07, 0.05, 1.2], [0, 0.025, 0.8]));
  }

  const { right: working, left: free } = man.arms;
  const fist = buildFist(three, mats.skin, mats.deep, 1);
  working.grip.add(fist);
  const freeFist = buildFist(three, mats.skin, mats.deep, 1);
  free.grip.add(freeFist);
  const cable = buildCable(three);
  const handle = buildDHandle(three, steel, dark);
  scene.add(cable, handle);

  // Polea al frente: la mano va en línea recta del brazo estirado al costado
  const start = new three.Vector3(HAND_X, 0.98, 0.68);
  const end = new three.Vector3(0.26, 0.9, 0.08);
  const shoulder = new three.Vector3();
  const elbow = new three.Vector3();
  let restCable = 0;

  /**
   * Polea alta: manda el codo. El brazo empieza a 80° sobre la horizontal, baja
   * por delante del cuerpo y termina con el codo un poco detrás del costado; el
   * antebrazo sigue siempre la línea del cable.
   */
  function highPull(pull: number) {
    working.shoulder.getWorldPosition(shoulder);
    const angle = three.MathUtils.degToRad(80 - 183 * pull);
    pole.set(0.09 * (1 - Math.sin(angle)), Math.sin(angle), Math.cos(angle)).normalize();
    elbow.copy(shoulder).addScaledVector(pole, MANNEQUIN.upperArm);
    target.subVectors(pulley, elbow).setLength(MANNEQUIN.forearmToGrip).add(elbow);
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const hand = new three.Vector3();
  const toPulley = new three.Vector3();
  const side = new three.Vector3();
  const gripY = new three.Vector3();
  const basis = new three.Matrix4();
  // Palma hacia el cuerpo: el mango va vertical al frente y horizontal arriba
  const gripAxis = high ? new three.Vector3(0, 0, 1) : new three.Vector3(0, 1, 0);
  const across = new three.Vector3(1, 0, 0);

  function update(t: number) {
    const pull = repCycle(t, 3, [0.36, 0.14, 0.36, 0.14]);
    man.spine.rotation.x = high ? 0.02 - 0.14 * pull : 0.1 - 0.13 * pull;
    scene.updateMatrixWorld(true);

    if (high) {
      highPull(pull);
    } else {
      target.lerpVectors(start, end, pull);
      pole.set(0.3, -0.6, -1);
    }
    solveArmIK(three, working, target, pole);

    working.grip.getWorldPosition(hand);
    toPulley.subVectors(pulley, hand).normalize();
    gripY.copy(gripAxis).addScaledVector(toPulley, -gripAxis.dot(toPulley)).normalize();
    orientFist(three, fist, working, gripY);
    side.crossVectors(gripY, toPulley);
    handle.position.copy(hand);
    handle.quaternion.setFromRotationMatrix(basis.makeBasis(side, gripY, toPulley));
    // Las placas suben lo mismo que se alarga el cable desde el inicio (t = 0)
    restCable ||= hand.distanceTo(pulley);
    setLift(Math.max(0, hand.distanceTo(pulley) - restCable));
    placeBetween(three, cable, pulley, hand.addScaledVector(toPulley, 0.075));

    // Mano libre sobre el muslo
    target.set(-0.18, 0.615, 0.3);
    pole.set(-1, 0.1, -0.6);
    solveArmIK(three, free, target, pole);
    orientFist(three, freeFist, free, across);

    orbitCamera(three, camera, t, CABLE_ORBIT[kind]);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
