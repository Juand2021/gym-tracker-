import type * as THREE from "three";
import { box } from "./bench-press";
import { buildDHandle } from "./fly";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  orientFist,
  solveArmIK,
  type ArmRig,
} from "./mannequin";
import { buildRopeStrand } from "./overhead-extension";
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

/** Cable de la polea, a lo largo de Y con largo 1 (se estira con placeBetween). */
function buildCable(three: T) {
  return new three.Mesh(
    new three.CylinderGeometry(0.0065, 0.0065, 1, 8),
    new three.MeshStandardMaterial({ color: 0xdadde2, metalness: 0.6, roughness: 0.35 }),
  );
}

/** Banco plano para ejercicios sentado: asiento a 52 cm del piso. */
export function addSeatBench(three: T, scene: THREE.Scene, accent: THREE.Material) {
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });
  scene.add(box(three, pad, [0.34, 0.07, 0.8], [0, 0.485, -0.08]));
  scene.add(box(three, accent, [0.342, 0.012, 0.802], [0, 0.445, -0.08]));
  for (const z of [-0.36, 0.18]) {
    scene.add(box(three, frame, [0.07, 0.42, 0.07], [0, 0.22, z]));
    scene.add(box(three, frame, [0.4, 0.04, 0.08], [0, 0.02, z]));
  }
}

// ── Face pull sentado con cuerda ──────────────────────────────
const TOWER_Z = 1.4;
const ROPE_LEN = 0.32; // de la argolla a cada mano

const SEATED_ORBIT: CameraOrbit = {
  angle: 1.02,
  sweep: 0.26,
  radius: 4.6,
  height: 1.75,
  target: [0, 0.98, 0.5],
};

