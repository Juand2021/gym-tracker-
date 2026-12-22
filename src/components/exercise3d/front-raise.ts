import type * as THREE from "three";
import { box, buildBarbell } from "./bench-press";
import { buildDHandle } from "./fly";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  orientFist,
  solveArmIK,
  type ArmRig,
} from "./mannequin";
import { buildStraightBar } from "./overhead-extension";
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

export type FrontRaiseKind = "cable-single" | "cable-bar" | "barbell";

// Hombro → puño con el codo apenas flexionado
const REACH = 0.615;
// Ángulo del brazo respecto a la vertical: de los muslos a la altura del hombro
const LOWERED = (20 * Math.PI) / 180;
const RAISED = (85 * Math.PI) / 180;

/** Separación de las manos respecto al centro, por variante. */
const HAND_X: Record<FrontRaiseKind, number> = {
  "cable-single": 0.27,
  "cable-bar": 0.17,
  barbell: 0.25,
};

const ORBIT: CameraOrbit = {
  angle: 0.85,
  sweep: 0.28,
  radius: 4.3,
  height: 1.65,
  target: [0, 0.98, 0.1],
};

/**
 * Elevaciones al frente de pie. Con polea se trabaja de espaldas a la torre:
 * a un brazo el cable sube junto a la pierna; con barra recta pasa entre las
 * piernas, que van más abiertas.
 */
export function buildFrontRaiseScene(three: T, kind: FrontRaiseKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  const man = buildMannequin(three);
  scene.add(man.root);
  const stance = kind === "cable-bar" ? 0.25 : 0.08;
  man.root.position.y = kind === "cable-bar" ? -0.025 : 0;
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-0.05, 0, leg.side * stance);
    leg.knee.rotation.set(0.1, 0, 0);
  }
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });
  const works = (rig: ArmRig) => kind !== "cable-single" || rig.side === 1;

  // ── Equipo ────────────────────────────────────────────────
  const pulley = new three.Vector3(kind === "cable-single" ? HAND_X[kind] : 0, 0.13, -0.36);
  let cable: THREE.Mesh | null = null;
  let implement: THREE.Group;
  if (kind === "barbell") {
    // Discos pequeños: es un ejercicio de poco peso
    implement = buildBarbell(three, steel, dark, [
      [0.715, 0.16, 0.035],
      [0.75, 0.115, 0.025],
    ]);
  } else {
    const x = pulley.x;
    scene.add(box(three, dark, [0.14, 2.1, 0.12], [x, 1.05, -0.56]));
    scene.add(box(three, accent, [0.145, 2.1, 0.02], [x, 1.05, -0.495]));
    scene.add(box(three, frame, [0.5, 0.05, 0.36], [x, 0.025, -0.6]));
    scene.add(box(three, dark, [0.05, 0.07, 0.14], [x, pulley.y, -0.44]));
    const wheel = new three.Mesh(new three.CylinderGeometry(0.05, 0.05, 0.035, 24), steel);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.copy(pulley);
    scene.add(wheel);
    cable = new three.Mesh(new three.CylinderGeometry(0.0065, 0.0065, 1, 8), steel);
    scene.add(cable);
    implement =
      kind === "cable-bar"
        ? buildStraightBar(three, steel, accent)
        : buildDHandle(three, steel, dark);
  }
  scene.add(implement);

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const shoulder = new three.Vector3();
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const hand = new three.Vector3();
  const other = new three.Vector3();
  const toPulley = new three.Vector3();
  const side = new three.Vector3();
  const basis = new three.Matrix4();
  const barAxis = new three.Vector3(1, 0, 0);
  const forwardAxis = new three.Vector3(0, 0, 1);

  function update(t: number) {
    // 0 = manos frente a los muslos, 1 = manos a la altura de los hombros
    const up = repCycle(t, 3, [0.36, 0.1, 0.4, 0.14]);
    const angle = LOWERED + (RAISED - LOWERED) * up;
    scene.updateMatrixWorld(true);

    arms.forEach((rig, i) => {
      if (works(rig)) {
        rig.shoulder.getWorldPosition(shoulder);
        const x = rig.side * HAND_X[kind];
        const reach = Math.sqrt(REACH * REACH - (x - shoulder.x) ** 2);
        target.set(x, shoulder.y - reach * Math.cos(angle), shoulder.z + reach * Math.sin(angle));
        pole.set(rig.side * 0.7, -0.5, -0.5);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fists[i], rig, barAxis);
      } else {
        // Mano libre apoyada en la cintura
        target.set(rig.side * 0.225, 1.03, 0.07);
        pole.set(rig.side, 0, -0.45);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fists[i], rig, forwardAxis);
      }
    });

    man.arms.right.grip.getWorldPosition(hand);
    if (kind !== "cable-single") {
      hand.add(man.arms.left.grip.getWorldPosition(other)).multiplyScalar(0.5);
    }
    implement.position.copy(hand);
    if (cable) {
      toPulley.subVectors(pulley, hand).normalize();
      if (kind === "cable-single") {
        // Mango (Y) a lo ancho y estribo (Z) hacia la polea
        side.crossVectors(barAxis, toPulley).normalize();
        implement.quaternion.setFromRotationMatrix(basis.makeBasis(side, barAxis, toPulley));
      }
      placeBetween(
        three,
        cable,
        pulley,
        hand.addScaledVector(toPulley, kind === "cable-single" ? 0.075 : 0.012),
      );
    }
    orbitCamera(three, camera, t, ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
