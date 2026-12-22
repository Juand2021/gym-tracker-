import type * as THREE from "three";
import { box } from "./bench-press";
import { buildDHandle } from "./fly";
import { buildDumbbell } from "./incline-press";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  orientFist,
  solveArmIK,
  type ArmRig,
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

export type LateralRaiseKind = "cable" | "dumbbell-single" | "dumbbell-both";

// Hombro → puño con el codo apenas flexionado
const REACH = 0.615;
// Ángulo del brazo respecto a la vertical: al final queda a la altura del hombro
const RAISED = (86 * Math.PI) / 180;
const LOWERED = (13 * Math.PI) / 180;
// Con cable la mano arranca cruzada por delante del cuerpo, hacia la polea
const LOWERED_CABLE = (-14 * Math.PI) / 180;

const COLUMN_X = -0.68;
const GRAB = { x: -0.56, y: 1.18, z: 0.06 };

const ORBIT: CameraOrbit = {
  angle: 0.3,
  sweep: 0.3,
  radius: 4.3,
  height: 1.65,
  target: [0, 0.98, 0],
};

/** Elevaciones laterales de pie: cable a un brazo, mancuerna a un brazo o a dos. */
export function buildLateralRaiseScene(three: T, kind: LateralRaiseKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });
  const rubber = new three.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 });

  const man = buildMannequin(three);
  scene.add(man.root);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-0.05, 0, leg.side * 0.07);
    leg.knee.rotation.set(0.1, 0, 0);
  }
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(f);
    return f;
  });
  const works = (rig: ArmRig) => kind === "dumbbell-both" || rig.side === 1;

  // ── Equipo ────────────────────────────────────────────────
  const dumbbells = new Map<ArmRig, THREE.Group>();
  let cable: THREE.Mesh | null = null;
  let handle: THREE.Group | null = null;
  const pulley = new three.Vector3(COLUMN_X + 0.1, 0.16, 0.2);

  if (kind === "cable") {
    // Polea baja del lado contrario al brazo que trabaja
    scene.add(box(three, dark, [0.12, 2.1, 0.14], [COLUMN_X, 1.05, 0.06]));
    scene.add(box(three, accent, [0.02, 2.1, 0.145], [COLUMN_X + 0.065, 1.05, 0.06]));
    scene.add(box(three, frame, [0.4, 0.05, 0.5], [COLUMN_X - 0.06, 0.025, 0.06]));
    scene.add(box(three, dark, [0.05, 0.08, 0.16], [pulley.x - 0.05, pulley.y, 0.15]));
    const wheel = new three.Mesh(new three.CylinderGeometry(0.05, 0.05, 0.035, 24), steel);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.copy(pulley);
    scene.add(wheel);
    // Asidero de la torre para la mano libre
    const grab = new three.Mesh(new three.CylinderGeometry(0.015, 0.015, 0.24, 16), steel);
    grab.position.set(GRAB.x, GRAB.y, GRAB.z);
    scene.add(grab);
    for (const dy of [-0.11, 0.11]) {
      scene.add(box(three, steel, [0.08, 0.02, 0.02], [GRAB.x - 0.035, GRAB.y + dy, GRAB.z]));
    }
    cable = new three.Mesh(new three.CylinderGeometry(0.006, 0.006, 1, 8), steel);
    scene.add(cable);
    handle = buildDHandle(three, steel, dark);
    scene.add(handle);
  } else {
    for (const rig of arms.filter(works)) {
      const d = buildDumbbell(three, steel, rubber, accent);
      d.rotation.y = Math.PI / 2; // el mango va de adelante hacia atrás
      scene.add(d);
      dumbbells.set(rig, d);
    }
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const shoulder = new three.Vector3();
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const hand = new three.Vector3();
  const toPulley = new three.Vector3();
  const side = new three.Vector3();
  const gripY = new three.Vector3();
  const basis = new three.Matrix4();
  const gripAxis = new three.Vector3(0, 0, 1);
  const vertical = new three.Vector3(0, 1, 0);

  function update(t: number) {
    // 0 = brazo abajo, 1 = brazo a la altura del hombro
    const up = repCycle(t, 3, [0.36, 0.1, 0.4, 0.14]);
    scene.updateMatrixWorld(true);
    const low = kind === "cable" ? LOWERED_CABLE : LOWERED;
    const angle = low + (RAISED - low) * up;
    // Por delante del cuerpo abajo; casi en el plano de los hombros arriba
    const forward = kind === "cable" ? 0.24 - 0.14 * up : 0.05 + 0.05 * up;

    arms.forEach((rig, i) => {
      if (works(rig)) {
        rig.shoulder.getWorldPosition(shoulder);
        target.set(rig.side * Math.sin(angle), -Math.cos(angle), 0);
        target.multiplyScalar(Math.sqrt(REACH * REACH - forward * forward)).add(shoulder);
        target.z += forward;
        pole.set(0, 0.35, -1);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fists[i], rig, gripAxis);
        dumbbells.get(rig)?.position.copy(rig.grip.getWorldPosition(hand));
      } else if (kind === "cable") {
        target.set(GRAB.x, GRAB.y, GRAB.z);
        pole.set(rig.side * 0.3, -1, -0.4);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fists[i], rig, vertical);
      } else {
        // Mano libre apoyada en la cintura
        target.set(rig.side * 0.225, 1.03, 0.07);
        pole.set(rig.side, 0, -0.45);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fists[i], rig, gripAxis);
      }
    });

    if (cable && handle) {
      man.arms.right.grip.getWorldPosition(hand);
      // Estribo hacia la polea (Z) y mango a lo largo del agarre (Y)
      toPulley.subVectors(pulley, hand).normalize();
      gripY.copy(gripAxis).addScaledVector(toPulley, -gripAxis.dot(toPulley)).normalize();
      side.crossVectors(gripY, toPulley);
      handle.position.copy(hand);
      handle.quaternion.setFromRotationMatrix(basis.makeBasis(side, gripY, toPulley));
      placeBetween(three, cable, pulley, hand.addScaledVector(toPulley, 0.075));
    }
    orbitCamera(three, camera, t, ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