export function buildFacePullScene(three: T): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  addSeatBench(three, scene, accent);

  // Torre frente al atleta, con la polea por encima de la cabeza
  const pulley = new three.Vector3(0, 1.62, TOWER_Z - 0.2);
  scene.add(box(three, dark, [0.14, 2.1, 0.12], [0, 1.05, TOWER_Z]));
  scene.add(box(three, accent, [0.145, 2.1, 0.02], [0, 1.05, TOWER_Z - 0.065]));
  scene.add(box(three, frame, [0.5, 0.05, 0.4], [0, 0.025, TOWER_Z]));
  scene.add(box(three, dark, [0.05, 0.07, 0.16], [0, pulley.y, TOWER_Z - 0.12]));
  const wheel = new three.Mesh(new three.CylinderGeometry(0.055, 0.055, 0.04, 28), steel);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.copy(pulley);
  scene.add(wheel);
  const cable = buildCable(three);
  scene.add(cable);

  const man = buildMannequin(three);
  scene.add(man.root);
  man.root.position.set(0, -0.41, 0.02);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-Math.PI / 2, 0, leg.side * 0.2);
    leg.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0);
  }

  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const ropeMat = new three.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.9, metalness: 0 });
  const hook = new three.Mesh(new three.TorusGeometry(0.025, 0.006, 8, 20), steel);
  scene.add(hook);
  const sides = arms.map((rig) => {
    const fist = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(fist);
    const strand = buildRopeStrand(three, ropeMat);
    // Punta de la cuerda que sale por debajo del puño
    const tail = buildRopeStrand(three, ropeMat);
    const stopper = new three.Mesh(new three.SphereGeometry(0.026, 20, 14), accent);
    scene.add(strand, tail, stopper);
    return { rig, fist, strand, tail, stopper, hand: new three.Vector3() };
  });

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const mid = new three.Vector3();
  const toPulley = new three.Vector3();
  const axis = new three.Vector3();
  const end = new three.Vector3();

  function update(t: number) {
    // 0 = brazos estirados hacia la polea, 1 = cuerda a la altura de la frente
    const pull = repCycle(t, 3, [0.36, 0.14, 0.36, 0.14]);
    man.spine.rotation.x = 0.03 - 0.1 * pull;
    scene.updateMatrixWorld(true);

    const x = 0.07 + 0.2 * pull;
    for (const s of sides) {
      target.set(s.rig.side * x, 1.27 + 0.07 * pull, 0.56 - 0.42 * pull);
      // Codos altos y abiertos: es lo que lleva el trabajo a la espalda alta
      pole.set(s.rig.side, -0.25 + 0.3 * pull, -0.45 * pull);
      solveArmIK(three, s.rig, target, pole);
      s.rig.grip.getWorldPosition(s.hand);
    }
    mid.addVectors(sides[0].hand, sides[1].hand).multiplyScalar(0.5);
    toPulley.subVectors(pulley, mid).normalize();
    hook.position.copy(mid).addScaledVector(toPulley, Math.sqrt(ROPE_LEN ** 2 - x ** 2));
    placeBetween(three, cable, pulley, hook.position);

    for (const s of sides) {
      // El puño toma la cuerda en ángulo: entra por arriba y la punta cuelga
      axis.subVectors(hook.position, s.hand).normalize().multiplyScalar(0.6);
      axis.y += 0.8;
      axis.normalize();
      orientFist(three, s.fist, s.rig, axis);
      const top = end.copy(s.hand).addScaledVector(axis, 0.035);
      placeBetween(three, s.strand, hook.position, top);
      const bottom = s.stopper.position.copy(s.hand).addScaledVector(axis, -0.085);
      placeBetween(three, s.tail, top, bottom);
    }
    orbitCamera(three, camera, t, SEATED_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Aperturas posteriores en poleas cruzadas ──────────────────
const CROSS_X = 1.1;
const CROSS_Z = 0.85;
const REACH = 0.6;

const CROSS_ORBIT: CameraOrbit = {
  angle: 0.1,
  sweep: 0.24,
  radius: 5.6,
  height: 1.9,
  target: [0, 1.08, 0.1],
};

export function buildReverseCableFlyScene(three: T): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  const man = buildMannequin(three);
  scene.add(man.root);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-0.12, 0, leg.side * 0.1);
    leg.knee.rotation.set(0.22, 0, 0);
  }
  man.root.position.y = -0.01;

  // Cada mano toma la polea del lado contrario: los cables se cruzan al frente
  const sides = [man.arms.left, man.arms.right].map((rig) => {
    const s = -rig.side; // lado de la torre
    scene.add(box(three, dark, [0.12, 2.2, 0.12], [s * CROSS_X, 1.1, CROSS_Z]));
    scene.add(box(three, accent, [0.02, 2.2, 0.125], [s * (CROSS_X - 0.065), 1.1, CROSS_Z]));
    scene.add(box(three, frame, [0.36, 0.05, 0.36], [s * CROSS_X, 0.025, CROSS_Z]));
    // Un cable pasa un poco por encima del otro para que no se atraviesen
    const lift = rig.side * 0.055;
    const pulley = new three.Vector3(s * (CROSS_X - 0.1), 1.6 + lift * 0.5, CROSS_Z - 0.04);
    const wheel = new three.Mesh(new three.CylinderGeometry(0.05, 0.05, 0.035, 24), steel);
    wheel.position.copy(pulley);
    scene.add(wheel);
    const cable = buildCable(three);
    const handle = buildDHandle(three, steel, dark);
    scene.add(cable, handle);
    const fist = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(fist);
    return { rig, fist, pulley, cable, handle, lift };
  });

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const shoulder = new three.Vector3();
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const hand = new three.Vector3();
  const vertical = new three.Vector3(0, 1, 0);

  function update(t: number) {
    // 0 = brazos cruzados en X al frente, 1 = brazos abiertos y escápulas juntas
    const open = repCycle(t, 3.2, [0.38, 0.14, 0.34, 0.14]);
    man.spine.rotation.x = 0.05 - 0.07 * open;
    scene.updateMatrixWorld(true);
    const angle = -0.62 + (1.6 + 0.62) * open;

    for (const s of sides) {
      s.rig.shoulder.getWorldPosition(shoulder);
      target.set(s.rig.side * Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(REACH);
      target.add(shoulder);
      target.y += -0.05 + s.lift * (1 - open);
      pole.set(s.rig.side * 0.6, -0.4, -0.7);
      solveArmIK(three, s.rig, target, pole);
      orientFist(three, s.fist, s.rig, vertical);
      s.rig.grip.getWorldPosition(hand);
      s.handle.position.copy(hand);
      s.handle.lookAt(s.pulley);
      target.subVectors(s.pulley, hand).normalize();
      placeBetween(three, s.cable, s.pulley, hand.addScaledVector(target, 0.075));
    }
    orbitCamera(three, camera, t, CROSS_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
